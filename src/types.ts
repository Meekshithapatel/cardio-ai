export type SexCode = 'M' | 'F';
export type ChestPainCode = 'TA' | 'ATA' | 'NAP' | 'ASY';
export type RestingECGCode = 'Normal' | 'ST' | 'LVH';
export type ExerciseAnginaCode = 'Y' | 'N';
export type STSlopeCode = 'Up' | 'Flat' | 'Down';
export type ModelKey = 'logistic_regression' | 'random_forest' | 'svm';
export type RiskCategory = 'Low' | 'Moderate' | 'High';

export interface ClinicalInputs {
  age: number;
  sex: SexCode;
  chestPainType: ChestPainCode;
  restingBP: number;
  cholesterol: number;
  fastingBS: 0 | 1;
  restingECG: RestingECGCode;
  maxHR: number;
  exerciseAngina: ExerciseAnginaCode;
  oldpeak: number;
  stSlope: STSlopeCode;
}

export interface ShapContribution {
  feature: keyof ClinicalInputs;
  label: string;
  value: string;
  shapValue: number; // Contribution in probability points (e.g. +0.12 = +12%)
  direction: 'increase' | 'decrease' | 'neutral';
  explanation: string;
}

export interface PredictionResult {
  id?: string;
  patientLabel?: string;
  inputs: ClinicalInputs;
  probability: number; // 0..1
  baseProbability: number; // 0..1
  prediction: 0 | 1;
  predictionLabel: string;
  riskCategory: RiskCategory;
  modelKey: ModelKey;
  modelName: string;
  shapValues: ShapContribution[];
  summaryText: string;
  modelComparisonProbabilities?: {
    logistic_regression: number;
    random_forest: number;
    svm: number;
  };
  createdAt?: string | Date;
}

export interface ModelMetrics {
  name: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  rocAuc: number;
  cvAccuracy: number;
  confusionMatrix: {
    tp: number;
    tn: number;
    fp: number;
    fn: number;
  };
}

export interface ModelsMetadata {
  dataset: {
    name: string;
    totalRecords: number;
    trainRecords: number;
    testRecords: number;
    positiveRecords: number;
    negativeRecords: number;
    cohorts: { name: string; count: number }[];
  };
  selectedModel: {
    key: ModelKey;
    name: string;
    reason: string;
    baseExpectedProbability: number;
  };
  metrics: Record<ModelKey, ModelMetrics>;
  globalFeatureImportance: Record<string, number>;
  trainedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  organization?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface BulkPatientInputRow {
  rowNumber: number;
  patientId: string;
  inputs: ClinicalInputs;
}

export interface BulkRowError {
  rowNumber: number;
  patientId: string;
  messages: string[];
}

export interface BulkPatientResult {
  id?: string;
  rowNumber: number;
  patientId: string;
  inputs: ClinicalInputs;
  probability: number;
  baseProbability: number;
  prediction: 0 | 1;
  predictionLabel: string;
  riskCategory: RiskCategory;
  modelKey: ModelKey;
  modelName: string;
  shapValues: ShapContribution[];
  summaryText: string;
}

export interface BulkPredictionResponse {
  modelKey: ModelKey;
  modelName: string;
  baseProbability: number;
  processedCount: number;
  skippedCount: number;
  avgProbability: number;
  summary: {
    low: number;
    moderate: number;
    high: number;
  };
  results: BulkPatientResult[];
  rowErrors: BulkRowError[];
}

export interface BulkUploadRecord {
  id: string;
  fileName: string;
  modelKey: ModelKey;
  modelName: string;
  totalPatients: number;
  lowCount: number;
  moderateCount: number;
  highCount: number;
  avgProbability: number;
  createdAt: Date;
}

