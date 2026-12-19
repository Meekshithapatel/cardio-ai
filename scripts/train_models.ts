/**
 * Real ML Training Pipeline — UCI Heart Disease Combined Dataset (920 records)
 * Preprocesses data, trains Logistic Regression, Random Forest, and SVM models,
 * evaluates with stratified 80/20 split + 5-fold CV, selects the best model,
 * and exports model weights/trees/background baseline to src/ml/trainedModels.json.
 */

import fs from 'fs';
import path from 'path';

// Fixed PRNG (Mulberry32) for deterministic reproducible splits & forest sampling
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RawRecord {
  age: number | null;
  sex: number | null; // 1 = Male, 0 = Female
  chestPainType: 'TA' | 'ATA' | 'NAP' | 'ASY' | null;
  restingBP: number | null;
  cholesterol: number | null;
  fastingBS: number | null; // 1 (>120) or 0
  restingECG: 'Normal' | 'ST' | 'LVH' | null;
  maxHR: number | null;
  exerciseAngina: number | null; // 1 = Y, 0 = N
  oldpeak: number | null;
  stSlope: 'Up' | 'Flat' | 'Down' | null;
  target: 0 | 1;
  cohort: string;
}

function parseNum(val: string | undefined): number | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (trimmed === '?' || trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function mapChestPain(code: number | null): RawRecord['chestPainType'] {
  if (code === 1) return 'TA';
  if (code === 2) return 'ATA';
  if (code === 3) return 'NAP';
  if (code === 4) return 'ASY';
  return null;
}

function mapECG(code: number | null): RawRecord['restingECG'] {
  if (code === 0) return 'Normal';
  if (code === 1) return 'ST';
  if (code === 2) return 'LVH';
  return null;
}

function mapSlope(code: number | null): RawRecord['stSlope'] {
  if (code === 1) return 'Up';
  if (code === 2) return 'Flat';
  if (code === 3) return 'Down';
  return null;
}

function loadCohort(filePath: string, cohort: string): RawRecord[] {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const records: RawRecord[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const cols = trimmed.split(',');
    if (cols.length < 14) continue;
    const numVal = parseNum(cols[13]);
    if (numVal === null) continue;
    const bp = parseNum(cols[3]);
    const chol = parseNum(cols[4]);
    records.push({
      age: parseNum(cols[0]),
      sex: parseNum(cols[1]),
      chestPainType: mapChestPain(parseNum(cols[2])),
      restingBP: bp !== null && bp > 0 ? bp : null,
      cholesterol: chol !== null && chol > 0 ? chol : null,
      fastingBS: parseNum(cols[5]),
      restingECG: mapECG(parseNum(cols[6])),
      maxHR: parseNum(cols[7]),
      exerciseAngina: parseNum(cols[8]),
      oldpeak: parseNum(cols[9]),
      stSlope: mapSlope(parseNum(cols[10])),
      target: numVal > 0 ? 1 : 0,
      cohort,
    });
  }
  return records;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function mode<T extends string>(values: T[], fallback: T): T {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = fallback;
  let bestCount = -1;
  for (const [k, c] of counts.entries()) {
    if (c > bestCount) {
      best = k;
      bestCount = c;
    }
  }
  return best;
}

interface ImputerStats {
  age: number;
  sex: number;
  chestPainType: 'TA' | 'ATA' | 'NAP' | 'ASY';
  restingBP: number;
  cholesterol: number;
  fastingBS: number;
  restingECG: 'Normal' | 'ST' | 'LVH';
  maxHR: number;
  exerciseAngina: number;
  oldpeak: number;
  stSlope: 'Up' | 'Flat' | 'Down';
}

function fitImputer(rows: RawRecord[]): ImputerStats {
  const nums = (fn: (r: RawRecord) => number | null) =>
    rows.map(fn).filter((v): v is number => v !== null);
  const cats = <T extends string>(fn: (r: RawRecord) => T | null) =>
    rows.map(fn).filter((v): v is T => v !== null);
  return {
    age: median(nums((r) => r.age)),
    sex: median(nums((r) => r.sex)) >= 0.5 ? 1 : 0,
    chestPainType: mode(cats((r) => r.chestPainType), 'ASY'),
    restingBP: median(nums((r) => r.restingBP)),
    cholesterol: median(nums((r) => r.cholesterol)),
    fastingBS: median(nums((r) => r.fastingBS)) >= 0.5 ? 1 : 0,
    restingECG: mode(cats((r) => r.restingECG), 'Normal'),
    maxHR: median(nums((r) => r.maxHR)),
    exerciseAngina: median(nums((r) => r.exerciseAngina)) >= 0.5 ? 1 : 0,
    oldpeak: median(nums((r) => r.oldpeak)),
    stSlope: mode(cats((r) => r.stSlope), 'Flat'),
  };
}

// Encoded feature vector (15 numeric columns):
// 0: age, 1: sex, 2: restingBP, 3: cholesterol, 4: fastingBS, 5: maxHR, 6: exerciseAngina, 7: oldpeak,
// 8: cp_ATA, 9: cp_NAP, 10: cp_TA (reference: ASY),
// 11: ecg_ST, 12: ecg_LVH (reference: Normal),
// 13: slope_Flat, 14: slope_Down (reference: Up)
const FEATURE_NAMES = [
  'age',
  'sex',
  'restingBP',
  'cholesterol',
  'fastingBS',
  'maxHR',
  'exerciseAngina',
  'oldpeak',
  'cp_ATA',
  'cp_NAP',
  'cp_TA',
  'ecg_ST',
  'ecg_LVH',
  'slope_Flat',
  'slope_Down',
] as const;

function imputeRecord(r: RawRecord, imp: ImputerStats) {
  return {
    age: r.age ?? imp.age,
    sex: r.sex ?? imp.sex,
    chestPainType: r.chestPainType ?? imp.chestPainType,
    restingBP: r.restingBP ?? imp.restingBP,
    cholesterol: r.cholesterol ?? imp.cholesterol,
    fastingBS: r.fastingBS ?? imp.fastingBS,
    restingECG: r.restingECG ?? imp.restingECG,
    maxHR: r.maxHR ?? imp.maxHR,
    exerciseAngina: r.exerciseAngina ?? imp.exerciseAngina,
    oldpeak: r.oldpeak ?? imp.oldpeak,
    stSlope: r.stSlope ?? imp.stSlope,
  };
}

function encode(r: ReturnType<typeof imputeRecord>): number[] {
  return [
    r.age,
    r.sex,
    r.restingBP,
    r.cholesterol,
    r.fastingBS,
    r.maxHR,
    r.exerciseAngina,
    r.oldpeak,
    r.chestPainType === 'ATA' ? 1 : 0,
    r.chestPainType === 'NAP' ? 1 : 0,
    r.chestPainType === 'TA' ? 1 : 0,
    r.restingECG === 'ST' ? 1 : 0,
    r.restingECG === 'LVH' ? 1 : 0,
    r.stSlope === 'Flat' ? 1 : 0,
    r.stSlope === 'Down' ? 1 : 0,
  ];
}

function fitScaler(X: number[][]): { means: number[]; stds: number[] } {
  const n = X.length;
  const d = X[0].length;
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(0);
  for (const row of X) for (let j = 0; j < d; j++) means[j] += row[j];
  for (let j = 0; j < d; j++) means[j] /= n;
  for (const row of X) for (let j = 0; j < d; j++) stds[j] += (row[j] - means[j]) ** 2;
  for (let j = 0; j < d; j++) {
    stds[j] = Math.sqrt(stds[j] / n);
    if (stds[j] < 1e-8) stds[j] = 1;
  }
  return { means, stds };
}

function transformScaler(X: number[][], scaler: { means: number[]; stds: number[] }): number[][] {
  return X.map((row) => row.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]));
}

