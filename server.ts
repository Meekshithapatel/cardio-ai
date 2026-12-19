import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { getModelsMetadata, runHeartDiseasePrediction } from './src/ml/inference.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '2mb' }));

// Disable x-powered-by fingerprint
app.disable('x-powered-by');

// Strict Zod schema matching UCI clinical inputs & Firestore rules bounds
const clinicalInputsSchema = z.object({
  age: z.coerce.number().min(18).max(120),
  sex: z.enum(['M', 'F']),
  chestPainType: z.enum(['TA', 'ATA', 'NAP', 'ASY']),
  restingBP: z.coerce.number().min(60).max(260),
  cholesterol: z.coerce.number().min(0).max(700),
  fastingBS: z.union([z.literal(0), z.literal(1)]),
  restingECG: z.enum(['Normal', 'ST', 'LVH']),
  maxHR: z.coerce.number().min(50).max(250),
  exerciseAngina: z.enum(['Y', 'N']),
  oldpeak: z.coerce.number().min(-3).max(10),
  stSlope: z.enum(['Up', 'Flat', 'Down']),
});

const predictRequestSchema = z.object({
  inputs: clinicalInputsSchema,
  modelKey: z.enum(['logistic_regression', 'random_forest', 'svm']).optional(),
  patientLabel: z.string().max(80).optional(),
});

const bulkRequestSchema = z.object({
  modelKey: z.enum(['logistic_regression', 'random_forest', 'svm']).optional(),
  rows: z
    .array(
      z.object({
        rowNumber: z.coerce.number().int().min(1).max(10000),
        patientId: z.string().min(1).max(60),
        inputs: z.record(z.string(), z.unknown()),
      }),
    )
    .min(1)
    .max(500),
});

// ---- API Routes ----
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/models', (_req: Request, res: Response) => {
  try {
    const metadata = getModelsMetadata();
    res.json(metadata);
  } catch (error) {
    console.error('Failed to load model metadata:', error);
    res.status(500).json({ error: 'Unable to load trained model metadata.' });
  }
});

app.post('/api/predict', (req: Request, res: Response) => {
  const parsed = predictRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check the clinical input values and try again.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const result = runHeartDiseasePrediction(
      parsed.data.inputs,
      parsed.data.modelKey,
      parsed.data.patientLabel,
    );
    res.json(result);
  } catch (error) {
    console.error('Prediction failed:', error);
    res.status(500).json({ error: 'Prediction service failed. Please try again.' });
  }
});

app.post('/api/predict/bulk', (req: Request, res: Response) => {
  const parsed = bulkRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid bulk request. Please upload between 1 and 500 patient records.',
    });
    return;
  }

  try {
    const metadata = getModelsMetadata();
    const modelKey = parsed.data.modelKey ?? metadata.selectedModel.key;
    const modelName = metadata.metrics[modelKey].name;
    const results = [];
    const rowErrors: { rowNumber: number; patientId: string; messages: string[] }[] = [];
    let low = 0;
    let moderate = 0;
    let high = 0;
    let probSum = 0;
    let baseProbability = metadata.selectedModel.baseExpectedProbability;

    // Process records in batches of 50 using the already-trained model (no retraining)
    const batchSize = 50;
    for (let i = 0; i < parsed.data.rows.length; i += batchSize) {
      const batch = parsed.data.rows.slice(i, i + batchSize);
      for (const row of batch) {
        const cleanId = row.patientId.trim().slice(0, 60) || `P-${row.rowNumber}`;
        const validated = clinicalInputsSchema.safeParse(row.inputs);
        if (!validated.success) {
          const fieldErrs = validated.error.flatten().fieldErrors;
          const messages = Object.entries(fieldErrs).map(
            ([k, v]) => `${k}: ${(v ?? ['Invalid value']).join(', ')}`,
          );
          rowErrors.push({
            rowNumber: row.rowNumber,
            patientId: cleanId,
            messages: messages.length ? messages : ['Invalid patient values'],
          });
          continue;
        }

        const pred = runHeartDiseasePrediction(validated.data, modelKey, cleanId);
        baseProbability = pred.baseProbability;
        probSum += pred.probability;
        if (pred.riskCategory === 'High') high++;
        else if (pred.riskCategory === 'Moderate') moderate++;
        else low++;

        results.push({
          rowNumber: row.rowNumber,
          patientId: cleanId,
          inputs: validated.data,
          probability: pred.probability,
          baseProbability: pred.baseProbability,
          prediction: pred.prediction,
          predictionLabel: pred.predictionLabel,
          riskCategory: pred.riskCategory,
          modelKey: pred.modelKey,
          modelName: pred.modelName,
          shapValues: pred.shapValues,
          summaryText: pred.summaryText,
        });
      }
    }

    if (results.length === 0) {
      res.status(400).json({
        error: 'No valid patient rows could be processed. Please fix the flagged errors and re-upload.',
        rowErrors,
      });
      return;
    }

    res.json({
      modelKey,
      modelName,
      baseProbability,
      processedCount: results.length,
      skippedCount: rowErrors.length,
      avgProbability: Number((probSum / results.length).toFixed(4)),
      summary: { low, moderate, high },
      results,
      rowErrors,
    });
  } catch (error) {
    console.error('Bulk prediction failed:', error);
    res.status(500).json({ error: 'Bulk prediction service failed. Please try again.' });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CardioLens XAI server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
