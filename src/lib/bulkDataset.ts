import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type {
  BulkPatientInputRow,
  BulkPatientResult,
  BulkRowError,
  ClinicalInputs,
} from '../types.ts';

export const REQUIRED_COLUMNS = [
  'Age',
  'Gender',
  'ChestPainType',
  'RestingBP',
  'Cholesterol',
  'FastingBS',
  'RestingECG',
  'MaxHR',
  'ExerciseAngina',
  'Oldpeak',
  'ST_Slope',
] as const;

export interface ParsedDatasetResult {
  fileName: string;
  totalRows: number;
  missingColumns: string[];
  validRows: BulkPatientInputRow[];
  invalidRows: BulkRowError[];
  previewRows: {
    rowNumber: number;
    patientId: string;
    raw: Record<string, string>;
    hasError: boolean;
  }[];
}

// Neutralize spreadsheet formula injection when exporting CSV/XLSX
function safeCell(val: unknown): string {
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  patientid: 'PatientID',
  pid: 'PatientID',
  id: 'PatientID',
  caseid: 'PatientID',
  age: 'Age',
  gender: 'Gender',
  sex: 'Gender',
  chestpaintype: 'ChestPainType',
  chestpain: 'ChestPainType',
  cp: 'ChestPainType',
  restingbp: 'RestingBP',
  restingbloodpressure: 'RestingBP',
  trestbps: 'RestingBP',
  bp: 'RestingBP',
  cholesterol: 'Cholesterol',
  chol: 'Cholesterol',
  fastingbs: 'FastingBS',
  fastingbloodsugar: 'FastingBS',
  fbs: 'FastingBS',
  restingecg: 'RestingECG',
  restecg: 'RestingECG',
  ecg: 'RestingECG',
  maxhr: 'MaxHR',
  maxheartrate: 'MaxHR',
  maximumheartrate: 'MaxHR',
  thalach: 'MaxHR',
  exerciseangina: 'ExerciseAngina',
  exerciseinducedangina: 'ExerciseAngina',
  exang: 'ExerciseAngina',
  oldpeak: 'Oldpeak',
  stdepression: 'Oldpeak',
  stslope: 'ST_Slope',
  slope: 'ST_Slope',
};

function parseSex(raw: unknown): { value: ClinicalInputs['sex'] | null; err?: string } {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return { value: null, err: 'Gender is missing' };
  if (s === 'm' || s === 'male' || s === '1') return { value: 'M' };
  if (s === 'f' || s === 'female' || s === '0') return { value: 'F' };
  return { value: null, err: `Invalid Gender "${raw}" (use M/F or Male/Female)` };
}

function parseChestPain(raw: unknown): { value: ClinicalInputs['chestPainType'] | null; err?: string } {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return { value: null, err: 'ChestPainType is missing' };
  if (s === 'ta' || s === 'typical angina' || s === '1') return { value: 'TA' };
  if (s === 'ata' || s === 'atypical angina' || s === '2') return { value: 'ATA' };
  if (s === 'nap' || s === 'non-anginal pain' || s === 'nonanginal' || s === '3') return { value: 'NAP' };
  if (s === 'asy' || s === 'asymptomatic' || s === '4') return { value: 'ASY' };
  return { value: null, err: `Invalid ChestPainType "${raw}" (use TA, ATA, NAP, or ASY)` };
}

function parseFastingBS(raw: unknown): { value: ClinicalInputs['fastingBS'] | null; err?: string } {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === '') return { value: null, err: 'FastingBS is missing' };
  if (s === '1' || s === 'true' || s === 'yes' || s === 'y' || s === '>120') return { value: 1 };
  if (s === '0' || s === 'false' || s === 'no' || s === 'n' || s === '<=120') return { value: 0 };
  const n = Number(s);
  if (Number.isFinite(n) && n > 120) return { value: 1 };
  if (Number.isFinite(n) && n >= 20 && n <= 120) return { value: 0 };
  return { value: null, err: `Invalid FastingBS "${raw}" (use 0 or 1)` };
}

