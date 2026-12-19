import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BulkPatientResult,
  BulkPredictionResponse,
  BulkUploadRecord,
  PredictionResult,
  UserProfile,
} from '../types.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection on boot (per Firestore integration guidance)
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

// ---- Auth Helpers ----
export async function loginWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string,
  organization?: string,
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(result.user, { displayName: name.trim() });
  try {
    await sendEmailVerification(result.user);
  } catch {
    // Email verification trigger failed gracefully; user can retry from profile/banner
  }
  if (result.user.emailVerified) {
    await ensureUserProfile(result.user, name.trim(), organization?.trim());
  }
  return result.user;
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  if (result.user.emailVerified) {
    await ensureUserProfile(result.user);
  }
  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

// ---- Profile Operations ----
const pendingProfileEnsures = new Map<string, Promise<UserProfile | null>>();

export function ensureUserProfile(
  user: User,
  customName?: string,
  customOrg?: string,
): Promise<UserProfile | null> {
  if (!user.emailVerified) return Promise.resolve(null);

  const existingPromise = pendingProfileEnsures.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<UserProfile | null> => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);

    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        organization: data.organization ?? '',
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : undefined,
        updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : undefined,
      };
    }

    const displayName = (
      customName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'User'
    ).slice(0, 100);
    const payload: Record<string, unknown> = {
      uid: user.uid,
      email: (user.email || '').slice(0, 160),
      displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (customOrg && customOrg.trim()) {
      payload.organization = customOrg.trim().slice(0, 120);
    }

    try {
      await setDoc(ref, payload);
      return {
        uid: user.uid,
        email: payload.email as string,
        displayName,
        organization: customOrg?.trim() || '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error) {
      // Handle rare cross-tab race where another session created the profile simultaneously
      try {
        const retrySnap = await getDoc(ref);
        if (retrySnap.exists()) {
          const data = retrySnap.data();
          return {
            uid: data.uid,
            email: data.email,
            displayName: data.displayName,
            organization: data.organization ?? '',
            createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : undefined,
            updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : undefined,
          };
        }
      } catch {
        // Fall through to structured error handler below
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  })().finally(() => {
    pendingProfileEnsures.delete(user.uid);
  });

  pendingProfileEnsures.set(user.uid, task);
  return task;
}

export async function updateUserProfileRecord(
  user: User,
  updates: { displayName: string; organization?: string },
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const payload: Record<string, unknown> = {
      displayName: updates.displayName.trim().slice(0, 100),
      email: (user.email || '').slice(0, 160),
      organization: (updates.organization || '').trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- Predictions History Operations ----
export async function savePredictionRecord(
  user: User,
  result: PredictionResult,
): Promise<string> {
  const docId = `pred_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `predictions/${docId}`;
  try {
    const ref = doc(db, 'predictions', docId);
    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      inputs: {
        age: Number(result.inputs.age),
        sex: result.inputs.sex,
        chestPainType: result.inputs.chestPainType,
        restingBP: Number(result.inputs.restingBP),
        cholesterol: Number(result.inputs.cholesterol),
        fastingBS: result.inputs.fastingBS,
        restingECG: result.inputs.restingECG,
        maxHR: Number(result.inputs.maxHR),
        exerciseAngina: result.inputs.exerciseAngina,
        oldpeak: Number(result.inputs.oldpeak),
        stSlope: result.inputs.stSlope,
      },
      probability: Number(result.probability),
      baseProbability: Number(result.baseProbability),
      prediction: result.prediction,
      predictionLabel: result.predictionLabel.slice(0, 80),
      riskCategory: result.riskCategory,
      modelKey: result.modelKey,
      modelName: result.modelName.slice(0, 80),
      shapValues: result.shapValues.slice(0, 11).map((s) => ({
        feature: s.feature,
        label: s.label,
        value: s.value,
        shapValue: Number(s.shapValue),
        direction: s.direction,
        explanation: s.explanation,
      })),
      summaryText: result.summaryText.slice(0, 1200),
      createdAt: serverTimestamp(),
    };
    if (result.patientLabel && result.patientLabel.trim()) {
      payload.patientLabel = result.patientLabel.trim().slice(0, 80);
    }
    await setDoc(ref, payload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserPredictions(uid: string): Promise<PredictionResult[]> {
  const path = 'predictions';
  try {
    const q = query(
      collection(db, 'predictions'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        patientLabel: data.patientLabel ?? undefined,
        inputs: data.inputs,
        probability: data.probability,
        baseProbability: data.baseProbability,
        prediction: data.prediction,
        predictionLabel: data.predictionLabel,
        riskCategory: data.riskCategory,
        modelKey: data.modelKey,
        modelName: data.modelName,
        shapValues: data.shapValues ?? [],
        summaryText: data.summaryText,
        createdAt:
          data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(data.createdAt),
      } as PredictionResult;
    });
  } catch (error) {
    // Fallback without orderBy in case composite index is still building
    try {
      const qFallback = query(
        collection(db, 'predictions'),
        where('ownerId', '==', uid),
        limit(50),
      );
      const snap = await getDocs(qFallback);
      const rows = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          patientLabel: data.patientLabel ?? undefined,
          inputs: data.inputs,
          probability: data.probability,
          baseProbability: data.baseProbability,
          prediction: data.prediction,
          predictionLabel: data.predictionLabel,
          riskCategory: data.riskCategory,
          modelKey: data.modelKey,
          modelName: data.modelName,
          shapValues: data.shapValues ?? [],
          summaryText: data.summaryText,
          createdAt:
            data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(data.createdAt),
        } as PredictionResult;
      });
      return rows.sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      );
    } catch (fallbackErr) {
      handleFirestoreError(fallbackErr ?? error, OperationType.LIST, path);
    }
  }
}

export async function deletePredictionRecord(predictionId: string): Promise<void> {
  const path = `predictions/${predictionId}`;
  try {
    await deleteDoc(doc(db, 'predictions', predictionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Bulk Uploads & Patient Predictions Operations ----
export async function saveBulkUpload(
  user: User,
  fileName: string,
  response: BulkPredictionResponse,
): Promise<BulkUploadRecord> {
  const uploadId = `bulk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const uploadRef = doc(db, 'bulkUploads', uploadId);
  const path = `bulkUploads/${uploadId}`;

  try {
    const cleanFileName = fileName.trim().slice(0, 160) || 'patients.csv';
    const metaPayload = {
      ownerId: user.uid,
      fileName: cleanFileName,
      modelKey: response.modelKey,
      modelName: response.modelName.slice(0, 80),
      totalPatients: response.processedCount,
      lowCount: response.summary.low,
      moderateCount: response.summary.moderate,
      highCount: response.summary.high,
      avgProbability: Number(response.avgProbability),
      createdAt: serverTimestamp(),
    };

    // Write parent metadata + first batch of patient records atomically so getAfter() passes
    const firstChunkSize = 200;
    const firstBatch = writeBatch(db);
    firstBatch.set(uploadRef, metaPayload);

    const firstRows = response.results.slice(0, firstChunkSize);
    firstRows.forEach((p, idx) => {
      const pId = `pt_${String(idx + 1).padStart(4, '0')}`;
      const pRef = doc(db, 'bulkUploads', uploadId, 'patients', pId);
      firstBatch.set(pRef, {
        ownerId: user.uid,
        rowNumber: p.rowNumber,
        patientId: p.patientId.slice(0, 60),
        inputs: {
          age: Number(p.inputs.age),
          sex: p.inputs.sex,
          chestPainType: p.inputs.chestPainType,
          restingBP: Number(p.inputs.restingBP),
          cholesterol: Number(p.inputs.cholesterol),
          fastingBS: p.inputs.fastingBS,
          restingECG: p.inputs.restingECG,
          maxHR: Number(p.inputs.maxHR),
          exerciseAngina: p.inputs.exerciseAngina,
          oldpeak: Number(p.inputs.oldpeak),
          stSlope: p.inputs.stSlope,
        },
        probability: Number(p.probability),
        baseProbability: Number(p.baseProbability),
        prediction: p.prediction,
        predictionLabel: p.predictionLabel.slice(0, 80),
        riskCategory: p.riskCategory,
        modelKey: p.modelKey,
        modelName: p.modelName.slice(0, 80),
        shapValues: p.shapValues.slice(0, 11).map((s) => ({
          feature: s.feature,
          label: s.label,
          value: s.value,
          shapValue: Number(s.shapValue),
          direction: s.direction,
          explanation: s.explanation,
        })),
        summaryText: p.summaryText.slice(0, 1200),
        createdAt: serverTimestamp(),
      });
    });
    await firstBatch.commit();

    // Commit any remaining rows in chunks of 200
    for (let offset = firstChunkSize; offset < response.results.length; offset += 200) {
      const batch = writeBatch(db);
      const chunk = response.results.slice(offset, offset + 200);
      chunk.forEach((p, idx) => {
        const pId = `pt_${String(offset + idx + 1).padStart(4, '0')}`;
        const pRef = doc(db, 'bulkUploads', uploadId, 'patients', pId);
        batch.set(pRef, {
          ownerId: user.uid,
          rowNumber: p.rowNumber,
          patientId: p.patientId.slice(0, 60),
          inputs: {
            age: Number(p.inputs.age),
            sex: p.inputs.sex,
            chestPainType: p.inputs.chestPainType,
            restingBP: Number(p.inputs.restingBP),
            cholesterol: Number(p.inputs.cholesterol),
            fastingBS: p.inputs.fastingBS,
            restingECG: p.inputs.restingECG,
            maxHR: Number(p.inputs.maxHR),
            exerciseAngina: p.inputs.exerciseAngina,
            oldpeak: Number(p.inputs.oldpeak),
            stSlope: p.inputs.stSlope,
          },
          probability: Number(p.probability),
          baseProbability: Number(p.baseProbability),
          prediction: p.prediction,
          predictionLabel: p.predictionLabel.slice(0, 80),
          riskCategory: p.riskCategory,
          modelKey: p.modelKey,
          modelName: p.modelName.slice(0, 80),
          shapValues: p.shapValues.slice(0, 11).map((s) => ({
            feature: s.feature,
            label: s.label,
            value: s.value,
            shapValue: Number(s.shapValue),
            direction: s.direction,
            explanation: s.explanation,
          })),
          summaryText: p.summaryText.slice(0, 1200),
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    return {
      id: uploadId,
      fileName: cleanFileName,
      modelKey: response.modelKey,
      modelName: response.modelName,
      totalPatients: response.processedCount,
      lowCount: response.summary.low,
      moderateCount: response.summary.moderate,
      highCount: response.summary.high,
      avgProbability: response.avgProbability,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserBulkUploads(uid: string): Promise<BulkUploadRecord[]> {
  const path = 'bulkUploads';
  try {
    const q = query(
      collection(db, 'bulkUploads'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fileName: data.fileName,
        modelKey: data.modelKey,
        modelName: data.modelName,
        totalPatients: Number(data.totalPatients),
        lowCount: Number(data.lowCount),
        moderateCount: Number(data.moderateCount),
        highCount: Number(data.highCount),
        avgProbability: Number(data.avgProbability),
        createdAt:
          data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(data.createdAt),
      } as BulkUploadRecord;
    });
    return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listBulkUploadPatients(
  uploadId: string,
  uid: string,
): Promise<BulkPatientResult[]> {
  const path = `bulkUploads/${uploadId}/patients`;
  try {
    const q = query(
      collection(db, 'bulkUploads', uploadId, 'patients'),
      where('ownerId', '==', uid),
      limit(500),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        rowNumber: Number(data.rowNumber),
        patientId: String(data.patientId),
        inputs: data.inputs,
        probability: Number(data.probability),
        baseProbability: Number(data.baseProbability),
        prediction: data.prediction,
        predictionLabel: data.predictionLabel,
        riskCategory: data.riskCategory,
        modelKey: data.modelKey,
        modelName: data.modelName,
        shapValues: data.shapValues ?? [],
        summaryText: data.summaryText,
      } as BulkPatientResult;
    });
    return rows.sort((a, b) => a.rowNumber - b.rowNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteBulkUpload(uploadId: string, uid: string): Promise<void> {
  const path = `bulkUploads/${uploadId}`;
  try {
    // Clean up child patient records in chunks before deleting parent metadata
    const q = query(
      collection(db, 'bulkUploads', uploadId, 'patients'),
      where('ownerId', '==', uid),
      limit(500),
    );
    const snap = await getDocs(q);
    for (let i = 0; i < snap.docs.length; i += 200) {
      const batch = writeBatch(db);
      for (const docSnap of snap.docs.slice(i, i + 200)) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'bulkUploads', uploadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
