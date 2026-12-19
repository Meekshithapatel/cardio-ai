import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Award } from 'lucide-react';
import type { ModelsMetadata } from '../types.ts';

interface ModelPerformanceViewProps {
  modelsMetadata: ModelsMetadata | null;
}

export function ModelPerformanceView({ modelsMetadata }: ModelPerformanceViewProps) {
  if (!modelsMetadata) {
    return (
      <div className="bg-white border border-[#D8E6F2] rounded-2xl p-10 text-center text-sm text-slate-500">
        Loading model evaluation metrics...
      </div>
    );
  }

  const models = [
    { key: 'random_forest' as const, data: modelsMetadata.metrics.random_forest },
    { key: 'logistic_regression' as const, data: modelsMetadata.metrics.logistic_regression },
    { key: 'svm' as const, data: modelsMetadata.metrics.svm },
  ];

  const comparisonData = models.map((m) => ({
    name: m.key === 'svm' ? 'SVM' : m.data.name,
    Accuracy: m.data.accuracy,
    Precision: m.data.precision,
    Recall: m.data.recall,
    'F1 Score': m.data.f1,
    'ROC-AUC': m.data.rocAuc,
  }));

  const importanceData = Object.entries(modelsMetadata.globalFeatureImportance)
    .map(([feature, drop]) => ({ feature, importance: drop }))
    .sort((a, b) => b.importance - a.importance);

  const selectedMetrics = modelsMetadata.metrics[modelsMetadata.selectedModel.key];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">Model Performance &amp; Dataset</h1>
        <p className="text-sm text-slate-600 mt-1">
          Comparison of Logistic Regression, Random Forest, and SVM trained on the{' '}
          {modelsMetadata.dataset.totalRecords}-record UCI Heart Disease dataset.
        </p>
      </div>

      {/* Selected Best Model Summary */}
      <div className="bg-[#0F2942] text-white rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-teal-300">
            <Award className="w-4 h-4" />
            Selected Primary Model
          </div>
          <h2 className="text-2xl font-bold">{modelsMetadata.selectedModel.name}</h2>
          <p className="text-sm text-slate-300 max-w-xl">
            {modelsMetadata.selectedModel.reason}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-6 shrink-0">
          <div>
            <p className="font-mono tabular-nums text-2xl font-bold text-teal-300">
              {selectedMetrics.rocAuc}%
            </p>
            <p className="text-xs text-slate-300">ROC-AUC</p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-2xl font-bold text-white">
              {selectedMetrics.accuracy}%
            </p>
            <p className="text-xs text-slate-300">Test Acc.</p>
          </div>
          <div>
            <p className="font-mono tabular-nums text-2xl font-bold text-white">
              {selectedMetrics.recall}%
            </p>
            <p className="text-xs text-slate-300">Recall</p>
          </div>
        </div>
      </div>

      {/* Metrics Table */}
      <div className="bg-white border border-[#D8E6F2] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-[#0F2942]">
            Detailed Classification Metrics (Test Split: {modelsMetadata.dataset.testRecords} patients)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F9FC] text-xs font-semibold text-slate-600 border-b border-[#D8E6F2]">
              <tr>
                <th className="px-6 py-3">Model</th>
                <th className="px-4 py-3 text-right">Accuracy</th>
                <th className="px-4 py-3 text-right">Precision</th>
                <th className="px-4 py-3 text-right">Recall</th>
                <th className="px-4 py-3 text-right">F1 Score</th>
                <th className="px-4 py-3 text-right">ROC-AUC</th>
                <th className="px-6 py-3 text-right">5-Fold CV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {models.map((m) => {
                const isBest = m.key === modelsMetadata.selectedModel.key;
                return (
                  <tr key={m.key} className="hover:bg-[#F9FBFD]">
                    <td className="px-6 py-3.5 font-medium text-[#0F2942]">
                      {m.data.name}
                      {isBest && (
                        <span className="ml-2 text-xs font-medium text-[#0D9488]">· Selected</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {m.data.accuracy}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {m.data.precision}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {m.data.recall}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{m.data.f1}%</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-[#0F766E]">
                      {m.data.rocAuc}%
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-slate-600">
                      {m.data.cvAccuracy}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0F2942]">Metric Comparison (%)</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis domain={[70, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(val) => `${val}%`} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Accuracy" fill="#0F2942" radius={[3, 3, 0, 0]} />
                <Bar dataKey="F1 Score" fill="#2B6CB0" radius={[3, 3, 0, 0]} />
                <Bar dataKey="ROC-AUC" fill="#0D9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">
              Global Feature Importance
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Permutation accuracy drop (%) on held-out test set
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={importanceData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  type="category"
                  dataKey="feature"
                  width={108}
                  tick={{ fontSize: 11, fill: '#0F2942' }}
                />
                <Tooltip formatter={(val) => `${val}% accuracy drop`} />
                <Bar dataKey="importance" fill="#0D9488" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Dataset Composition */}
      <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-[#0F2942]">Dataset Cohorts</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modelsMetadata.dataset.cohorts.map((c) => (
            <div key={c.name} className="pb-2 border-b border-slate-100 sm:border-b-0">
              <p className="font-mono tabular-nums text-xl font-bold text-[#0F2942]">{c.count}</p>
              <p className="text-xs text-slate-600 mt-0.5">{c.name}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