function parseECG(raw: unknown): { value: ClinicalInputs['restingECG'] | null; err?: string } {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return { value: null, err: 'RestingECG is missing' };
  if (s === 'normal' || s === '0') return { value: 'Normal' };
  if (s === 'st' || s === 'st-t abnormality' || s === 'stt' || s === '1') return { value: 'ST' };
  if (s === 'lvh' || s === 'left ventricular hypertrophy' || s === '2') return { value: 'LVH' };
  return { value: null, err: `Invalid RestingECG "${raw}" (use Normal, ST, or LVH)` };
}

function parseAngina(raw: unknown): { value: ClinicalInputs['exerciseAngina'] | null; err?: string } {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return { value: null, err: 'ExerciseAngina is missing' };
  if (s === 'y' || s === 'yes' || s === 'true' || s === '1') return { value: 'Y' };
  if (s === 'n' || s === 'no' || s === 'false' || s === '0') return { value: 'N' };
  return { value: null, err: `Invalid ExerciseAngina "${raw}" (use Y/N or Yes/No)` };
}

function parseSlope(raw: unknown): { value: ClinicalInputs['stSlope'] | null; err?: string } {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return { value: null, err: 'ST_Slope is missing' };
  if (s === 'up' || s === 'upsloping' || s === '1') return { value: 'Up' };
  if (s === 'flat' || s === '2') return { value: 'Flat' };
  if (s === 'down' || s === 'downsloping' || s === '3') return { value: 'Down' };
  return { value: null, err: `Invalid ST_Slope "${raw}" (use Up, Flat, or Down)` };
}

function parseNumber(
  raw: unknown,
  label: string,
  min: number,
  max: number,
): { value: number | null; err?: string } {
  const s = String(raw ?? '').trim();
  if (!s) return { value: null, err: `${label} is missing` };
  const n = Number(s);
  if (!Number.isFinite(n)) return { value: null, err: `${label} "${raw}" is not a valid number` };
  if (n < min || n > max) return { value: null, err: `${label} ${n} is outside valid range (${min}–${max})` };
  return { value: n };
}

export async function parseAndValidateDataset(file: File): Promise<ParsedDatasetResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file contains no readable worksheet.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawObjects.length === 0) {
    throw new Error('The uploaded dataset appears to be empty.');
  }
  if (rawObjects.length > 500) {
    throw new Error('Please upload up to 500 patient records per batch.');
  }

  // Normalize headers from the first row
  const originalHeaders = Object.keys(rawObjects[0]);
  const headerMap = new Map<string, string>();
  for (const h of originalHeaders) {
    const canonical = HEADER_ALIASES[normalizeHeader(h)];
    if (canonical && !headerMap.has(canonical)) {
      headerMap.set(canonical, h);
    }
  }

  const missingColumns = REQUIRED_COLUMNS.filter((col) => !headerMap.has(col));
  if (missingColumns.length > 0) {
    return {
      fileName: file.name,
      totalRows: rawObjects.length,
      missingColumns,
      validRows: [],
      invalidRows: [],
      previewRows: [],
    };
  }

  const validRows: BulkPatientInputRow[] = [];
  const invalidRows: BulkRowError[] = [];
  const previewRows: ParsedDatasetResult['previewRows'] = [];

  const getVal = (row: Record<string, unknown>, canonical: string) => {
    const key = headerMap.get(canonical);
    return key ? row[key] : '';
  };

  rawObjects.forEach((row, index) => {
    const rowNumber = index + 1;
    const rawId = String(getVal(row, 'PatientID') ?? '').trim();
    const patientId = (rawId || `P-${String(rowNumber).padStart(3, '0')}`).slice(0, 60);

    const errors: string[] = [];
    const age = parseNumber(getVal(row, 'Age'), 'Age', 18, 120);
    const sex = parseSex(getVal(row, 'Gender'));
    const cp = parseChestPain(getVal(row, 'ChestPainType'));
    const bp = parseNumber(getVal(row, 'RestingBP'), 'RestingBP', 60, 260);
    const chol = parseNumber(getVal(row, 'Cholesterol'), 'Cholesterol', 0, 700);
    const fbs = parseFastingBS(getVal(row, 'FastingBS'));
    const ecg = parseECG(getVal(row, 'RestingECG'));
    const maxHR = parseNumber(getVal(row, 'MaxHR'), 'MaxHR', 50, 250);
    const angina = parseAngina(getVal(row, 'ExerciseAngina'));
    const oldpeak = parseNumber(getVal(row, 'Oldpeak'), 'Oldpeak', -3, 10);
    const slope = parseSlope(getVal(row, 'ST_Slope'));

    [age, sex, cp, bp, chol, fbs, ecg, maxHR, angina, oldpeak, slope].forEach((res) => {
      if (res.err) errors.push(res.err);
    });

    const rawPreview: Record<string, string> = {};
    for (const col of REQUIRED_COLUMNS) {
      rawPreview[col] = String(getVal(row, col) ?? '').trim();
    }

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, patientId, messages: errors });
      previewRows.push({ rowNumber, patientId, raw: rawPreview, hasError: true });
    } else {
      validRows.push({
        rowNumber,
        patientId,
        inputs: {
          age: age.value!,
          sex: sex.value!,
          chestPainType: cp.value!,
          restingBP: bp.value!,
          cholesterol: chol.value!,
          fastingBS: fbs.value!,
          restingECG: ecg.value!,
          maxHR: maxHR.value!,
          exerciseAngina: angina.value!,
          oldpeak: oldpeak.value!,
          stSlope: slope.value!,
        },
      });
      previewRows.push({ rowNumber, patientId, raw: rawPreview, hasError: false });
    }
  });

  return {
    fileName: file.name,
    totalRows: rawObjects.length,
    missingColumns: [],
    validRows,
    invalidRows,
    previewRows,
  };
}