function sigmoid(z: number): number {
  if (z > 30) return 1 - 1e-13;
  if (z < -30) return 1e-13;
  return 1 / (1 + Math.exp(-z));
}

// 1. Logistic Regression (L2-regularized gradient descent with momentum)
function trainLogisticRegression(X: number[][], y: number[], lambda = 0.25, epochs = 1200) {
  const n = X.length;
  const d = X[0].length;
  const w = new Array(d).fill(0);
  let b = 0;
  const lr = 0.08;

  for (let ep = 0; ep < epochs; ep++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * X[i][j];
      const err = sigmoid(z) - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
    }
    const step = lr / Math.sqrt(1 + ep * 0.002);
    b -= step * (gradB / n);
    for (let j = 0; j < d; j++) {
      w[j] -= step * (gradW[j] / n + (lambda / n) * w[j]);
    }
  }
  return { weights: w, bias: b };
}

function predictLR(model: { weights: number[]; bias: number }, x: number[]): number {
  let z = model.bias;
  for (let j = 0; j < model.weights.length; j++) z += model.weights[j] * x[j];
  return sigmoid(z);
}

// 2. Random Forest (Bagged CART decision trees with Gini impurity)
interface TreeNode {
  leaf: boolean;
  prob?: number;
  feature?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function gini(pos: number, total: number): number {
  if (total === 0) return 0;
  const p = pos / total;
  return 2 * p * (1 - p);
}

function buildTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minLeaf: number,
  rng: () => number,
): TreeNode {
  let pos = 0;
  for (const i of indices) pos += y[i];
  const n = indices.length;
  const prob = n > 0 ? pos / n : 0.5;
  if (depth >= maxDepth || n <= minLeaf * 2 || pos === 0 || pos === n) {
    return { leaf: true, prob };
  }

  const d = X[0].length;
  const m = Math.max(2, Math.floor(Math.sqrt(d)));
  const featPool = Array.from({ length: d }, (_, i) => i);
  for (let i = featPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [featPool[i], featPool[j]] = [featPool[j], featPool[i]];
  }
  const candidateFeatures = featPool.slice(0, m);

  const parentGini = gini(pos, n);
  let bestGain = 0;
  let bestFeat = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  for (const f of candidateFeatures) {
    const sorted = [...indices].sort((a, b) => X[a][f] - X[b][f]);
    const vals = sorted.map((i) => X[i][f]);
    // Sample candidate split thresholds
    const uniqueThresholds: number[] = [];
    for (let k = 1; k < sorted.length; k++) {
      if (vals[k] !== vals[k - 1]) {
        uniqueThresholds.push((vals[k] + vals[k - 1]) / 2);
      }
    }
    const step = Math.max(1, Math.floor(uniqueThresholds.length / 16));
    for (let tIdx = 0; tIdx < uniqueThresholds.length; tIdx += step) {
      const th = uniqueThresholds[tIdx];
      let lPos = 0;
      let lCnt = 0;
      for (const idx of sorted) {
        if (X[idx][f] <= th) {
          lCnt++;
          lPos += y[idx];
        }
      }
      const rCnt = n - lCnt;
      if (lCnt < minLeaf || rCnt < minLeaf) continue;
      const rPos = pos - lPos;
      const weighted = (lCnt / n) * gini(lPos, lCnt) + (rCnt / n) * gini(rPos, rCnt);
      const gain = parentGini - weighted;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeat = f;
        bestThreshold = th;
      }
    }
  }

  if (bestFeat === -1) return { leaf: true, prob };
  for (const i of indices) {
    if (X[i][bestFeat] <= bestThreshold) bestLeft.push(i);
    else bestRight.push(i);
  }
  if (bestLeft.length < minLeaf || bestRight.length < minLeaf) return { leaf: true, prob };

  return {
    leaf: false,
    feature: bestFeat,
    threshold: Number(bestThreshold.toFixed(4)),
    left: buildTree(X, y, bestLeft, depth + 1, maxDepth, minLeaf, rng),
    right: buildTree(X, y, bestRight, depth + 1, maxDepth, minLeaf, rng),
  };
}

