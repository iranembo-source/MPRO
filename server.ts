import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { generateCoreConfig } from './shared/configGenerator.ts';
import { buildSeedNodes, REPOSITORY_SOURCES } from './shared/nodeSeed.ts';
import { DELIVERABLE_FILES, PROJECT_TREE } from './shared/projectDeliverables.ts';
import { runConcurrentPool } from './shared/scoring.ts';
import { parseSubscriptionPayload } from './shared/uriParser.ts';
import {
  DEFAULT_SCORING_WEIGHTS,
  ProxyProtocol,
  type ServerNode,
} from './shared/vpnTypes.ts';
import {
  AiDoctorApiError,
  isAiDoctorConfigured,
  runOnlineAiDoctor,
} from './server/aiDoctor.ts';
import {
  computeJitterMs,
  measureRealDownloadSpeedMbps,
  measureRealGenerate204,
  probeNodeReal,
  probeTcpOnce,
  resolvePublicHost,
} from './server/realProber.ts';
import { validateSubscriptionUrl } from './server/ssrf.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SEED_NODES = buildSeedNodes();

const ParseRequestSchema = z.object({
  payload: z.string().min(1).max(250_000),
});

const FetchSubSchema = z.object({
  url: z.string().url().max(2048),
});

const PingOneSchema = z.object({
  host: z.string().min(1).max(253),
  port: z.number().int().min(1).max(65535),
});

const AiDoctorSchema = z.object({
  modeId: z.enum(['online_fast_triage', 'online_deep_doctor', 'online_architect']),
  telemetrySummary: z.object({
    totalNodes: z.number().int().min(0).max(50000),
    testedNodes: z.number().int().min(0).max(50000),
    deadNodes: z.number().int().min(0).max(50000),
    duplicateNodes: z.number().int().min(0).max(50000),
    privateIpNodes: z.number().int().min(0).max(50000),
    highLossNodes: z.number().int().min(0).max(50000),
    avgTunnelPingMs: z.number().min(0).max(60000),
    avgDownloadMbps: z.number().min(0).max(10000),
    activeProtocol: z.string().max(64),
    activeCountry: z.string().max(64),
    networkProfile: z.string().max(40),
    utlsFingerprint: z.string().max(32),
    fragmentationEnabled: z.boolean(),
    realityEnabled: z.boolean(),
    sniRotationEnabled: z.boolean(),
    portRotationEnabled: z.boolean(),
    cdnFrontingEnabled: z.boolean(),
    killSwitch: z.boolean(),
    zeroTrafficLogging: z.boolean(),
    autoFailover: z.boolean(),
    autoReconnect: z.boolean(),
    dnsProtocol: z.string().max(16),
    concurrencyLimit: z.number().int().min(1).max(100),
  }),
  scores: z.object({
    ipHealthScore: z.number().min(0).max(100),
    securityScore: z.number().min(0).max(100),
    stabilityScore: z.number().min(0).max(100),
    overallScore: z.number().min(0).max(100),
  }),
  userNote: z.string().max(3000).optional(),
});

const TestNodesSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        host: z.string().min(1).max(253),
        port: z.number().int().min(1).max(65535),
        countryCode: z.string().min(2).max(4),
        protocol: z.nativeEnum(ProxyProtocol),
      })
    )
    .min(1)
    .max(200),
  concurrencyLimit: z.number().int().min(1).max(100).default(64),
  weights: z
    .object({
      ping: z.number().min(0).max(10),
      loss: z.number().min(0).max(10),
      speed: z.number().min(0).max(10),
      stability: z.number().min(0).max(10),
    })
    .default(DEFAULT_SCORING_WEIGHTS),
});

