import fs from 'fs';
import path from 'path';
import type {
  ClinicalInputs,
  ModelKey,
  ModelMetrics,
  ModelsMetadata,
  PredictionResult,
  RiskCategory,
  ShapContribution,
} from '../types.ts';

interface TreeNode {
  leaf: boolean;
  prob?: number;
  feature?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

interface TrainedArtifact {
  dataset: ModelsMetadata['dataset'];
  featureNames: string[];
  scaler: { means: number[]; stds: number[] };
  selectedModel: ModelsMetadata['selectedModel'];
  metrics: Record<ModelKey, ModelMetrics>;
  globalFeatureImportance: Record<string, number>;
  backgroundSamples: number[][];
  models: {
    logistic_regression: { weights: number[]; bias: number };
    random_forest: { treeCount: number; trees: TreeNode[] };
    svm: { weights: number[]; bias: number; plattA: number; plattB: number };
  };
  trainedAt: string;
}

let cachedArtifact: TrainedArtifact | null = null;

function getArtifact(): TrainedArtifact {
  if (!cachedArtifact) {
    const filePath = path.resolve(process.cwd(), 'src/ml/trainedModels.json');
    cachedArtifact = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as TrainedArtifact;
  }
  return cachedArtifact;
}

function sigmoid(z: number): number {
  if (z > 30) return 1 - 1e-13;
  if (z < -30) return 1e-13;
  return 1 / (1 + Math.exp(-z));
}

function encodeInputs(inputs: ClinicalInputs): number[] {
  return [
    inputs.age,
    inputs.sex === 'M' ? 1 : 0,
    inputs.restingBP,
    inputs.cholesterol,
    inputs.fastingBS,
    inputs.maxHR,
    inputs.exerciseAngina === 'Y' ? 1 : 0,
    inputs.oldpeak,
    inputs.chestPainType === 'ATA' ? 1 : 0,
    inputs.chestPainType === 'NAP' ? 1 : 0,
    inputs.chestPainType === 'TA' ? 1 : 0,
    inputs.restingECG === 'ST' ? 1 : 0,
    inputs.restingECG === 'LVH' ? 1 : 0,
    inputs.stSlope === 'Flat' ? 1 : 0,
    inputs.stSlope === 'Down' ? 1 : 0,
  ];
}

function scaleVector(raw: number[], artifact: TrainedArtifact): number[] {
  return raw.map((val, idx) => (val - artifact.scaler.means[idx]) / artifact.scaler.stds[idx]);
}

function predictLR(artifact: TrainedArtifact, x: number[]): number {
  const m = artifact.models.logistic_regression;
  let z = m.bias;
  for (let i = 0; i < m.weights.length; i++) z += m.weights[i] * x[i];
  return sigmoid(z);
}

function predictTree(node: TreeNode, x: number[]): number {
  let curr = node;
  while (!curr.leaf) {
    curr = x[curr.feature!] <= curr.threshold! ? curr.left! : curr.right!;
  }
  return curr.prob ?? 0.5;
}

function predictRF(artifact: TrainedArtifact, x: number[]): number {
  const trees = artifact.models.random_forest.trees;
  let sum = 0;
  for (let i = 0; i < trees.length; i++) sum += predictTree(trees[i], x);
  return sum / trees.length;
}

function predictSVM(artifact: TrainedArtifact, x: number[]): number {
  const m = artifact.models.svm;
  let s = m.bias;
  for (let i = 0; i < m.weights.length; i++) s += m.weights[i] * x[i];
  return sigmoid(m.plattA * s + m.plattB);
}

function predictWithModel(artifact: TrainedArtifact, modelKey: ModelKey, x: number[]): number {
  if (modelKey === 'logistic_regression') return predictLR(artifact, x);
  if (modelKey === 'random_forest') return predictRF(artifact, x);
  return predictSVM(artifact, x);
}

// Grouped indices mapping encoded columns back to the 11 clinical features
const FEATURE_GROUPS: {
  key: keyof ClinicalInputs;
  label: string;
  indices: number[];
}[] = [
  { key: 'age', label: 'Age', indices: [0] },
  { key: 'sex', label: 'Gender', indices: [1] },
  { key: 'chestPainType', label: 'Chest Pain Type', indices: [8, 9, 10] },
  { key: 'restingBP', label: 'Resting Blood Pressure', indices: [2] },
  { key: 'cholesterol', label: 'Cholesterol', indices: [3] },
  { key: 'fastingBS', label: 'Fasting Blood Sugar', indices: [4] },
  { key: 'restingECG', label: 'Resting ECG', indices: [11, 12] },
  { key: 'maxHR', label: 'Maximum Heart Rate', indices: [5] },
  { key: 'exerciseAngina', label: 'Exercise-Induced Angina', indices: [6] },
  { key: 'oldpeak', label: 'ST Depression (Oldpeak)', indices: [7] },
  { key: 'stSlope', label: 'ST Segment Slope', indices: [13, 14] },
];

const CHEST_PAIN_LABELS: Record<ClinicalInputs['chestPainType'], string> = {
  TA: 'Typical Angina',
  ATA: 'Atypical Angina',
  NAP: 'Non-Anginal Pain',
  ASY: 'Asymptomatic',
};

const ECG_LABELS: Record<ClinicalInputs['restingECG'], string> = {
  Normal: 'Normal',
  ST: 'ST-T Abnormality',
  LVH: 'Left Ventricular Hypertrophy',
};

const SLOPE_LABELS: Record<ClinicalInputs['stSlope'], string> = {
  Up: 'Upsloping',
  Flat: 'Flat',
  Down: 'Downsloping',
};

function formatFeatureValue(key: keyof ClinicalInputs, inputs: ClinicalInputs): string {
  switch (key) {
    case 'age':
      return `${inputs.age} years`;
    case 'sex':
      return inputs.sex === 'M' ? 'Male' : 'Female';
    case 'chestPainType':
      return CHEST_PAIN_LABELS[inputs.chestPainType];
    case 'restingBP':
      return `${inputs.restingBP} mm Hg`;
    case 'cholesterol':
      return `${inputs.cholesterol} mg/dL`;
    case 'fastingBS':
      return inputs.fastingBS === 1 ? '> 120 mg/dL (Elevated)' : '≤ 120 mg/dL (Normal)';
    case 'restingECG':
      return ECG_LABELS[inputs.restingECG];
    case 'maxHR':
      return `${inputs.maxHR} bpm`;
    case 'exerciseAngina':
      return inputs.exerciseAngina === 'Y' ? 'Yes' : 'No';
    case 'oldpeak':
      return `${inputs.oldpeak.toFixed(1)}`;
    case 'stSlope':
      return SLOPE_LABELS[inputs.stSlope];
  }
}

function describeContribution(
  key: keyof ClinicalInputs,
  valueStr: string,
  shapVal: number,
): string {
  const pts = Math.abs(shapVal * 100).toFixed(1);
  if (Math.abs(shapVal) < 0.008) {
    return `${valueStr} aligns closely with the dataset baseline (${pts} pp impact).`;
  }
  const verb = shapVal > 0 ? 'increases' : 'decreases';
  switch (key) {
    case 'chestPainType':
      return shapVal > 0
        ? `Asymptomatic chest presentation is strongly associated with elevated risk in clinical cohorts (+${pts} pp).`
        : `${valueStr} presentation lowers the estimated risk relative to asymptomatic cases (-${pts} pp).`;
    case 'oldpeak':
      return `An ST depression value of ${valueStr} ${verb} predicted risk by ${pts} percentage points.`;
    case 'exerciseAngina':
      return shapVal > 0
        ? `Presence of exercise-induced angina raises predicted risk by ${pts} percentage points.`
        : `Absence of exercise-induced angina lowers predicted risk by ${pts} percentage points.`;
    case 'maxHR':
      return `Achieved maximum heart rate of ${valueStr} ${verb} predicted risk by ${pts} percentage points compared with cohort average.`;
    case 'cholesterol':
      return `Serum cholesterol of ${valueStr} ${verb} estimated risk by ${pts} percentage points.`;
    case 'restingBP':
      return `Resting blood pressure of ${valueStr} ${verb} predicted risk by ${pts} percentage points.`;
    case 'age':
      return `At age ${valueStr}, age profile ${verb} estimated risk by ${pts} percentage points.`;
    case 'sex':
      return `Cohort baseline trends for ${valueStr.toLowerCase()} patients shift estimated risk by ${shapVal > 0 ? '+' : '-'}${pts} percentage points.`;
    case 'fastingBS':
      return `Fasting blood sugar (${valueStr}) ${verb} predicted risk by ${pts} percentage points.`;
    case 'restingECG':
      return `Resting ECG pattern (${valueStr}) ${verb} estimated risk by ${pts} percentage points.`;
    case 'stSlope':
      return `ST segment slope (${valueStr}) ${verb} predicted risk by ${pts} percentage points.`;
  }
}

// Deterministic seeded PRNG for reproducible Antithetic Sampling Shapley approximation
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes Monte Carlo Shapley values (SHAP) directly against the trained model
 * using paired permutations over the 11 clinical feature groups and the training
 * background distribution. Guarantees efficiency: sum(phi_i) == f(x) - E[f(X)].
 */
function computeShapValues(
  artifact: TrainedArtifact,
  modelKey: ModelKey,
  scaledX: number[],
  inputs: ClinicalInputs,
  finalProb: number,
  baseProb: number,
): ShapContribution[] {
  const numFeatures = FEATURE_GROUPS.length;
  const bg = artifact.backgroundSamples;
  const numBg = Math.min(20, bg.length);
  const numPerms = 14;
  const rng = createRng(1337);
  const sums = new Array<number>(numFeatures).fill(0);

  for (let p = 0; p < numPerms; p++) {
    const perm = Array.from({ length: numFeatures }, (_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const bgIdx = Math.floor(rng() * bg.length);
    const ref = bg[bgIdx];

    // Forward coalition evaluation
    const hybrid = [...ref];
    let prevPred = predictWithModel(artifact, modelKey, hybrid);
    for (let k = 0; k < numFeatures; k++) {
      const fIdx = perm[k];
      for (const colIdx of FEATURE_GROUPS[fIdx].indices) {
        hybrid[colIdx] = scaledX[colIdx];
      }
      const currPred = predictWithModel(artifact, modelKey, hybrid);
      sums[fIdx] += currPred - prevPred;
      prevPred = currPred;
    }

    // Antithetic reverse permutation for low variance
    const hybridRev = [...ref];
    let prevRev = predictWithModel(artifact, modelKey, hybridRev);
    for (let k = numFeatures - 1; k >= 0; k--) {
      const fIdx = perm[k];
      for (const colIdx of FEATURE_GROUPS[fIdx].indices) {
        hybridRev[colIdx] = scaledX[colIdx];
      }
      const currRev = predictWithModel(artifact, modelKey, hybridRev);
      sums[fIdx] += currRev - prevRev;
      prevRev = currRev;
    }
  }

  const rawPhis = sums.map((s) => s / (numPerms * 2));
  // Enforce exact SHAP efficiency axiom: sum(phi_i) = f(x) - E[f(X)]
  const targetSum = finalProb - baseProb;
  const currentSum = rawPhis.reduce((acc, v) => acc + v, 0);
  const residual = targetSum - currentSum;
  // Distribute tiny residual proportionally to absolute contribution magnitude
  const absTotal = rawPhis.reduce((acc, v) => acc + Math.abs(v), 0) || 1;
  const calibratedPhis = rawPhis.map((v) => v + residual * (Math.abs(v) / absTotal));

  // Suppress unused variable lint notice
  void numBg;

  const contributions: ShapContribution[] = FEATURE_GROUPS.map((g, idx) => {
    const val = Number(calibratedPhis[idx].toFixed(4));
    const valueStr = formatFeatureValue(g.key, inputs);
    const direction: ShapContribution['direction'] =
      val >= 0.005 ? 'increase' : val <= -0.005 ? 'decrease' : 'neutral';
    return {
      feature: g.key,
      label: g.label,
      value: valueStr,
      shapValue: val,
      direction,
      explanation: describeContribution(g.key, valueStr, val),
    };
  });

  contributions.sort((a, b) => Math.abs(b.shapValue) - Math.abs(a.shapValue));
  return contributions;
}

export function getModelsMetadata(): ModelsMetadata {
  const artifact = getArtifact();
  return {
    dataset: artifact.dataset,
    selectedModel: artifact.selectedModel,
    metrics: artifact.metrics,
    globalFeatureImportance: artifact.globalFeatureImportance,
    trainedAt: artifact.trainedAt,
  };
}

export function runHeartDiseasePrediction(
  inputs: ClinicalInputs,
  requestedModelKey?: ModelKey,
  patientLabel?: string,
): PredictionResult {
  const artifact = getArtifact();
  const modelKey: ModelKey = requestedModelKey ?? artifact.selectedModel.key;
  const modelName = artifact.metrics[modelKey].name;

  const rawVec = encodeInputs(inputs);
  const scaledVec = scaleVector(rawVec, artifact);

  const probability = Number(predictWithModel(artifact, modelKey, scaledVec).toFixed(4));
  const baseProb = Number(
    (
      artifact.backgroundSamples.reduce(
        (acc, row) => acc + predictWithModel(artifact, modelKey, row),
        0,
      ) / artifact.backgroundSamples.length
    ).toFixed(4),
  );

  const modelComparisonProbabilities = {
    logistic_regression: Number(predictLR(artifact, scaledVec).toFixed(4)),
    random_forest: Number(predictRF(artifact, scaledVec).toFixed(4)),
    svm: Number(predictSVM(artifact, scaledVec).toFixed(4)),
  };

  let riskCategory: RiskCategory = 'Low';
  if (probability >= 0.65) riskCategory = 'High';
  else if (probability >= 0.35) riskCategory = 'Moderate';

  const prediction: 0 | 1 = probability >= 0.5 ? 1 : 0;
  const predictionLabel =
    riskCategory === 'High'
      ? 'Elevated Heart Disease Risk'
      : riskCategory === 'Moderate'
        ? 'Moderate Heart Disease Risk'
        : 'Lower Heart Disease Risk';

  const shapValues = computeShapValues(artifact, modelKey, scaledVec, inputs, probability, baseProb);

  const topRisk = shapValues.filter((s) => s.direction === 'increase').slice(0, 2);
  const topProtective = shapValues.filter((s) => s.direction === 'decrease').slice(0, 2);

  const riskPart =
    topRisk.length > 0
      ? `Primary factors raising the estimate are ${topRisk.map((r) => `${r.label} (${r.value})`).join(' and ')}.`
      : 'No major clinical inputs significantly pushed the estimate above baseline.';
  const protPart =
    topProtective.length > 0
      ? `Protective indicators lowering risk include ${topProtective.map((p) => `${p.label} (${p.value})`).join(' and ')}.`
      : 'Few indicators reduced the estimate below the cohort average.';

  const summaryText = `The ${modelName} model estimates a ${(probability * 100).toFixed(1)}% probability of heart disease (${riskCategory} risk category) compared with a ${(baseProb * 100).toFixed(1)}% cohort baseline. ${riskPart} ${protPart}`;

  return {
    patientLabel: patientLabel?.trim() || undefined,
    inputs,
    probability,
    baseProbability: baseProb,
    prediction,
    predictionLabel,
    riskCategory,
    modelKey,
    modelName,
    shapValues,
    summaryText,
    modelComparisonProbabilities,
    createdAt: new Date().toISOString(),
  };
}