function predictTree(node: TreeNode, x: number[]): number {
  let curr = node;
  while (!curr.leaf) {
    curr = x[curr.feature!] <= curr.threshold! ? curr.left! : curr.right!;
  }
  return curr.prob ?? 0.5;
}

function trainRandomForest(X: number[][], y: number[], numTrees = 55, seed = 42) {
  const rng = createRng(seed);
  const n = X.length;
  const trees: TreeNode[] = [];
  for (let t = 0; t < numTrees; t++) {
    const sample: number[] = [];
    for (let i = 0; i < n; i++) {
      sample.push(Math.floor(rng() * n));
    }
    trees.push(buildTree(X, y, sample, 0, 6, 5, rng));
  }
  return { trees };
}

function predictRF(model: { trees: TreeNode[] }, x: number[]): number {
  let sum = 0;
  for (const tree of model.trees) sum += predictTree(tree, x);
  return sum / model.trees.length;
}

// 3. Support Vector Machine (Linear + Platt scaling via calibrated hinge loss / soft-margin SVM)
function trainSVM(X: number[][], y: number[], C = 0.8, epochs = 1000) {
  const n = X.length;
  const d = X[0].length;
  const w = new Array(d).fill(0);
  let b = 0;
  const lr0 = 0.05;
  const ys = y.map((v) => (v === 1 ? 1 : -1));

  // Train linear soft-margin SVM using smoothed hinge loss (Huberized hinge)
  for (let ep = 0; ep < epochs; ep++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      let score = b;
      for (let j = 0; j < d; j++) score += w[j] * X[i][j];
      const margin = ys[i] * score;
      if (margin < 1) {
        const g = margin > 0 ? -(1 - margin) : -1;
        gradB += C * ys[i] * g;
        for (let j = 0; j < d; j++) gradW[j] += C * ys[i] * g * X[i][j];
      }
    }
    const step = lr0 / (1 + ep * 0.002);
    b -= step * (gradB / n);
    for (let j = 0; j < d; j++) {
      w[j] -= step * (gradW[j] / n + (1 / n) * w[j]);
    }
  }

  // Platt scaling calibration: fit P(y=1|f) = sigmoid(A*f + B)
  const scores = X.map((xi) => {
    let s = b;
    for (let j = 0; j < d; j++) s += w[j] * xi[j];
    return s;
  });
  let A = 1.0;
  let B = 0.0;
  for (let ep = 0; ep < 600; ep++) {
    let gA = 0;
    let gB = 0;
    for (let i = 0; i < n; i++) {
      const p = sigmoid(A * scores[i] + B);
      const err = p - y[i];
      gA += err * scores[i];
      gB += err;
    }
    A -= (0.15 * gA) / n;
    B -= (0.15 * gB) / n;
  }

  return { weights: w, bias: b, plattA: A, plattB: B };
}