const ConfigGenSchema = z.object({
  target: z.enum(['sing-box', 'xray']),
  node: z.object({
    id: z.string(),
    name: z.string(),
    host: z.string(),
    port: z.number().int().min(1).max(65535),
    protocol: z.nativeEnum(ProxyProtocol),
    countryCode: z.string(),
    countryFa: z.string(),
    city: z.string(),
    isp: z.string(),
    credential: z.string(),
    method: z.string().optional(),
    flow: z.string().optional(),
    sourceKind: z.enum([
      'api',
      'subscription',
      'github_cdn',
      'alt_domain',
      'domain_fronting',
      'telegram_email',
    ]),
    tls: z.object({
      enabled: z.boolean(),
      sni: z.string(),
      alpn: z.array(z.string()).optional(),
      fingerprint: z
        .enum(['chrome', 'firefox', 'safari', 'ios', 'android', 'edge', 'random'])
        .optional(),
      publicKey: z.string().optional(),
      shortId: z.string().optional(),
      spiderX: z.string().optional(),
      wsPath: z.string().optional(),
      wsHost: z.string().optional(),
      cdnFrontHost: z.string().optional(),
      obfs: z.enum(['salamander', 'none']).optional(),
      obfsPassword: z.string().optional(),
      congestionControl: z.enum(['bbr', 'cubic', 'new_reno']).optional(),
    }),
  }),
  antiCensorship: z.object({
    utlsFingerprint: z.enum(['chrome', 'firefox', 'safari', 'ios', 'android', 'edge', 'random']),
    fragmentationEnabled: z.boolean(),
    fragmentLength: z.string().max(40),
    fragmentInterval: z.string().max(40),
    realityEnabled: z.boolean(),
    cdnFrontingEnabled: z.boolean(),
    cdnFrontHost: z.string().max(253),
    obfuscationEnabled: z.boolean(),
    portRotationEnabled: z.boolean(),
    sniRotationEnabled: z.boolean(),
    sniPool: z.array(z.string().max(253)).max(20),
    portPool: z.array(z.number().int().min(1).max(65535)).max(20),
  }),
  security: z.object({
    autoFailover: z.boolean(),
    autoReconnect: z.boolean(),
    killSwitch: z.boolean(),
    dnsProtocol: z.enum(['doh', 'dot']),
    dnsServer: z.string().max(300),
    bootstrapDns: z.string().max(100),
    splitTunnelMode: z.enum(['bypass_selected', 'proxy_only_selected']),
    splitTunnelPackages: z.array(z.string().max(180)).max(50),
    zeroTrafficLogging: z.boolean(),
    autoPruneDead: z.boolean(),
    cacheTtlMinutes: z.number().int().min(1).max(240),
    concurrencyLimit: z.number().int().min(1).max(100),
  }),
  rotationStep: z.number().int().min(0).max(1000).default(0),
});

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Zero-traffic-logging security headers middleware
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // In-memory sliding-window rate limiter (no IP or traffic payload persisted)
  const requestTimestamps: number[] = [];
  const MAX_RPM = 240;
  app.use('/api', (_req, res, next) => {
    const now = Date.now();
    while (requestTimestamps.length > 0 && now - requestTimestamps[0] > 60_000) {
      requestTimestamps.shift();
    }
    if (requestTimestamps.length >= MAX_RPM) {
      res.status(429).json({
        error: 'تعداد درخواست‌ها موقتاً زیاد است. چند ثانیه بعد دوباره تلاش کنید.',
      });
      return;
    }
    requestTimestamps.push(now);
    next();
  });

  app.get('/api/vpn/health', (_req, res) => {
    res.json({
      ok: true,
      brand: 'shahvpn',
      zeroLogging: true,
      realProbing: true,
      nodePoolSize: SEED_NODES.length,
    });
  });

  app.get('/api/vpn/ai-status', (_req, res) => {
    res.json({
      onlineConfigured: isAiDoctorConfigured(),
      offlineModesCount: 3,
      onlineModesCount: 3,
    });
  });

  app.post('/api/vpn/ai-doctor', async (req, res) => {
    const parsed = AiDoctorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'داده‌های ارسالی برای تحلیل هوشمند معتبر نیست.' });
      return;
    }

    try {
      const report = await runOnlineAiDoctor(parsed.data);
      res.json(report);
    } catch (error) {
      if (error instanceof AiDoctorApiError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({
        error: 'خطای داخلی هنگام تحلیل هوشمند رخ داد. حالت‌های آفلاین آماده استفاده هستند.',
      });
    }
  });

  app.get('/api/vpn/sources', (_req, res) => {
    res.json({
      sources: REPOSITORY_SOURCES,
    });
  });

  app.get('/api/vpn/nodes', (req, res) => {
    const country = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : 'AUTO';
    const protocol = typeof req.query.protocol === 'string' ? req.query.protocol : 'ALL';
    const filtered = SEED_NODES.filter((node) => {
      if (country !== 'AUTO' && node.countryCode !== country) return false;
      if (protocol !== 'ALL' && node.protocol !== protocol) return false;
      return true;
    });
    res.json({ nodes: filtered, total: filtered.length });
  });

  app.post('/api/vpn/parse', (req, res) => {
    const parsed = ParseRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'ورودی اشتراک یا لینک‌ها معتبر نیست.' });
      return;
    }
    const result = parseSubscriptionPayload(parsed.data.payload);
    res.json(result);
  });

  app.post('/api/vpn/fetch-subscription', async (req, res) => {
    const parsed = FetchSubSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'فرمت آدرس لینک اشتراک معتبر نیست.' });
      return;
    }

    const check = validateSubscriptionUrl(parsed.data.url);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(check.url.toString(), {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          'User-Agent': 'shahvpn-Client/1.0',
        },
      });
      if (!response.ok) {
        res.status(502).json({ error: `دریافت اشتراک ناموفق بود (کد ${response.status}).` });
        return;
      }
      const text = (await response.text()).slice(0, 250_000);
      const result = parseSubscriptionPayload(text);
      res.json(result);
    } catch {
      res.status(502).json({
        error: 'ارتباط با لینک اشتراک برقرار نشد. می‌توانید متن لینک‌ها یا Base64 را مستقیم وارد کنید.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  /**
   * Real single-node live TCP ping endpoint used while connected (zero Math.random).
   */
  app.post('/api/vpn/ping-one', async (req, res) => {
    const parsed = PingOneSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'آدرس یا پورت نامعتبر است.' });
      return;
    }
    const resolved = await resolvePublicHost(parsed.data.host);
    if (!resolved.ok) {
      res.status(400).json({ ok: false, error: resolved.reason });
      return;
    }
    const samples: number[] = [];
    let failures = 0;
    for (let i = 0; i < 2; i++) {
      const r = await probeTcpOnce(resolved.ip, parsed.data.port, 1600);
      if (r.ok) samples.push(r.ms);
      else failures += 1;
    }
    const alive = samples.length > 0;
    const avgMs = alive ? Math.round((samples.reduce((a, b) => a + b, 0) / samples.length) * 10) / 10 : 0;
    res.json({
      ok: alive,
      tcpPingMs: avgMs,
      jitterMs: computeJitterMs(samples),
      packetLossPct: Math.round((failures / 2) * 100),
      resolvedIp: resolved.ip,
      testedAt: Date.now(),
    });
  });

  /**
   * 100% real concurrent TCP handshake probing + real HTTPS generate_204 latency
   * + real Cloudflare 256 KB download throughput test.
   */
  app.post('/api/vpn/test-nodes', async (req, res) => {
    const parsed = TestNodesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'پارامترهای تست سرور معتبر نیستند.' });
      return;
    }

    const startedAt = Date.now();
    const { nodes, concurrencyLimit, weights } = parsed.data;
    const now = Date.now();

    // Measure real generate_204 HTTPS latency and real 256KB download speed in parallel
    const [gen204, dl] = await Promise.all([
      measureRealGenerate204(3500),
      measureRealDownloadSpeedMbps(5000),
    ]);

    let peakActive = 0;
    let currentActive = 0;

    const results = await runConcurrentPool(nodes, concurrencyLimit, async (node) => {
      currentActive += 1;
      peakActive = Math.max(peakActive, currentActive);
      const metrics = await probeNodeReal(
        node,
        weights,
        gen204.ok ? gen204.latencyMs : 0,
        dl.ok ? dl.mbps : 0,
        3
      );
      currentActive -= 1;
      return { id: node.id, metrics };
    });

    res.json({
      results,
      peakConcurrency: peakActive,
      elapsedMs: Date.now() - startedAt,
      testedAt: now,
      probeSource: 'real_tcp',
      baseline204Ms: gen204.ok ? gen204.latencyMs : null,
      baseline204Endpoint: gen204.ok ? gen204.endpoint : null,
      measuredDownloadMbps: dl.ok ? dl.mbps : null,
    });
  });

  app.post('/api/vpn/generate-config', (req, res) => {
    const parsed = ConfigGenSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'تنظیمات تولید کانفیگ معتبر نیست.' });
      return;
    }
    const configJson = generateCoreConfig(
      parsed.data.target,
      parsed.data.node as ServerNode,
      parsed.data.antiCensorship,
      parsed.data.security,
      parsed.data.rotationStep
    );
    res.json({ configJson, target: parsed.data.target });
  });

  app.get('/api/vpn/deliverables', (_req, res) => {
    res.json({
      tree: PROJECT_TREE,
      files: DELIVERABLE_FILES,
    });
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
    console.log(`shahvpn server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start shahvpn server:', err);
  process.exit(1);
});
