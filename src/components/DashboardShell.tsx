import { useState } from 'react';
import {
  LayoutDashboard,
  Activity,
  History,
  BarChart3,
  User as UserIcon,
  LogOut,
  Menu,
  X,
  Plus,
  ArrowRight,
  Eye,
  FileSpreadsheet,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BrandLogo } from './BrandLogo.tsx';
import { DisclaimerBanner } from './DisclaimerBanner.tsx';
import { PredictionFormView } from './PredictionFormView.tsx';
import { PredictionResultView } from './PredictionResultView.tsx';
import { BulkPredictionView } from './BulkPredictionView.tsx';
import { HistoryView } from './HistoryView.tsx';
import { ModelPerformanceView } from './ModelPerformanceView.tsx';
import { ProfileView } from './ProfileView.tsx';
import type { ModelsMetadata, PredictionResult, UserProfile } from '../types.ts';

export type DashboardTab =
  | 'overview'
  | 'predict'
  | 'bulk'
  | 'result'
  | 'history'
  | 'models'
  | 'profile';

interface DashboardShellProps {
  user: User;
  profile: UserProfile | null;
  modelsMetadata: ModelsMetadata | null;
  predictions: PredictionResult[];
  historyLoading: boolean;
  saveError: string | null;
  onClearSaveError: () => void;
  onSaveResult: (result: PredictionResult) => Promise<PredictionResult>;
  onDeletePrediction: (id: string) => Promise<void>;
  onProfileUpdated: (name: string, org: string) => void;
  onLogout: () => Promise<void>;
  onGoHome: () => void;
}

