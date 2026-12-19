import { useState } from 'react';
import { Search, Eye, Trash2, Plus, ClipboardList } from 'lucide-react';
import type { PredictionResult, RiskCategory } from '../types.ts';

interface HistoryViewProps {
  predictions: PredictionResult[];
  loading: boolean;
  onSelectPrediction: (pred: PredictionResult) => void;
  onDeletePrediction: (id: string) => Promise<void>;
  onNewPrediction: () => void;
}

export function HistoryView({
  predictions,
  loading,
  onSelectPrediction,
  onDeletePrediction,
  onNewPrediction,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | RiskCategory>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = predictions.filter((p) => {
    if (filter !== 'All' && p.riskCategory !== filter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${p.patientLabel ?? ''} ${p.modelName} ${p.riskCategory} ${p.predictionLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeletePrediction(id);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Prediction History</h1>
          <p className="text-sm text-slate-600 mt-1">
            Review saved risk assessments, probabilities, and full SHAP factor breakdowns.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewPrediction}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Prediction
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#ECF3F9] rounded-lg w-fit">
          {(['All', 'Low', 'Moderate', 'High'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filter === tab
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assessments..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
          />
        </div>
      </div>

      {/* Table / Empty / Loading */}
      <div className="bg-white border border-[#D8E6F2] rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-semibold text-[#0F2942]">
              {predictions.length === 0 ? 'No predictions saved yet' : 'No matching assessments'}
            </h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              {predictions.length === 0
                ? 'Run your first heart disease risk assessment to see results and SHAP explanations saved here.'
                : 'Try changing your search query or risk category filter.'}
            </p>
            {predictions.length === 0 && (
              <button
                type="button"
                onClick={onNewPrediction}
                className="inline-flex items-center gap-2 px-5 py-2.5 mt-2 text-sm font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#163A5F] cursor-pointer"
              >
                Start First Assessment
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F6F9FC] text-xs font-semibold text-slate-600 border-b border-[#D8E6F2]">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Label</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Probability</th>
                  <th className="px-4 py-3">Risk Category</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const dateText = item.createdAt
                    ? new Date(item.createdAt).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })
                    : '—';
                  const riskColor =
                    item.riskCategory === 'High'
                      ? 'text-rose-700'
                      : item.riskCategory === 'Moderate'
                        ? 'text-amber-700'
                        : 'text-[#0F766E]';

                  return (
                    <tr key={item.id} className="hover:bg-[#F9FBFD]">
                      <td className="px-6 py-3.5 text-slate-600 whitespace-nowrap font-mono text-xs tabular-nums">
                        {dateText}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#0F2942] whitespace-nowrap">
                        {item.patientLabel || `Age ${item.inputs.age} · ${item.inputs.sex === 'M' ? 'Male' : 'Female'}`}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                        {item.modelName}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-[#0F2942]">
                        {(item.probability * 100).toFixed(1)}%
                      </td>
                      <td className={`px-4 py-3.5 font-semibold whitespace-nowrap ${riskColor}`}>
                        {item.riskCategory} Risk
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <span className="inline-flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => item.id && handleConfirmDelete(item.id)}
                              className="px-2.5 py-1 font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 cursor-pointer"
                            >
                              {deletingId === item.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-slate-600 hover:text-[#0F2942] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onSelectPrediction(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F2942] border border-[#D8E6F2] rounded-md hover:bg-[#ECF3F9] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>
                            {item.id && (
                              <button
                                type="button"
                                aria-label="Delete assessment"
                                onClick={() => setConfirmDeleteId(item.id!)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