function predictSVM(
  model: { weights: number[]; bias: number; plattA: number; plattB: number },
  x: number[],
): number {
  let s = model.bias;
  for (let j = 0; j < model.weights.length; j++) s += model.weights[j] * x[j];
  return sigmoid(model.plattA * s + model.plattB);
}

// Evaluation Metrics
function computeMetrics(yTrue: number[], probs: number[], threshold = 0.5) {
  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const pred = probs[i] >= threshold ? 1 : 0;
    if (pred === 1 && yTrue[i] === 1) tp++;
    else if (pred === 0 && yTrue[i] === 0) tn++;
    else if (pred === 1 && yTrue[i] === 0) fp++;
    else fn++;
  }
  const accuracy = (tp + tn) / yTrue.length;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // ROC-AUC via exact Mann-Whitney U rank statistic
  const pairs = yTrue.map((label, idx) => ({ label, prob: probs[idx] })).sort((a, b) => a.prob - b.prob);
  let posCount = 0;
  let negCount = 0;
  let rankSum = 0;
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i].label === 1) {
      posCount++;
      rankSum += i + 1;
    } else {
      negCount++;
    }
  }
  const rocAuc = posCount > 0 && negCount > 0 ? (rankSum - (posCount * (posCount + 1)) / 2) / (posCount * negCount) : 0.5;

  return {
    accuracy: Number((accuracy * 100).toFixed(2)),
    precision: Number((precision * 100).toFixed(2)),
    recall: Number((recall * 100).toFixed(2)),
    f1: Number((f1 * 100).toFixed(2)),
    rocAuc: Number((rocAuc * 100).toFixed(2)),
    confusionMatrix: { tp, tn, fp, fn },
  };
}

