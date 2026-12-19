import { useState, type FormEvent } from 'react';
import { Loader2, AlertCircle, ArrowRight, RotateCcw } from 'lucide-react';
import { DisclaimerBanner } from './DisclaimerBanner.tsx';
import type { ClinicalInputs, ModelKey, ModelsMetadata, PredictionResult } from '../types.ts';

interface PredictionFormViewProps {
  modelsMetadata: ModelsMetadata | null;
  onResult: (result: PredictionResult) => Promise<void>;
}

const DEFAULT_INPUTS: ClinicalInputs = {
  age: 52,
  sex: 'M',
  chestPainType: 'NAP',
  restingBP: 128,
  cholesterol: 210,
  fastingBS: 0,
  restingECG: 'Normal',
  maxHR: 155,
  exerciseAngina: 'N',
  oldpeak: 0.6,
  stSlope: 'Up',
};

const LOWER_RISK_PRESET: ClinicalInputs = {
  age: 38,
  sex: 'F',
  chestPainType: 'ATA',
  restingBP: 118,
  cholesterol: 185,
  fastingBS: 0,
  restingECG: 'Normal',
  maxHR: 174,
  exerciseAngina: 'N',
  oldpeak: 0.0,
  stSlope: 'Up',
};

const HIGHER_RISK_PRESET: ClinicalInputs = {
  age: 63,
  sex: 'M',
  chestPainType: 'ASY',
  restingBP: 152,
  cholesterol: 274,
  fastingBS: 1,
  restingECG: 'LVH',
  maxHR: 112,
  exerciseAngina: 'Y',
  oldpeak: 2.6,
  stSlope: 'Flat',
};

