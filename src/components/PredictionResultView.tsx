import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Printer,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  Plus,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
  PieChart,
  Pie,
} from 'recharts';
import { DisclaimerBanner } from './DisclaimerBanner.tsx';
import type { PredictionResult } from '../types.ts';

interface PredictionResultViewProps {
  result: PredictionResult;
  onNewPrediction: () => void;
  onBackToHistory: () => void;
}

export function PredictionResultView({
  result,
  onNewPrediction,
  onBackToHistory,
}: PredictionResultViewProps) {
  const probPct = Number((result.probability * 100).toFixed(1));
  const basePct = Number((result.baseProbability * 100).toFixed(1));

  const riskPalette =
    result.riskCategory === 'High'
      ? { color: '#DC2626', bg: 'bg-rose-50', border: 'border-rose-200', text: 'text-rose-700', Icon: AlertOctagon }
      : result.riskCategory === 'Moderate'
        ? { color: '#D97706', bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', Icon: AlertTriangle }
        : { color: '#0D9488', bg: 'bg-[#F0FDFA]', border: 'border-teal-200', text: 'text-[#0F766E]', Icon: ShieldCheck };

  const RiskIcon = riskPalette.Icon;

  const gaugeData = [
    { name: 'Predicted Risk', value: probPct },
    { name: 'Remaining', value: Math.max(0, 100 - probPct) },
  ];

  const shapChartData = [...result.shapValues]
    .sort((a, b) => Math.abs(b.shapValue) - Math.abs(a.shapValue))
    .map((item) => ({
      name: item.label,
      impact: Number((item.shapValue * 100).toFixed(2)),
      value: item.value,
      explanation: item.explanation,
    }));

  const increasingFactors = result.shapValues.filter((s) => s.direction === 'increase');
  const decreasingFactors = result.shapValues.filter((s) => s.direction === 'decrease');

  const dateLabel = result.createdAt
    ? new Date(result.createdAt).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Just now';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBackToHistory}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F2942] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Prediction History
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F2942] bg-white border border-[#D8E6F2] rounded-lg hover:bg-[#ECF3F9] transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
          <button
            type="button"
            onClick={onNewPrediction}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Assessment
          </button>
        </div>
      </div>

      {/* Primary Result Summary Card */}
      <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Risk Radial Chart */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <div className="relative w-48 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={gaugeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={84}
                    startAngle={220}
                    endAngle={-40}
                    dataKey="value"
                    stroke="none"
                  >
                    <Cell fill={riskPalette.color} />
                    <Cell fill="#E6EEF5" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono tabular-nums text-4xl font-bold text-[#0F2942]">
                  {probPct}%
                </span>
                <span className="text-xs text-slate-500 mt-0.5">Risk Probability</span>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Cohort baseline: <span className="font-mono tabular-nums">{basePct}%</span>
            </p>
          </div>

          {/* Text Outcome & Model Context */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{result.patientLabel || 'Clinical Assessment'}</span>
              <span aria-hidden="true">·</span>
              <span>{dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Model: {result.modelName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2942]">
                {result.predictionLabel}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-xs font-semibold ${riskPalette.bg} ${riskPalette.border} ${riskPalette.text}`}
              >
                <RiskIcon className="w-3.5 h-3.5" />
                {result.riskCategory} Risk
              </span>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{result.summaryText}</p>

            {/* Cross-Model Probability Snapshot */}
            {result.modelComparisonProbabilities && (
              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(
                  [
                    { key: 'random_forest', name: 'Random Forest' },
                    { key: 'logistic_regression', name: 'Logistic Regression' },
                    { key: 'svm', name: 'SVM' },
                  ] as const
                ).map((m) => (
                  <div key={m.key} className="space-y-0.5">
                    <p className="text-xs text-slate-500">
                      {m.name}
                      {m.key === result.modelKey ? ' · Active' : ''}
                    </p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#0F2942]">
                      {(result.modelComparisonProbabilities![m.key] * 100).toFixed(1)}%
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SHAP Feature Importance Diverging Bar Chart */}
      <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">
              SHAP Explainable AI — Feature Impact
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Percentage-point shift relative to the {basePct}% training baseline. Positive values
              push risk higher; negative values lower estimated risk.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" />
              Increases risk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0D9488]" />
              Decreases risk
            </span>
          </div>
        </div>

        <div className="h-[360px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={shapChartData}
              layout="vertical"
              margin={{ top: 4, right: 28, left: 20, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}`}
                tick={{ fill: '#475569', fontSize: 11 }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={150}
                tick={{ fill: '#0F2942', fontSize: 12 }}
              />
              <ReferenceLine x={0} stroke="#64748B" strokeWidth={1.2} />
              <Tooltip
                formatter={(val) => {
                  const n = Number(val);
                  return [`${n > 0 ? '+' : ''}${n.toFixed(2)} percentage pts`, 'SHAP Impact'];
                }}
                contentStyle={{
                  borderRadius: '10px',
                  border: '1px solid #D8E6F2',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="impact" radius={[3, 3, 3, 3]}>
                {shapChartData.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={
                      entry.impact > 0.4
                        ? '#DC2626'
                        : entry.impact < -0.4
                          ? '#0D9488'
                          : '#94A3B8'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Risk Increasing vs Risk Decreasing Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="w-5 h-5 text-rose-600" />
            <h3 className="text-base font-bold text-[#0F2942]">Factors Increasing Risk</h3>
          </div>
          {increasingFactors.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {increasingFactors.map((item) => (
                <div key={item.feature} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-[#0F2942]">
                      {item.label}{' '}
                      <span className="font-normal text-slate-500">({item.value})</span>
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-rose-700 shrink-0">
                      +{(item.shapValue * 100).toFixed(1)} pp
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.explanation}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No submitted clinical factors meaningfully increased risk above baseline.
            </p>
          )}
        </div>

        <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ArrowDownRight className="w-5 h-5 text-[#0D9488]" />
            <h3 className="text-base font-bold text-[#0F2942]">Factors Decreasing Risk</h3>
          </div>
          {decreasingFactors.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {decreasingFactors.map((item) => (
                <div key={item.feature} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-[#0F2942]">
                      {item.label}{' '}
                      <span className="font-normal text-slate-500">({item.value})</span>
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#0F766E] shrink-0">
                      {(item.shapValue * 100).toFixed(1)} pp
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.explanation}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No submitted clinical factors meaningfully lowered risk below baseline.
            </p>
          )}
        </div>
      </div>

      {/* Patient Clinical Input Snapshot */}
      <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-[#0F2942]">Submitted Clinical Inputs</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-sm">
          {result.shapValues.map((item) => (
            <div key={item.feature} className="pb-2 border-b border-slate-100">
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className="font-medium text-[#0F2942] mt-0.5">{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      <DisclaimerBanner />
    </div>
  );
}