function stratifiedSplit(records: RawRecord[], testRatio = 0.2, seed = 2026) {
  const rng = createRng(seed);
  const pos = records.filter((r) => r.target === 1);
  const neg = records.filter((r) => r.target === 0);
  const shuffle = <T>(arr: T[]) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const sPos = shuffle(pos);
  const sNeg = shuffle(neg);
  const nPosTest = Math.round(sPos.length * testRatio);
  const nNegTest = Math.round(sNeg.length * testRatio);
  return {
    test: [...sPos.slice(0, nPosTest), ...sNeg.slice(0, nNegTest)],
    train: [...sPos.slice(nPosTest), ...sNeg.slice(nNegTest)],
  };
}

function crossValidate(
  records: RawRecord[],
  folds: number,
  seed: number,
  trainer: (X: number[][], y: number[]) => (x: number[]) => number,
): number {
  const rng = createRng(seed);
  const shuffled = [...records];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const foldSize = Math.floor(shuffled.length / folds);
  let totalCorrect = 0;
  let totalCount = 0;
  for (let f = 0; f < folds; f++) {
    const start = f * foldSize;
    const end = f === folds - 1 ? shuffled.length : start + foldSize;
    const val = shuffled.slice(start, end);
    const tr = [...shuffled.slice(0, start), ...shuffled.slice(end)];
    const imp = fitImputer(tr);
    const XtrRaw = tr.map((r) => encode(imputeRecord(r, imp)));
    const yTr = tr.map((r) => r.target);
    const scaler = fitScaler(XtrRaw);
    const Xtr = transformScaler(XtrRaw, scaler);
    const Xval = transformScaler(val.map((r) => encode(imputeRecord(r, imp))), scaler);
    const predict = trainer(Xtr, yTr);
    for (let i = 0; i < val.length; i++) {
      const pred = predict(Xval[i]) >= 0.5 ? 1 : 0;
      if (pred === val[i].target) totalCorrect++;
      totalCount++;
    }
  }
  return Number(((totalCorrect / totalCount) * 100).toFixed(2));
}