export function DashboardShell({
  user,
  profile,
  modelsMetadata,
  predictions,
  historyLoading,
  saveError,
  onClearSaveError,
  onSaveResult,
  onDeletePrediction,
  onProfileUpdated,
  onLogout,
  onGoHome,
}: DashboardShellProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<PredictionResult | null>(null);

  const displayName =
    profile?.displayName || user.displayName || user.email?.split('@')[0] || 'User';

  const navItems: { id: DashboardTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'predict', label: 'New Prediction', icon: Activity },
    { id: 'bulk', label: 'Bulk Prediction', icon: FileSpreadsheet },
    { id: 'history', label: 'Prediction History', icon: History },
    { id: 'models', label: 'Model Performance', icon: BarChart3 },
    { id: 'profile', label: 'User Profile', icon: UserIcon },
  ];

  const handleNavigate = (tab: DashboardTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
    onClearSaveError();
  };

  const handlePredictionComplete = async (result: PredictionResult) => {
    const saved = await onSaveResult(result);
    setSelectedResult(saved);
    setActiveTab('result');
  };

  const lowCount = predictions.filter((p) => p.riskCategory === 'Low').length;
  const modCount = predictions.filter((p) => p.riskCategory === 'Moderate').length;
  const highCount = predictions.filter((p) => p.riskCategory === 'High').length;
  const recentPredictions = predictions.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F6F9FC] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#091B2D]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0F2942] text-white flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 print:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
          <BrandLogo inverted onClick={onGoHome} />
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-300 hover:text-white rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id || (activeTab === 'result' && item.id === 'history');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/15 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{displayName}</p>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-white/5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#D8E6F2] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#0F2942] rounded-lg hover:bg-[#ECF3F9]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm font-medium text-slate-500 truncate">
              CardioLens XAI /{' '}
              <span className="text-[#0F2942] font-semibold">
                {activeTab === 'overview'
                  ? 'Dashboard'
                  : activeTab === 'predict'
                    ? 'New Prediction'
                    : activeTab === 'bulk'
                      ? 'Bulk Prediction / Upload Dataset'
                      : activeTab === 'result'
                        ? 'Prediction Result'
                        : activeTab === 'history'
                          ? 'Prediction History'
                          : activeTab === 'models'
                            ? 'Model Performance'
                            : 'User Profile'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('predict')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Prediction
          </button>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 p-4 sm:p-8 overflow-x-hidden">
          {saveError && (
            <div className="max-w-5xl mx-auto mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
              <span>{saveError}</span>
              <button
                type="button"
                onClick={onClearSaveError}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Welcome Card */}
              <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2942]">
                    Welcome back, {displayName}
                  </h1>
                  <p className="text-sm text-slate-600 max-w-xl">
                    Run a new explainable heart disease risk assessment or review your saved
                    predictions and SHAP feature breakdowns below.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavigate('bulk')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-[#0F2942] bg-white border border-[#D8E6F2] rounded-lg hover:bg-[#ECF3F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#0D9488]" />
                    Upload Dataset
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('predict')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#163A5F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    New Prediction
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Total Predictions</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-[#0F2942] mt-1.5">
                    {predictions.length}
                  </p>
                </div>
                <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Low Risk</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-[#0D9488] mt-1.5">
                    {lowCount}
                  </p>
                </div>
                <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Moderate Risk</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-amber-600 mt-1.5">
                    {modCount}
                  </p>
                </div>
                <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">High Risk</p>
                  <p className="font-mono tabular-nums text-3xl font-bold text-rose-600 mt-1.5">
                    {highCount}
                  </p>
                </div>
              </div>

              {/* Recent Predictions */}
              <div className="bg-white border border-[#D8E6F2] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#0F2942]">Previous Predictions</h2>
                  {predictions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleNavigate('history')}
                      className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                    >
                      View All History
                    </button>
                  )}
                </div>

                {historyLoading ? (
                  <div className="p-6 space-y-3">
                    {[1, 2].map((n) => (
                      <div key={n} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : recentPredictions.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-[#0F2942]">
                      No assessments recorded yet
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Submit a patient profile with the 11 clinical indicators to generate your
                      first risk estimate and SHAP feature explanation.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavigate('predict')}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] mt-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Run First Assessment
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F6F9FC] text-xs font-semibold text-slate-600 border-b border-[#D8E6F2]">
                        <tr>
                          <th className="px-6 py-3">Date</th>
                          <th className="px-4 py-3">Case</th>
                          <th className="px-4 py-3 text-right">Probability</th>
                          <th className="px-4 py-3">Risk Category</th>
                          <th className="px-6 py-3 text-right">Report</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recentPredictions.map((pred) => {
                          const dateStr = pred.createdAt
                            ? new Date(pred.createdAt).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })
                            : '—';
                          const riskTextClass =
                            pred.riskCategory === 'High'
                              ? 'text-rose-700'
                              : pred.riskCategory === 'Moderate'
                                ? 'text-amber-700'
                                : 'text-[#0F766E]';
                          return (
                            <tr key={pred.id} className="hover:bg-[#F9FBFD]">
                              <td className="px-6 py-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                                {dateStr}
                              </td>
                              <td className="px-4 py-3 font-medium text-[#0F2942] whitespace-nowrap">
                                {pred.patientLabel ||
                                  `Age ${pred.inputs.age} · ${pred.inputs.sex === 'M' ? 'Male' : 'Female'}`}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F2942]">
                                {(pred.probability * 100).toFixed(1)}%
                              </td>
                              <td className={`px-4 py-3 font-semibold whitespace-nowrap ${riskTextClass}`}>
                                {pred.riskCategory} Risk
                              </td>
                              <td className="px-6 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedResult(pred);
                                    setActiveTab('result');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F2942] border border-[#D8E6F2] rounded-md hover:bg-[#ECF3F9] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  View
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <DisclaimerBanner compact />
            </div>
          )}

          {activeTab === 'predict' && (
            <PredictionFormView
              modelsMetadata={modelsMetadata}
              onResult={handlePredictionComplete}
            />
          )}

          {activeTab === 'bulk' && (
            <BulkPredictionView user={user} modelsMetadata={modelsMetadata} />
          )}

          {activeTab === 'result' && selectedResult && (
            <PredictionResultView
              result={selectedResult}
              onNewPrediction={() => handleNavigate('predict')}
              onBackToHistory={() => handleNavigate('history')}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              predictions={predictions}
              loading={historyLoading}
              onSelectPrediction={(pred) => {
                setSelectedResult(pred);
                setActiveTab('result');
              }}
              onDeletePrediction={onDeletePrediction}
              onNewPrediction={() => handleNavigate('predict')}
            />
          )}

          {activeTab === 'models' && <ModelPerformanceView modelsMetadata={modelsMetadata} />}

          {activeTab === 'profile' && (
            <ProfileView
              user={user}
              profile={profile}
              totalPredictions={predictions.length}
              onProfileUpdated={onProfileUpdated}
              onLogout={onLogout}
            />
          )}
        </main>
      </div>
    </div>
  );
}