export function downloadSampleDatasetCsv(): void {
  const sampleRows = [
    ['PatientID', 'Age', 'Gender', 'ChestPainType', 'RestingBP', 'Cholesterol', 'FastingBS', 'RestingECG', 'MaxHR', 'ExerciseAngina', 'Oldpeak', 'ST_Slope'],
    ['PT-101', 38, 'F', 'ATA', 118, 185, 0, 'Normal', 174, 'N', 0.0, 'Up'],
    ['PT-102', 63, 'M', 'ASY', 152, 274, 1, 'LVH', 112, 'Y', 2.6, 'Flat'],
    ['PT-103', 49, 'M', 'NAP', 132, 224, 0, 'Normal', 152, 'N', 0.8, 'Up'],
    ['PT-104', 58, 'F', 'ASY', 146, 260, 0, 'ST', 128, 'Y', 1.9, 'Flat'],
    ['PT-105', 42, 'F', 'NAP', 120, 198, 0, 'Normal', 168, 'N', 0.2, 'Up'],
    ['PT-106', 67, 'M', 'ASY', 160, 286, 0, 'LVH', 108, 'Y', 1.5, 'Flat'],
    ['PT-107', 54, 'M', 'TA', 140, 239, 0, 'Normal', 144, 'N', 1.2, 'Up'],
    ['PT-108', 61, 'M', 'ASY', 145, 290, 1, 'ST', 118, 'Y', 3.1, 'Down'],
    ['PT-109', 45, 'F', 'ATA', 115, 204, 0, 'Normal', 172, 'N', 0.0, 'Up'],
    ['PT-110', 55, 'M', 'NAP', 135, 248, 1, 'ST', 138, 'N', 1.4, 'Flat'],
    ['PT-111', 36, 'M', 'ATA', 122, 178, 0, 'Normal', 182, 'N', 0.0, 'Up'],
    ['PT-112', 69, 'F', 'ASY', 158, 268, 1, 'LVH', 120, 'Y', 2.2, 'Flat'],
  ];
  const csv = sampleRows.map((row) => row.join(',')).join('\n') + '\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cardiolens_sample_patients.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatExportRows(results: BulkPatientResult[]) {
  return results.map((r) => {
    const topIncrease = r.shapValues
      .filter((s) => s.direction === 'increase')
      .slice(0, 2)
      .map((s) => `${s.label} (+${(s.shapValue * 100).toFixed(1)}pp)`)
      .join('; ');
    const topDecrease = r.shapValues
      .filter((s) => s.direction === 'decrease')
      .slice(0, 2)
      .map((s) => `${s.label} (${(s.shapValue * 100).toFixed(1)}pp)`)
      .join('; ');
    return {
      PatientID: safeCell(r.patientId),
      Age: r.inputs.age,
      Gender: r.inputs.sex === 'M' ? 'Male' : 'Female',
      ChestPainType: r.inputs.chestPainType,
      RestingBP: r.inputs.restingBP,
      Cholesterol: r.inputs.cholesterol,
      FastingBS: r.inputs.fastingBS,
      RestingECG: r.inputs.restingECG,
      MaxHR: r.inputs.maxHR,
      ExerciseAngina: r.inputs.exerciseAngina,
      Oldpeak: r.inputs.oldpeak,
      ST_Slope: r.inputs.stSlope,
      RiskProbabilityPct: Number((r.probability * 100).toFixed(1)),
      RiskCategory: r.riskCategory,
      ModelUsed: safeCell(r.modelName),
      TopRiskFactors: safeCell(topIncrease || 'None'),
      TopProtectiveFactors: safeCell(topDecrease || 'None'),
    };
  });
}

