import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { AUTO_FAILOVER_MODEL_ID } from './shared/models.ts';
import { FriendlyApiError } from './server/claude.ts';
import {
  AllModelsCooldownError,
  getConfiguredModelCount,
  getModelsRuntimeStatus,
  rewriteChunkWithFailover,
} from './server/router.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const RewriteOptionsSchema = z.object({
  movieTitle: z.string().max(200).default(''),
  genre: z.string().max(100).default('درام'),
  tone: z.enum(['colloquial', 'formal']).default('colloquial'),
  summary: z.string().max(2000).default(''),
  characters: z.string().max(3000).default(''),
  chunkSize: z.number().int().min(1).max(80).default(25),
  contextWindow: z.number().int().min(0).max(15).default(5),
  maxLineLength: z.number().int().min(20).max(80).default(42),
  maxLines: z.number().int().min(1).max(4).default(2),
  autoWrap: z.boolean().default(true),
  normalizeHalfSpace: z.boolean().default(true),
  autoFailover: z.boolean().default(true),
});

/**
 * targetTexts / contextBefore / contextAfter accept ONLY plain strings.
 * Block numbers and timecodes are rejected by design and never forwarded to any AI model.
 */
const RewriteChunkSchema = z.object({
  targetTexts: z.array(z.string().max(1500)).min(1).max(80),
  contextBefore: z.array(z.string().max(1500)).max(20).default([]),
  contextAfter: z.array(z.string().max(1500)).max(20).default([]),
  options: RewriteOptionsSchema,
  modelId: z.string().max(120).optional(),
});

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Lightweight sliding-window protection against runaway client loops
  const requestTimestamps: number[] = [];
  const MAX_REQUESTS_PER_MINUTE = 180;

  app.get('/api/health', (_req, res) => {
    const counts = getConfiguredModelCount();
    const models = getModelsRuntimeStatus();
    res.json({
      configured: counts.total > 0,
      configuredFreeCount: counts.free,
      defaultModel: AUTO_FAILOVER_MODEL_ID,
      models,
    });
  });

  app.post('/api/rewrite-chunk', async (req, res) => {
    const now = Date.now();
    while (requestTimestamps.length > 0 && now - requestTimestamps[0] > 60_000) {
      requestTimestamps.shift();
    }
    if (requestTimestamps.length >= MAX_REQUESTS_PER_MINUTE) {
      res.status(429).json({
        error: 'سرعت ارسال درخواست‌ها بسیار بالاست. چند ثانیه صبر کنید تا برنامه خودکار ادامه دهد.',
        code: 'LOCAL_RATE_LIMIT',
        retryAfterMs: 5000,
      });
      return;
    }
    requestTimestamps.push(now);

    const parsed = RewriteChunkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'اطلاعات ارسال‌شده به سرور معتبر نیست. لطفاً فایل را دوباره بررسی کنید.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    try {
      const result = await rewriteChunkWithFailover({
        targetTexts: parsed.data.targetTexts,
        contextBefore: parsed.data.contextBefore,
        contextAfter: parsed.data.contextAfter,
        options: parsed.data.options,
        modelId: parsed.data.modelId,
      });
      res.json(result);
    } catch (error) {
      if (error instanceof AllModelsCooldownError) {
        res.status(429).json({
          error: error.message,
          code: error.code,
          retryAfterMs: error.retryAfterMs,
        });
        return;
      }
      if (error instanceof FriendlyApiError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      console.error(
        'Unexpected /api/rewrite-chunk error:',
        error instanceof Error ? error.message : 'Unknown error'
      );
      res.status(500).json({
        error: 'خطای غیرمنتظره‌ای در سرور رخ داد. لطفاً دوباره تلاش کنید.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SRT Persian Rewriter server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