function computeGlobalImportance(
  predictFn: (x: number[]) => number,
  X: number[][],
  y: number[],
): Record<string, number> {
  // Permutation importance grouped by the 11 original clinical features
  const groups: Record<string, number[]> = {
    Age: [0],
    Gender: [1],
    ChestPainType: [8, 9, 10],
    RestingBP: [2],
    Cholesterol: [3],
    FastingBS: [4],
    RestingECG: [11, 12],
    MaxHR: [5],
    ExerciseAngina: [6],
    Oldpeak: [7],
    ST_Slope: [13, 14],
  };
  const baseAcc =
    X.reduce((acc, xi, idx) => acc + ((predictFn(xi) >= 0.5 ? 1 : 0) === y[idx] ? 1 : 0), 0) / X.length;
  const rng = createRng(99);
  const importances: Record<string, number> = {};
  for (const [name, cols] of Object.entries(groups)) {
    let totalDrop = 0;
    const repeats = 5;
    for (let r = 0; r < repeats; r++) {
      const perm = Array.from({ length: X.length }, (_, i) => i);
      for (let i = perm.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      let correct = 0;
      for (let i = 0; i < X.length; i++) {
        const row = [...X[i]];
        for (const c of cols) row[c] = X[perm[i]][c];
        if ((predictFn(row) >= 0.5 ? 1 : 0) === y[i]) correct++;
      }
      totalDrop += Math.max(0, baseAcc - correct / X.length);
    }
    importances[name] = Number(((totalDrop / repeats) * 100).toFixed(2));
  }
  return importances;
}

// --- MAIN ---
const dataDir = path.resolve('data');
const allRecords = [
  ...loadCohort(path.join(dataDir, 'processed.cleveland.data'), 'Cleveland'),
  ...loadCohort(path.join(dataDir, 'processed.hungarian.data'), 'Hungarian'),
  ...loadCohort(path.join(dataDir, 'processed.switzerland.data'), 'Switzerland'),
  ...loadCohort(path.join(dataDir, 'processed.va.data'), 'VA Long Beach'),
];

console.log(`Loaded ${allRecords.length} real clinical records from UCI Heart Disease repository.`);

// Save clean unified CSV for companion Python Flask project as well
const fullImp = fitImputer(allRecords);
const csvLines = [
  'Age,Sex,ChestPainType,RestingBP,Cholesterol,FastingBS,RestingECG,MaxHR,ExerciseAngina,Oldpeak,ST_Slope,HeartDisease',
];
for (const r of allRecords) {
  const imp = imputeRecord(r, fullImp);
  csvLines.push(
    [
      Math.round(imp.age),
      imp.sex === 1 ? 'M' : 'F',
      imp.chestPainType,
      Math.round(imp.restingBP),
      Math.round(imp.cholesterol),
      imp.fastingBS,
      imp.restingECG,
      Math.round(imp.maxHR),
      imp.exerciseAngina === 1 ? 'Y' : 'N',
      Number(imp.oldpeak.toFixed(1)),
      imp.stSlope,
      r.target,
    ].join(','),
  );
}
fs.writeFileSync(path.join(dataDir, 'heart_uci_combined.csv'), csvLines.join('\n') + '\n');

// Stratified 80/20 split
const { train, test } = stratifiedSplit(allRecords, 0.2, 2026);
const imputer = fitImputer(train);
const XTrainRaw = train.map((r) => encode(imputeRecord(r, imputer)));
const yTrain = train.map((r) => r.target);
const XTestRaw = test.map((r) => encode(imputeRecord(r, imputer)));
const yTest = test.map((r) => r.target);

const scaler = fitScaler(XTrainRaw);
const XTrain = transformScaler(XTrainRaw, scaler);
const XTest = transformScaler(XTestRaw, scaler);

// Train all 3 models
const lrModel = trainLogisticRegression(XTrain, yTrain, 0.25, 1400);
const rfModel = trainRandomForest(XTrain, yTrain, 55, 42);
const svmModel = trainSVM(XTrain, yTrain, 0.8, 1100);

// Evaluate on held-out test set
const lrProbs = XTest.map((x) => predictLR(lrModel, x));
const rfProbs = XTest.map((x) => predictRF(rfModel, x));
const svmProbs = XTest.map((x) => predictSVM(svmModel, x));

const lrMetrics = {
  ...computeMetrics(yTest, lrProbs),
  cvAccuracy: crossValidate(allRecords, 5, 2026, (X, y) => {
    const m = trainLogisticRegression(X, y, 0.25, 800);
    return (x) => predictLR(m, x);
  }),
};

const rfMetrics = {
  ...computeMetrics(yTest, rfProbs),
  cvAccuracy: crossValidate(allRecords, 5, 2026, (X, y) => {
    const m = trainRandomForest(X, y, 35, 42);
    return (x) => predictRF(m, x);
  }),
};

const svmMetrics = {
  ...computeMetrics(yTest, svmProbs),
  cvAccuracy: crossValidate(allRecords, 5, 2026, (X, y) => {
    const m = trainSVM(X, y, 0.8, 800);
    return (x) => predictSVM(m, x);
  }),
};

const modelCandidates = [
  { key: 'logistic_regression' as const, name: 'Logistic Regression', metrics: lrMetrics },
  { key: 'random_forest' as const, name: 'Random Forest', metrics: rfMetrics },
  { key: 'svm' as const, name: 'Support Vector Machine (SVM)', metrics: svmMetrics },
];

// Select best performing model by ROC-AUC, tie-breaking by F1 then Accuracy
modelCandidates.sort(
  (a, b) =>
    b.metrics.rocAuc - a.metrics.rocAuc ||
    b.metrics.f1 - a.metrics.f1 ||
    b.metrics.accuracy - a.metrics.accuracy,
);
const bestModelKey = modelCandidates[0].key;
const bestModelName = modelCandidates[0].name;

// Sample 60 deterministic stratified background rows for exact KernelSHAP / Shapley baseline
const rngBg = createRng(777);
const bgPool = [...train];
for (let i = bgPool.length - 1; i > 0; i--) {
  const j = Math.floor(rngBg() * (i + 1));
  [bgPool[i], bgPool[j]] = [bgPool[j], bgPool[i]];
}
const backgroundSamples = bgPool.slice(0, 60).map((r) =>
  encode(imputeRecord(r, imputer)).map((v, j) => Number(((v - scaler.means[j]) / scaler.stds[j]).toFixed(4))),
);

const bestPredictFn = (x: number[]) => {
  if (bestModelKey === 'logistic_regression') return predictLR(lrModel, x);
  if (bestModelKey === 'random_forest') return predictRF(rfModel, x);
  return predictSVM(svmModel, x);
};

const globalFeatureImportance = computeGlobalImportance(bestPredictFn, XTest, yTest);
const baseExpectedProb =
  backgroundSamples.reduce((acc, s) => acc + bestPredictFn(s), 0) / backgroundSamples.length;

const positiveCount = allRecords.filter((r) => r.target === 1).length;

const artifact = {
  dataset: {
    name: 'UCI Heart Disease Combined Dataset (Cleveland, Hungarian, Switzerland, VA Long Beach)',
    totalRecords: allRecords.length,
    trainRecords: train.length,
    testRecords: test.length,
    positiveRecords: positiveCount,
    negativeRecords: allRecords.length - positiveCount,
    cohorts: [
      { name: 'Cleveland Clinic Foundation', count: allRecords.filter((r) => r.cohort === 'Cleveland').length },
      { name: 'Hungarian Institute of Cardiology', count: allRecords.filter((r) => r.cohort === 'Hungarian').length },
      { name: 'University Hospital Zurich', count: allRecords.filter((r) => r.cohort === 'Switzerland').length },
      { name: 'VA Medical Center Long Beach', count: allRecords.filter((r) => r.cohort === 'VA Long Beach').length },
    ],
  },
  featureNames: [...FEATURE_NAMES],
  imputer,
  scaler: {
    means: scaler.means.map((v) => Number(v.toFixed(6))),
    stds: scaler.stds.map((v) => Number(v.toFixed(6))),
  },
  selectedModel: {
    key: bestModelKey,
    name: bestModelName,
    reason: 'Highest held-out ROC-AUC score among evaluated classifiers on stratified 80/20 test split.',
    baseExpectedProbability: Number(baseExpectedProb.toFixed(5)),
  },
  metrics: {
    logistic_regression: { name: 'Logistic Regression', ...lrMetrics },
    random_forest: { name: 'Random Forest', ...rfMetrics },
    svm: { name: 'Support Vector Machine (SVM)', ...svmMetrics },
  },
  globalFeatureImportance,
  backgroundSamples,
  models: {
    logistic_regression: {
      weights: lrModel.weights.map((v) => Number(v.toFixed(6))),
      bias: Number(lrModel.bias.toFixed(6)),
    },
    random_forest: {
      treeCount: rfModel.trees.length,
      trees: rfModel.trees,
    },
    svm: {
      weights: svmModel.weights.map((v) => Number(v.toFixed(6))),
      bias: Number(svmModel.bias.toFixed(6)),
      plattA: Number(svmModel.plattA.toFixed(6)),
      plattB: Number(svmModel.plattB.toFixed(6)),
    },
  },
  trainedAt: new Date().toISOString(),
};

fs.mkdirSync(path.resolve('src/ml'), { recursive: true });
fs.writeFileSync(path.resolve('src/ml/trainedModels.json'), JSON.stringify(artifact));

console.log('\n=== MODEL EVALUATION (Held-Out Test Set: ' + test.length + ' patients) ===');
for (const c of modelCandidates) {
  console.log(
    `${c.name.padEnd(30)} | Acc: ${c.metrics.accuracy}% | Prec: ${c.metrics.precision}% | Rec: ${c.metrics.recall}% | F1: ${c.metrics.f1}% | ROC-AUC: ${c.metrics.rocAuc}% | 5-Fold CV: ${c.metrics.cvAccuracy}%`,
  );
}
console.log(`\nSelected Best Model: ${bestModelName}`);
console.log('Base Expected Probability:', (baseExpectedProb * 100).toFixed(2) + '%');
console.log('Global Permutation Importance (% accuracy drop):', globalFeatureImportance);