export function PredictionFormView({ modelsMetadata, onResult }: PredictionFormViewProps) {
  const [inputs, setInputs] = useState<ClinicalInputs>(DEFAULT_INPUTS);
  const [patientLabel, setPatientLabel] = useState('');
  const [modelKey, setModelKey] = useState<ModelKey>(
    modelsMetadata?.selectedModel.key ?? 'random_forest',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateField = <K extends keyof ClinicalInputs>(key: K, value: ClinicalInputs[K]) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputs,
          modelKey,
          patientLabel: patientLabel.trim() || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Prediction failed. Please verify your inputs.');
      }
      await onResult(data as PredictionResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach prediction service.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">New Heart Disease Assessment</h1>
          <p className="text-sm text-slate-600 mt-1">
            Enter 11 routine clinical parameters to compute risk probability and SHAP explanations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setInputs(LOWER_RISK_PRESET);
              setPatientLabel('Sample — Lower Risk');
              setError(null);
            }}
            className="px-3 py-1.5 text-xs font-medium text-[#0F766E] border border-[#0D9488]/30 bg-[#F0FDFA] rounded-lg hover:bg-teal-100/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            Load Lower-Risk Sample
          </button>
          <button
            type="button"
            onClick={() => {
              setInputs(HIGHER_RISK_PRESET);
              setPatientLabel('Sample — Elevated Risk');
              setError(null);
            }}
            className="px-3 py-1.5 text-xs font-medium text-[#0F2942] border border-[#D8E6F2] bg-white rounded-lg hover:bg-[#ECF3F9] transition-colors cursor-pointer whitespace-nowrap"
          >
            Load Elevated-Risk Sample
          </button>
        </div>
      </div>

      <DisclaimerBanner compact />

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#D8E6F2] rounded-2xl p-6 sm:p-8 space-y-8"
      >
        {/* Optional Label & Model Choice */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pb-6 border-b border-slate-100">
          <div>
            <label
              htmlFor="patientLabel"
              className="block text-xs font-semibold text-[#0F2942] mb-1.5"
            >
              Assessment Label <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="patientLabel"
              type="text"
              maxLength={80}
              value={patientLabel}
              onChange={(e) => setPatientLabel(e.target.value)}
              placeholder="e.g. Case Study 04 or Self Check"
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label
              htmlFor="modelKey"
              className="block text-xs font-semibold text-[#0F2942] mb-1.5"
            >
              Classification Model
            </label>
            <select
              id="modelKey"
              value={modelKey}
              onChange={(e) => setModelKey(e.target.value as ModelKey)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            >
              <option value="random_forest">
                Random Forest (Recommended · Highest ROC-AUC)
              </option>
              <option value="logistic_regression">Logistic Regression</option>
              <option value="svm">Support Vector Machine (SVM)</option>
            </select>
          </div>
        </div>

        {/* Section 1: Demographics & Symptoms */}
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-[#0F2942]">
            01. Demographics &amp; Symptom Profile
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label htmlFor="age" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Age (years)
              </label>
              <input
                id="age"
                type="number"
                required
                min={18}
                max={120}
                value={inputs.age}
                onChange={(e) => updateField('age', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              />
            </div>

            <div>
              <label htmlFor="sex" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Gender
              </label>
              <select
                id="sex"
                value={inputs.sex}
                onChange={(e) => updateField('sex', e.target.value as ClinicalInputs['sex'])}
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-1">
              <label
                htmlFor="chestPainType"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Chest Pain Type
              </label>
              <select
                id="chestPainType"
                value={inputs.chestPainType}
                onChange={(e) =>
                  updateField('chestPainType', e.target.value as ClinicalInputs['chestPainType'])
                }
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                <option value="TA">Typical Angina (TA)</option>
                <option value="ATA">Atypical Angina (ATA)</option>
                <option value="NAP">Non-Anginal Pain (NAP)</option>
                <option value="ASY">Asymptomatic (ASY)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Vitals & Lab Values */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <h2 className="text-sm font-semibold text-[#0F2942]">
            02. Resting Vitals &amp; Laboratory Indicators
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="restingBP"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Resting Blood Pressure (mm Hg)
              </label>
              <input
                id="restingBP"
                type="number"
                required
                min={60}
                max={260}
                value={inputs.restingBP}
                onChange={(e) => updateField('restingBP', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              />
              <p className="text-[11px] text-slate-500 mt-1">Typical range: 90–180 mm Hg</p>
            </div>

            <div>
              <label
                htmlFor="cholesterol"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Cholesterol (mg/dL)
              </label>
              <input
                id="cholesterol"
                type="number"
                required
                min={0}
                max={700}
                value={inputs.cholesterol}
                onChange={(e) => updateField('cholesterol', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              />
              <p className="text-[11px] text-slate-500 mt-1">Desirable: under 200 mg/dL</p>
            </div>

            <div>
              <label
                htmlFor="fastingBS"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Fasting Blood Sugar
              </label>
              <select
                id="fastingBS"
                value={inputs.fastingBS}
                onChange={(e) => updateField('fastingBS', Number(e.target.value) as 0 | 1)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                <option value={0}>≤ 120 mg/dL (Normal)</option>
                <option value={1}>&gt; 120 mg/dL (Elevated)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 3: ECG & Exercise Stress Test */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <h2 className="text-sm font-semibold text-[#0F2942]">
            03. ECG &amp; Exercise Stress Parameters
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="restingECG"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Resting ECG
              </label>
              <select
                id="restingECG"
                value={inputs.restingECG}
                onChange={(e) =>
                  updateField('restingECG', e.target.value as ClinicalInputs['restingECG'])
                }
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                <option value="Normal">Normal</option>
                <option value="ST">ST-T Wave Abnormality</option>
                <option value="LVH">Left Ventricular Hypertrophy (LVH)</option>
              </select>
            </div>

            <div>
              <label htmlFor="maxHR" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Maximum Heart Rate (bpm)
              </label>
              <input
                id="maxHR"
                type="number"
                required
                min={50}
                max={250}
                value={inputs.maxHR}
                onChange={(e) => updateField('maxHR', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              />
              <p className="text-[11px] text-slate-500 mt-1">Observed peak HR: 60–202 bpm</p>
            </div>

            <div>
              <label
                htmlFor="exerciseAngina"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Exercise-Induced Angina
              </label>
              <select
                id="exerciseAngina"
                value={inputs.exerciseAngina}
                onChange={(e) =>
                  updateField(
                    'exerciseAngina',
                    e.target.value as ClinicalInputs['exerciseAngina'],
                  )
                }
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                <option value="N">No</option>
                <option value="Y">Yes</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="oldpeak"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Oldpeak (ST Depression)
              </label>
              <input
                id="oldpeak"
                type="number"
                step="0.1"
                required
                min={-3}
                max={10}
                value={inputs.oldpeak}
                onChange={(e) => updateField('oldpeak', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              />
              <p className="text-[11px] text-slate-500 mt-1">Exercise ST depression vs rest</p>
            </div>

            <div>
              <label
                htmlFor="stSlope"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                ST Slope
              </label>
              <select
                id="stSlope"
                value={inputs.stSlope}
                onChange={(e) =>
                  updateField('stSlope', e.target.value as ClinicalInputs['stSlope'])
                }
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
              >
                <option value="Up">Upsloping</option>
                <option value="Flat">Flat</option>
                <option value="Down">Downsloping</option>
              </select>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setInputs(DEFAULT_INPUTS);
              setPatientLabel('');
              setError(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-[#0F2942] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Form
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running Model &amp; SHAP...
              </>
            ) : (
              <>
                Predict Heart Disease Risk
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
