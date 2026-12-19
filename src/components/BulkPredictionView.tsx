import { useState, useRef, useEffect, useCallback, type ChangeEvent } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Eye,
  FileText,
  Trash2,
  Search,
  X,
  ArrowUpRight,
  ArrowDownRight,
  History,
  Play,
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
} from 'recharts';
import type { User } from 'firebase/auth';
import { DisclaimerBanner } from './DisclaimerBanner.tsx';
import {
  downloadPatientPdf,
  downloadResultsCsv,
  downloadResultsExcel,
  downloadSampleDatasetCsv,
  parseAndValidateDataset,
  type ParsedDatasetResult,
} from '../lib/bulkDataset.ts';
import {
  deleteBulkUpload,
  listBulkUploadPatients,
  listUserBulkUploads,
  saveBulkUpload,
} from '../lib/firebase.ts';
import type {
  BulkPatientResult,
  BulkPredictionResponse,
  BulkRowError,
  BulkUploadRecord,
  ModelKey,
  ModelsMetadata,
  RiskCategory,
} from '../types.ts';

interface BulkPredictionViewProps {
  user: User;
  modelsMetadata: ModelsMetadata | null;
}

export function BulkPredictionView({ user, modelsMetadata }: BulkPredictionViewProps) {
  const [subTab, setSubTab] = useState<'upload' | 'history'>('upload');
  const [modelKey, setModelKey] = useState<ModelKey>(
    modelsMetadata?.selectedModel.key ?? 'random_forest',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Upload & validation state
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ParsedDatasetResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Processing & results state
  const [predicting, setPredicting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [activeFileName, setActiveFileName] = useState('');
  const [bulkResult, setBulkResult] = useState<BulkPredictionResponse | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Results table filter/search
  const [riskFilter, setRiskFilter] = useState<'All' | RiskCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected patient for SHAP explanation modal/panel
  const [selectedPatient, setSelectedPatient] = useState<BulkPatientResult | null>(null);

  // History state
  const [uploads, setUploads] = useState<BulkUploadRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loadingUploadId, setLoadingUploadId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const rows = await listUserBulkUploads(user.uid);
      setUploads(rows);
    } catch (err) {
      console.error('Failed to load bulk upload history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [user.uid]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setBulkResult(null);
    setSaveNotice(null);
    setSelectedPatient(null);
    setRiskFilter('All');
    setSearchQuery('');

    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.csv') && !ext.endsWith('.xlsx')) {
      setUploadError('Unsupported file format. Please upload a .csv or .xlsx file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File is too large. Please keep uploaded datasets under 5 MB.');
      return;
    }

    setParsing(true);
    try {
      const result = await parseAndValidateDataset(file);
      setParsed(result);
      setActiveFileName(file.name);
    } catch (err) {
      setParsed(null);
      setUploadError(
        err instanceof Error ? err.message : 'Could not read the uploaded dataset.',
      );
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePredictAll = async () => {
    if (!parsed || parsed.validRows.length === 0) return;
    setUploadError(null);
    setSaveNotice(null);
    setPredicting(true);
    setProgressText(`Processing ${parsed.validRows.length} patient records...`);

    try {
      const response = await fetch('/api/predict/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelKey,
          rows: parsed.validRows,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Bulk prediction failed.');
      }
      const typed = data as BulkPredictionResponse;
      // Merge client-side + server-side row errors cleanly
      const combinedErrors: BulkRowError[] = [
        ...parsed.invalidRows,
        ...(typed.rowErrors ?? []),
      ];
      const finalResponse: BulkPredictionResponse = {
        ...typed,
        skippedCount: combinedErrors.length,
        rowErrors: combinedErrors,
      };
      setBulkResult(finalResponse);

      // Persist to Firestore if user email is verified
      if (user.emailVerified) {
        setProgressText('Saving bulk upload and patient predictions...');
        try {
          const savedRecord = await saveBulkUpload(user, parsed.fileName, finalResponse);
          setUploads((prev) => [savedRecord, ...prev]);
          setSaveNotice(
            `Saved ${finalResponse.processedCount} patient predictions under "${savedRecord.fileName}".`,
          );
        } catch (saveErr) {
          console.error('Failed to save bulk upload:', saveErr);
          setSaveNotice(
            'Predictions completed, but saving to history failed. You can still export CSV, Excel, and PDF reports.',
          );
        }
      } else {
        setSaveNotice(
          'Predictions completed. Verify your email from User Profile to persist bulk uploads to history.',
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process bulk predictions.');
    } finally {
      setPredicting(false);
      setProgressText('');
    }
  };

  const handleOpenHistoryUpload = async (record: BulkUploadRecord) => {
    setLoadingUploadId(record.id);
    setUploadError(null);
    setSaveNotice(null);
    try {
      const patients = await listBulkUploadPatients(record.id, user.uid);
      setBulkResult({
        modelKey: record.modelKey,
        modelName: record.modelName,
        baseProbability: patients[0]?.baseProbability ?? 0.56,
        processedCount: patients.length,
        skippedCount: 0,
        avgProbability: record.avgProbability,
        summary: {
          low: record.lowCount,
          moderate: record.moderateCount,
          high: record.highCount,
        },
        results: patients,
        rowErrors: [],
      });
      setActiveFileName(record.fileName);
      setParsed(null);
      setSelectedPatient(null);
      setRiskFilter('All');
      setSearchQuery('');
      setSubTab('upload');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load saved bulk results.');
    } finally {
      setLoadingUploadId(null);
    }
  };

  const handleDeleteUpload = async (uploadId: string) => {
    try {
      await deleteBulkUpload(uploadId, user.uid);
      setUploads((prev) => prev.filter((u) => u.id !== uploadId));
      setConfirmDeleteId(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to delete bulk upload record.');
    }
  };

  const filteredResults = (bulkResult?.results ?? []).filter((p) => {
    if (riskFilter !== 'All' && p.riskCategory !== riskFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${p.patientId} ${p.inputs.age} ${p.inputs.sex === 'M' ? 'male' : 'female'} ${p.riskCategory}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const distributionData = bulkResult
    ? [
        { name: 'Low Risk', count: bulkResult.summary.low, fill: '#0D9488' },
        { name: 'Moderate Risk', count: bulkResult.summary.moderate, fill: '#D97706' },
        { name: 'High Risk', count: bulkResult.summary.high, fill: '#DC2626' },
      ]
    : [];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Bulk Prediction / Upload Dataset</h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload a CSV or Excel dataset to predict heart disease risk for multiple patients using
            the already-trained ML model.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#ECF3F9] rounded-lg w-fit shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('upload')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'upload'
                ? 'bg-white text-[#0F2942] shadow-sm'
                : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            Upload Dataset
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'history'
                ? 'bg-white text-[#0F2942] shadow-sm'
                : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Bulk History ({uploads.length})
          </button>
        </div>
      </div>

      <DisclaimerBanner compact />

      {uploadError && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {saveNotice && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-[#F0FDFA] border border-teal-200 text-[#0F766E] text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* ---------------- UPLOAD & RESULTS TAB ---------------- */}
      {subTab === 'upload' && (
        <div className="space-y-6">
          {/* Upload Box */}
          <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#0F2942]">1. Upload Patient Dataset</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Accepts .csv or .xlsx files up to 500 patient records per batch (no model
                  retraining).
                </p>
              </div>
              <button
                type="button"
                onClick={downloadSampleDatasetCsv}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F2942] bg-white border border-[#D8E6F2] rounded-lg hover:bg-[#ECF3F9] transition-colors shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample Dataset
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={handleFileChange}
                  className="hidden"
                  id="bulk-file-input"
                />
                <label
                  htmlFor="bulk-file-input"
                  className="flex flex-col sm:flex-row items-center justify-center gap-3 px-6 py-7 border-2 border-dashed border-[#B8D0E6] bg-[#F8FBFE] rounded-xl hover:border-[#0D9488] hover:bg-[#F0FDFA]/50 transition-colors cursor-pointer text-center sm:text-left"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#ECF3F9] text-[#0F2942] flex items-center justify-center shrink-0">
                    {parsing ? (
                      <Loader2 className="w-5 h-5 animate-spin text-[#0D9488]" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F2942]">
                      {parsing
                        ? 'Validating dataset...'
                        : activeFileName && parsed
                          ? activeFileName
                          : 'Click to upload CSV or Excel (.xlsx)'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Required: Age, Gender, ChestPainType, RestingBP, Cholesterol, FastingBS,
                      RestingECG, MaxHR, ExerciseAngina, Oldpeak, ST_Slope
                    </p>
                  </div>
                </label>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="bulk-model"
                  className="block text-xs font-semibold text-[#0F2942]"
                >
                  Pre-Trained ML Model
                </label>
                <select
                  id="bulk-model"
                  value={modelKey}
                  onChange={(e) => setModelKey(e.target.value as ModelKey)}
                  className="w-full px-3 py-2.5 text-sm border border-[#D8E6F2] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                >
                  <option value="random_forest">Random Forest (Recommended)</option>
                  <option value="logistic_regression">Logistic Regression</option>
                  <option value="svm">Support Vector Machine (SVM)</option>
                </select>
                <p className="text-[11px] text-slate-500">
                  Optional column: <span className="font-mono">PatientID</span> (preserved in
                  results).
                </p>
              </div>
            </div>
          </div>

          {/* Validation Summary & Dataset Preview */}
          {parsed && (
            <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-5 h-5 text-[#0D9488] shrink-0" />
                  <div>
                    <h2 className="text-base font-bold text-[#0F2942]">{parsed.fileName}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {parsed.totalRows} total records · {parsed.validRows.length} valid ·{' '}
                      {parsed.invalidRows.length} invalid
                    </p>
                  </div>
                </div>

                {parsed.missingColumns.length === 0 && parsed.validRows.length > 0 && (
                  <button
                    type="button"
                    disabled={predicting}
                    onClick={handlePredictAll}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {predicting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {progressText || 'Predicting...'}
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        Predict All Patients ({parsed.validRows.length})
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Missing Columns Error */}
              {parsed.missingColumns.length > 0 && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm space-y-1">
                  <p className="font-semibold">Missing required columns:</p>
                  <p className="text-xs font-mono">{parsed.missingColumns.join(', ')}</p>
                  <p className="text-xs mt-1">
                    Please add the missing columns (or download our sample template above) and
                    upload again.
                  </p>
                </div>
              )}

              {/* Row-Level Validation Errors */}
              {parsed.invalidRows.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                  <p className="text-xs font-semibold">
                    {parsed.invalidRows.length} row(s) have missing or invalid values and will be
                    skipped unless corrected:
                  </p>
                  <div className="max-h-36 overflow-y-auto divide-y divide-amber-200/60 text-xs">
                    {parsed.invalidRows.slice(0, 25).map((err) => (
                      <div key={`${err.rowNumber}-${err.patientId}`} className="py-1.5">
                        <span className="font-mono font-semibold">
                          Row {err.rowNumber} ({err.patientId}):
                        </span>{' '}
                        {err.messages.join(' · ')}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Uploaded Preview Table */}
              {parsed.previewRows.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-600">
                    Dataset Preview (showing first {Math.min(10, parsed.previewRows.length)} of{' '}
                    {parsed.previewRows.length} records)
                  </h3>
                  <div className="overflow-x-auto border border-[#D8E6F2] rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#F6F9FC] font-semibold text-slate-600 border-b border-[#D8E6F2]">
                        <tr>
                          <th className="px-3 py-2.5">Patient ID</th>
                          <th className="px-3 py-2.5">Age</th>
                          <th className="px-3 py-2.5">Gender</th>
                          <th className="px-3 py-2.5">Chest Pain</th>
                          <th className="px-3 py-2.5">BP</th>
                          <th className="px-3 py-2.5">Chol</th>
                          <th className="px-3 py-2.5">FBS</th>
                          <th className="px-3 py-2.5">ECG</th>
                          <th className="px-3 py-2.5">Max HR</th>
                          <th className="px-3 py-2.5">Angina</th>
                          <th className="px-3 py-2.5">Oldpeak</th>
                          <th className="px-3 py-2.5">ST Slope</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsed.previewRows.slice(0, 10).map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={row.hasError ? 'bg-rose-50/70' : 'hover:bg-[#F9FBFD]'}
                          >
                            <td className="px-3 py-2 font-mono font-medium text-[#0F2942] whitespace-nowrap">
                              {row.patientId}
                              {row.hasError && (
                                <span className="ml-1.5 text-rose-700 font-semibold">· Error</span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums">{row.raw.Age || '—'}</td>
                            <td className="px-3 py-2">{row.raw.Gender || '—'}</td>
                            <td className="px-3 py-2">{row.raw.ChestPainType || '—'}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{row.raw.RestingBP || '—'}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{row.raw.Cholesterol || '—'}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{row.raw.FastingBS || '—'}</td>
                            <td className="px-3 py-2">{row.raw.RestingECG || '—'}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{row.raw.MaxHR || '—'}</td>
                            <td className="px-3 py-2">{row.raw.ExerciseAngina || '—'}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{row.raw.Oldpeak || '—'}</td>
                            <td className="px-3 py-2">{row.raw.ST_Slope || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bulk Results Dashboard */}
          {bulkResult && (
            <div className="space-y-6">
              {/* Summary KPIs + Distribution Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 grid grid-cols-2 gap-4">
                  <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500">Total Processed</p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[#0F2942] mt-1">
                      {bulkResult.processedCount}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 truncate">{bulkResult.modelName}</p>
                  </div>
                  <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500">Low Risk</p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[#0D9488] mt-1">
                      {bulkResult.summary.low}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {((bulkResult.summary.low / bulkResult.processedCount) * 100).toFixed(0)}% of
                      batch
                    </p>
                  </div>
                  <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500">Moderate Risk</p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-amber-600 mt-1">
                      {bulkResult.summary.moderate}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {((bulkResult.summary.moderate / bulkResult.processedCount) * 100).toFixed(0)}
                      % of batch
                    </p>
                  </div>
                  <div className="bg-white border border-[#D8E6F2] rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500">High Risk</p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-rose-600 mt-1">
                      {bulkResult.summary.high}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {((bulkResult.summary.high / bulkResult.processedCount) * 100).toFixed(0)}% of
                      batch
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#D8E6F2] rounded-2xl p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F2942]">Risk Distribution</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Mean probability:{' '}
                      <span className="font-mono tabular-nums font-semibold text-[#0F2942]">
                        {(bulkResult.avgProbability * 100).toFixed(1)}%
                      </span>
                    </p>
                  </div>
                  <div className="h-44 w-full mt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={distributionData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                          {distributionData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Export Bar & Results Table */}
              <div className="bg-white border border-[#D8E6F2] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#ECF3F9] rounded-lg">
                      {(['All', 'Low', 'Moderate', 'High'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setRiskFilter(tab)}
                          className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                            riskFilter === tab
                              ? 'bg-white text-[#0F2942] shadow-sm'
                              : 'text-slate-600 hover:text-[#0F2942]'
                          }`}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search Patient ID..."
                        className="pl-8 pr-3 py-1.5 text-xs border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadResultsCsv(bulkResult.results, activeFileName)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2942] bg-white border border-[#D8E6F2] rounded-lg hover:bg-[#ECF3F9] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadResultsExcel(
                          bulkResult.results,
                          bulkResult.summary,
                          bulkResult.modelName,
                          activeFileName,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#163A5F] cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Download Excel
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F6F9FC] text-xs font-semibold text-slate-600 border-b border-[#D8E6F2]">
                      <tr>
                        <th className="px-6 py-3">Patient ID</th>
                        <th className="px-4 py-3 text-right">Age</th>
                        <th className="px-4 py-3">Gender</th>
                        <th className="px-4 py-3 text-right">Risk Probability</th>
                        <th className="px-4 py-3">Risk Category</th>
                        <th className="px-6 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredResults.map((p) => {
                        const riskColor =
                          p.riskCategory === 'High'
                            ? 'text-rose-700'
                            : p.riskCategory === 'Moderate'
                              ? 'text-amber-700'
                              : 'text-[#0F766E]';
                        return (
                          <tr key={`${p.rowNumber}-${p.patientId}`} className="hover:bg-[#F9FBFD]">
                            <td className="px-6 py-3 font-mono font-semibold text-[#0F2942] whitespace-nowrap">
                              {p.patientId}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {p.inputs.age}
                            </td>
                            <td className="px-4 py-3">{p.inputs.sex === 'M' ? 'Male' : 'Female'}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F2942]">
                              {(p.probability * 100).toFixed(1)}%
                            </td>
                            <td className={`px-4 py-3 font-semibold whitespace-nowrap ${riskColor}`}>
                              {p.riskCategory} Risk
                            </td>
                            <td className="px-6 py-3 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedPatient(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F2942] border border-[#D8E6F2] rounded-md hover:bg-[#ECF3F9] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                SHAP
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadPatientPdf(p, activeFileName)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] border border-teal-200 bg-[#F0FDFA] rounded-md hover:bg-teal-100/70 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                PDF
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- BULK UPLOAD HISTORY TAB ---------------- */}
      {subTab === 'history' && (
        <div className="bg-white border border-[#D8E6F2] rounded-2xl overflow-hidden">
          {historyLoading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : uploads.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-semibold text-[#0F2942]">No bulk uploads saved yet</h3>
              <p className="text-sm text-slate-500 max-w-sm mx-auto">
                Upload a CSV or Excel dataset to process multiple patients and save the batch
                results here.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('upload')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] cursor-pointer"
              >
                Upload First Dataset
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F6F9FC] text-xs font-semibold text-slate-600 border-b border-[#D8E6F2]">
                  <tr>
                    <th className="px-6 py-3">Upload Date</th>
                    <th className="px-4 py-3">File Name</th>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3 text-right">Patients</th>
                    <th className="px-4 py-3">Low / Mod / High</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {uploads.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F9FBFD]">
                      <td className="px-6 py-3.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {u.createdAt.toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#0F2942] whitespace-nowrap">
                        {u.fileName}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                        {u.modelName}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold">
                        {u.totalPatients}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="text-[#0F766E]">{u.lowCount}</span>
                        {' / '}
                        <span className="text-amber-700">{u.moderateCount}</span>
                        {' / '}
                        <span className="text-rose-700">{u.highCount}</span>
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        {confirmDeleteId === u.id ? (
                          <span className="inline-flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => handleDeleteUpload(u.id)}
                              className="px-2.5 py-1 font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 cursor-pointer"
                            >
                              Confirm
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
                              disabled={loadingUploadId === u.id}
                              onClick={() => handleOpenHistoryUpload(u)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F2942] border border-[#D8E6F2] rounded-md hover:bg-[#ECF3F9] cursor-pointer"
                            >
                              {loadingUploadId === u.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                              View
                            </button>
                            <button
                              type="button"
                              aria-label="Delete bulk upload"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------------- INDIVIDUAL PATIENT SHAP MODAL ---------------- */}
      {selectedPatient && (
        <div
          className="fixed inset-0 z-50 bg-[#091B2D]/50 flex items-center justify-center p-4"
          onClick={() => setSelectedPatient(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#D8E6F2] max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-medium text-[#0D9488]">
                  Individual SHAP Explanation · {selectedPatient.modelName}
                </p>
                <h2 className="text-xl font-bold text-[#0F2942] mt-1">
                  Patient {selectedPatient.patientId} —{' '}
                  {(selectedPatient.probability * 100).toFixed(1)}% ({selectedPatient.riskCategory}{' '}
                  Risk)
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadPatientPdf(selectedPatient, activeFileName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#163A5F] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  aria-label="Close SHAP modal"
                  onClick={() => setSelectedPatient(null)}
                  className="p-1.5 text-slate-400 hover:text-[#0F2942] rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{selectedPatient.summaryText}</p>

            {/* SHAP Bar Chart */}
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...selectedPatient.shapValues]
                    .sort((a, b) => Math.abs(b.shapValue) - Math.abs(a.shapValue))
                    .map((s) => ({
                      name: s.label,
                      impact: Number((s.shapValue * 100).toFixed(2)),
                    }))}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}`}
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={145}
                    tick={{ fontSize: 11, fill: '#0F2942' }}
                  />
                  <ReferenceLine x={0} stroke="#64748B" />
                  <Tooltip
                    formatter={(val) => {
                      const n = Number(val);
                      return [`${n > 0 ? '+' : ''}${n.toFixed(2)} pp`, 'SHAP Impact'];
                    }}
                  />
                  <Bar dataKey="impact" radius={[3, 3, 3, 3]}>
                    {[...selectedPatient.shapValues]
                      .sort((a, b) => Math.abs(b.shapValue) - Math.abs(a.shapValue))
                      .map((s, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            s.shapValue >= 0.004
                              ? '#DC2626'
                              : s.shapValue <= -0.004
                                ? '#0D9488'
                                : '#94A3B8'
                          }
                        />
                      ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Increasing vs Decreasing Lists */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <h3 className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5 mb-2">
                  <ArrowUpRight className="w-4 h-4 text-rose-600" />
                  Factors Increasing Risk
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {selectedPatient.shapValues
                    .filter((s) => s.direction === 'increase')
                    .slice(0, 4)
                    .map((s) => (
                      <li key={s.feature} className="flex items-center justify-between gap-2">
                        <span>
                          {s.label} ({s.value})
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-rose-700">
                          +{(s.shapValue * 100).toFixed(1)} pp
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-bold text-[#0F2942] flex items-center gap-1.5 mb-2">
                  <ArrowDownRight className="w-4 h-4 text-[#0D9488]" />
                  Factors Decreasing Risk
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {selectedPatient.shapValues
                    .filter((s) => s.direction === 'decrease')
                    .slice(0, 4)
                    .map((s) => (
                      <li key={s.feature} className="flex items-center justify-between gap-2">
                        <span>
                          {s.label} ({s.value})
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
                          {(s.shapValue * 100).toFixed(1)} pp
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>

            <DisclaimerBanner compact />
          </div>
        </div>
      )}
    </div>
  );
}
