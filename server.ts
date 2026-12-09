import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const recommendationSchema = {
  type: Type.OBJECT,
  properties: {
    datasetOverview: {
      type: Type.OBJECT,
      properties: {
        domainGuess: {
          type: Type.STRING,
          description: 'Best estimate of the industry domain and subject matter of this dataset.',
        },
        granularity: {
          type: Type.STRING,
          description: 'What each individual row represents (e.g., one customer account, one order line, one hourly reading).',
        },
        summary: {
          type: Type.STRING,
          description: 'Concise 2-4 sentence executive overview of the dataset structure, signal richness, and readiness.',
        },
        keyObservations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3 to 5 concrete, data-backed observations referencing actual column names and profile statistics.',
        },
      },
      required: ['domainGuess', 'granularity', 'summary', 'keyObservations'],
    },
    dataQualityIssues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          columnName: {
            type: Type.STRING,
            description: 'Affected column name or "Dataset-wide" for global issues like duplicates.',
          },
          severity: {
            type: Type.STRING,
            description: 'One of: high, medium, low',
          },
          issue: {
            type: Type.STRING,
            description: 'Specific data quality problem observed (missingness, outliers, constant values, leakage risk, formatting, skew, high cardinality).',
          },
          preprocessingSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Actionable preprocessing steps tailored to this column (imputation, encoding, scaling, winsorization, dropping, feature extraction).',
          },
        },
        required: ['columnName', 'severity', 'issue', 'preprocessingSteps'],
      },
      description: 'Per-column and dataset-wide quality findings and exact preprocessing steps.',
    },
    analyticalObjectives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Clear name of the analytical or ML objective.',
          },
          problemType: {
            type: Type.STRING,
            description: 'Problem formulation such as Classification, Regression, Clustering, Time-Series Forecasting, Anomaly Detection, Association Rule Mining, NLP, Survival Analysis, or Causal Uplift.',
          },
          targetVariable: {
            type: Type.STRING,
            description: 'Exact column name used as target, or "None (Unsupervised)" / derived target definition.',
          },
          inputFeatures: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Specific input feature column names from the dataset to include (excluding IDs or leaky columns).',
          },
          objectiveDescription: {
            type: Type.STRING,
            description: 'Why this objective is valuable and how the features relate to the target.',
          },
          rankedAlgorithms: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: {
                  type: Type.STRING,
                  description: 'Specific ML or statistical algorithm suited to the data.',
                },
                suitabilityScore: {
                  type: Type.INTEGER,
                  description: 'Suitability score from 1 to 100 based on dataset size, feature types, noise, and interpretability.',
                },
                reasoning: {
                  type: Type.STRING,
                  description: 'Why this algorithm fits (or has trade-offs for) this exact dataset.',
                },
                keyHyperparametersOrNotes: {
                  type: Type.STRING,
                  description: 'Practical modeling notes, regularization, class weighting, or tuning guidance.',
                },
              },
              required: ['name', 'suitabilityScore', 'reasoning', 'keyHyperparametersOrNotes'],
            },
            description: '4 to 5 ML algorithms ranked from highest to lowest suitability, chosen freely for the dataset without relying on a fixed template.',
          },
          bestAlgorithm: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: 'The single top recommended algorithm for this objective.',
              },
              justification: {
                type: Type.STRING,
                description: 'Detailed justification referencing row count, feature mix, missingness, correlations, and deployment trade-offs.',
              },
              evaluationMetrics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Recommended validation metrics (e.g., PR-AUC, F1, RMSE, MAPE, Silhouette Score).',
              },
            },
            required: ['name', 'justification', 'evaluationMetrics'],
          },
        },
        required: [
          'title',
          'problemType',
          'targetVariable',
          'inputFeatures',
          'objectiveDescription',
          'rankedAlgorithms',
          'bestAlgorithm',
        ],
      },
      description: '3 to 4 distinct, high-value analytical objectives grounded in the uploaded dataset.',
    },
    statisticalTechniques: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          technique: {
            type: Type.STRING,
            description: 'Specific statistical test, hypothesis test, or EDA method (e.g., Mann-Whitney U, Chi-Square Test, VIF, STL Decomposition, Kaplan-Meier).',
          },
          purpose: {
            type: Type.STRING,
            description: 'What hypothesis or diagnostic question this technique answers for this dataset.',
          },
          applicableColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Specific dataset columns to test.',
          },
        },
        required: ['technique', 'purpose', 'applicableColumns'],
      },
      description: '4 to 6 relevant statistical and exploratory analytical techniques.',
    },
    businessImpact: {
      type: Type.OBJECT,
      properties: {
        applications: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Concrete operational or strategic business applications.',
        },
        expectedOutcomes: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Measurable outcomes teams can target using these models and analyses.',
        },
        limitationsAndRisks: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Sample bias, data leakage risks, missing covariates, drift, or sample-size limitations.',
        },
      },
      required: ['applications', 'expectedOutcomes', 'limitationsAndRisks'],
    },
  },
  required: [
    'datasetOverview',
    'dataQualityIssues',
    'analyticalObjectives',
    'statisticalTechniques',
    'businessImpact',
  ],
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      if (attempt < maxAttempts && (status === 429 || status >= 500 || status === 0)) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      break;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/recommend', async (req, res) => {
    try {
      const { profileSummary } = req.body ?? {};
      if (!profileSummary || !Array.isArray(profileSummary.columns)) {
        return res.status(400).json({
          error: 'Invalid request payload. Expected a dataset profile summary with column metadata.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error:
            'Gemini API key is not configured. Please add GEMINI_API_KEY in the Settings > Secrets panel.',
        });
      }

      // Guarantee only ~20 sample rows are ever sent
      const safePayload = {
        ...profileSummary,
        sampleRows: Array.isArray(profileSummary.sampleRows)
          ? profileSummary.sampleRows.slice(0, 20)
          : [],
      };

      const systemInstruction = `You are a Principal Data Scientist and Analytics Strategist.
Analyze the provided dataset profile summary and ~20 sample rows.
Requirements:
- Base every insight strictly on the exact column names, inferred types, summary statistics, missingness, outliers, correlations, and sample values provided.
- Dynamically tailor your domain guess, data quality remediation, analytical objectives, and algorithm rankings to this specific dataset.
- Do NOT restrict ML algorithms to a fixed list; select whichever classical, ensemble, linear, probabilistic, neural, clustering, forecasting, anomaly, or NLP methods genuinely fit the dataset's row count, dimensionality, feature types, and target characteristics.
- Explicitly flag constant columns, high-cardinality ID columns, potential target leakage, missingness patterns, and IQR outliers in dataQualityIssues.
- Ensure rankedAlgorithms inside each objective are sorted in descending order of suitabilityScore (1-100) and that bestAlgorithm matches the top-ranked algorithm.`;

      const prompt = `Analyze this dataset profile and 20 sample rows, then return structured JSON matching the response schema:\n\n${JSON.stringify(
        safePayload,
        null,
        2
      )}`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: recommendationSchema,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MEDIUM,
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'The AI model returned an empty response. Please try again.',
        });
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'The AI model returned malformed JSON. Please click Retry to regenerate.',
        });
      }

      return res.json({ recommendations: parsed });
    } catch (err: unknown) {
      console.error('Gemini recommendation error:', err);
      const message =
        err instanceof Error ? err.message : 'Unexpected error while generating recommendations.';
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 500;

      if (status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        return res.status(403).json({
          error:
            'Gemini API authentication failed. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.',
        });
      }
      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error:
            'Rate limit reached on the Gemini API. Please wait a few seconds and try again.',
        });
      }

      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: `Failed to generate AI recommendations: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
