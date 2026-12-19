/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { HomePage } from './components/HomePage.tsx';
import { AuthPage } from './components/AuthPage.tsx';
import { DashboardShell } from './components/DashboardShell.tsx';
import {
  auth,
  deletePredictionRecord,
  ensureUserProfile,
  listUserPredictions,
  logoutUser,
  savePredictionRecord,
} from './lib/firebase.ts';
import type { ModelsMetadata, PredictionResult, UserProfile } from './types.ts';

type AppRoute = 'home' | 'auth' | 'dashboard';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [modelsMetadata, setModelsMetadata] = useState<ModelsMetadata | null>(null);
  const [predictions, setPredictions] = useState<PredictionResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Fetch real trained ML model metrics on startup
  useEffect(() => {
    fetch('/api/models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ModelsMetadata | null) => {
        if (data) setModelsMetadata(data);
      })
      .catch((err) => {
        console.error('Failed to fetch model metadata:', err);
      });
  }, []);

  const loadHistory = useCallback(async (uid: string) => {
    setHistoryLoading(true);
    try {
      const items = await listUserPredictions(uid);
      setPredictions(items);
    } catch (err) {
      console.error('Unable to load prediction history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        if (currentUser.emailVerified) {
          try {
            const p = await ensureUserProfile(currentUser);
            setProfile(p);
          } catch (err) {
            console.error('Unable to load user profile:', err);
          }
        }
        await loadHistory(currentUser.uid);
        setRoute((prev) => (prev === 'auth' ? 'dashboard' : prev));
      } else {
        setProfile(null);
        setPredictions([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadHistory]);

  const handleSaveResult = useCallback(
    async (result: PredictionResult): Promise<PredictionResult> => {
      setSaveError(null);
      if (!user) return result;
      if (!user.emailVerified) {
        setSaveError(
          'Prediction completed, but your email is not yet verified. Verify your email from User Profile to persist results to history.',
        );
        return result;
      }
      try {
        const id = await savePredictionRecord(user, result);
        const saved: PredictionResult = { ...result, id, createdAt: new Date() };
        setPredictions((prev) => [saved, ...prev]);
        return saved;
      } catch (err) {
        console.error('Failed to save prediction:', err);
        setSaveError(
          'Prediction generated successfully, but we could not save it to history right now.',
        );
        return result;
      }
    },
    [user],
  );

  const handleDeletePrediction = useCallback(async (id: string) => {
    await deletePredictionRecord(id);
    setPredictions((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleLogout = useCallback(async () => {
    await logoutUser();
    setRoute('home');
  }, []);

  const openAuth = (mode: 'login' | 'register') => {
    if (user) {
      setRoute('dashboard');
      return;
    }
    setAuthMode(mode);
    setRoute('auth');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F9FC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-[#0F2942]">
          <Loader2 className="w-7 h-7 animate-spin text-[#0D9488]" />
          <p className="text-sm font-medium text-slate-600">Loading CardioLens XAI...</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      {route === 'home' && (
        <HomePage
          modelsMetadata={modelsMetadata}
          onGetStarted={() => openAuth('register')}
          onSignIn={() => openAuth('login')}
        />
      )}

      {route === 'auth' && (
        <AuthPage
          initialMode={authMode}
          onBack={() => setRoute('home')}
          onSuccess={() => setRoute('dashboard')}
        />
      )}

      {route === 'dashboard' && user && (
        <DashboardShell
          user={user}
          profile={profile}
          modelsMetadata={modelsMetadata}
          predictions={predictions}
          historyLoading={historyLoading}
          saveError={saveError}
          onClearSaveError={() => setSaveError(null)}
          onSaveResult={handleSaveResult}
          onDeletePrediction={handleDeletePrediction}
          onProfileUpdated={(displayName, organization) => {
            setProfile((prev) =>
              prev
                ? { ...prev, displayName, organization }
                : {
                    uid: user.uid,
                    email: user.email || '',
                    displayName,
                    organization,
                  },
            );
          }}
          onLogout={handleLogout}
          onGoHome={() => setRoute('home')}
        />
      )}
    </ErrorBoundary>
  );
}