export function downloadResultsCsv(results: BulkPatientResult[], baseFileName = 'bulk_predictions'): void {
  const rows = formatExportRows(results);
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseFileName.replace(/\.(csv|xlsx)$/i, '')}_results.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadResultsExcel(
  results: BulkPatientResult[],
  summary: { low: number; moderate: number; high: number },
  modelName: string,
  baseFileName = 'bulk_predictions',
): void {
  const wb = XLSX.utils.book_new();
  const detailSheet = XLSX.utils.json_to_sheet(formatExportRows(results));
  XLSX.utils.book_append_sheet(wb, detailSheet, 'Prediction Results');

  const summarySheet = XLSX.utils.json_to_sheet([
    { Metric: 'Total Patients Processed', Value: results.length },
    { Metric: 'Low Risk Patients', Value: summary.low },
    { Metric: 'Moderate Risk Patients', Value: summary.moderate },
    { Metric: 'High Risk Patients', Value: summary.high },
    { Metric: 'Model Used', Value: safeCell(modelName) },
    { Metric: 'Generated At', Value: new Date().toISOString() },
  ]);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  XLSX.writeFile(wb, `${baseFileName.replace(/\.(csv|xlsx)$/i, '')}_results.xlsx`);
}

export function downloadPatientPdf(patient: BulkPatientResult, uploadFileName?: string): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  // Header Banner
  pdf.setFillColor(15, 41, 66);
  pdf.rect(0, 0, pageWidth, 86, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('CardioLens XAI — Patient Risk Report', margin, 40);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(203, 213, 225);
  pdf.text(
    `AI-Based Heart Disease Risk Prediction & Explainable Decision Support · ${new Date().toLocaleDateString()}`,
    margin,
    60,
  );

  // Patient Risk Headline
  let y = 118;
  pdf.setTextColor(15, 41, 66);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(`Patient ID: ${patient.patientId}`, margin, y);

  const badgeColor: [number, number, number] =
    patient.riskCategory === 'High'
      ? [220, 38, 38]
      : patient.riskCategory === 'Moderate'
        ? [217, 119, 6]
        : [13, 148, 136];

  pdf.setFillColor(badgeColor[0], badgeColor[1], badgeColor[2]);
  pdf.roundedRect(pageWidth - margin - 130, y - 16, 130, 24, 4, 4, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(10);
  pdf.text(
    `${patient.riskCategory.toUpperCase()} RISK (${(patient.probability * 100).toFixed(1)}%)`,
    pageWidth - margin - 65,
    y - 1,
    { align: 'center' },
  );

  y += 22;
  pdf.setTextColor(71, 85, 105);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(
    `Model: ${patient.modelName}   ·   Cohort Baseline: ${(patient.baseProbability * 100).toFixed(1)}%${
      uploadFileName ? `   ·   Dataset: ${uploadFileName}` : ''
    }`,
    margin,
    y,
  );

  // Plain-language explanation box
  y += 18;
  pdf.setFillColor(241, 246, 251);
  pdf.setDrawColor(216, 230, 242);
  const summaryLines = pdf.splitTextToSize(patient.summaryText, contentWidth - 24);
  const boxHeight = summaryLines.length * 14 + 20;
  pdf.roundedRect(margin, y, contentWidth, boxHeight, 6, 6, 'FD');
  pdf.setTextColor(30, 58, 86);
  pdf.setFontSize(10);
  pdf.text(summaryLines, margin + 12, y + 18);
  y += boxHeight + 24;

  // Clinical Inputs Grid
  pdf.setTextColor(15, 41, 66);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('Submitted Clinical Parameters', margin, y);
  y += 14;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 14;

  const colW = contentWidth / 3;
  pdf.setFontSize(9.5);
  patient.shapValues.forEach((s, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = margin + col * colW;
    const ry = y + row * 28;
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100, 116, 139);
    pdf.text(s.label, x, ry);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 41, 66);
    pdf.text(s.value, x, ry + 12);
  });
  y += Math.ceil(patient.shapValues.length / 3) * 28 + 18;

  // SHAP Feature Contributions Visual Table
  pdf.setTextColor(15, 41, 66);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('SHAP Feature Impact Breakdown (percentage points)', margin, y);
  y += 12;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 16;

  const maxAbs = Math.max(
    0.05,
    ...patient.shapValues.map((s) => Math.abs(s.shapValue)),
  );
  const centerX = margin + 215;
  const barMaxW = 135;

  patient.shapValues.slice(0, 11).forEach((s) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(15, 41, 66);
    pdf.text(s.label, margin, y + 3);

    // Axis line
    pdf.setDrawColor(203, 213, 225);
    pdf.line(centerX, y - 5, centerX, y + 9);

    const w = Math.max(2, (Math.abs(s.shapValue) / maxAbs) * barMaxW);
    if (s.shapValue >= 0.004) {
      pdf.setFillColor(220, 38, 38);
      pdf.rect(centerX, y - 3, w, 9, 'F');
    } else if (s.shapValue <= -0.004) {
      pdf.setFillColor(13, 148, 136);
      pdf.rect(centerX - w, y - 3, w, 9, 'F');
    } else {
      pdf.setFillColor(148, 163, 184);
      pdf.rect(centerX - 1, y - 3, 2, 9, 'F');
    }

    const pts = `${s.shapValue >= 0 ? '+' : ''}${(s.shapValue * 100).toFixed(1)} pp`;
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(
      s.shapValue >= 0.004 ? 185 : s.shapValue <= -0.004 ? 15 : 71,
      s.shapValue >= 0.004 ? 28 : s.shapValue <= -0.004 ? 118 : 85,
      s.shapValue >= 0.004 ? 28 : s.shapValue <= -0.004 ? 110 : 105,
    );
    pdf.text(pts, pageWidth - margin, y + 3, { align: 'right' });
    y += 20;
  });

  // Medical Disclaimer Footer
  const footerY = pdf.internal.pageSize.getHeight() - 56;
  pdf.setDrawColor(216, 230, 242);
  pdf.line(margin, footerY - 10, pageWidth - margin, footerY - 10);
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(8.5);
  pdf.setTextColor(100, 116, 139);
  const disc = pdf.splitTextToSize(
    'Academic Medical Disclaimer: This report is generated by an educational decision-support prototype trained on historical UCI Heart Disease records. It is not a medical diagnosis, advice, or treatment plan. Consult a qualified clinician for medical evaluation.',
    contentWidth,
  );
  pdf.text(disc, margin, footerY + 4);

  const safeName = patient.patientId.replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(`cardiolens_report_${safeName}.pdf`);
}
