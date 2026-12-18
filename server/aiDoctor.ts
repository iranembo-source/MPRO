import { GoogleGenAI } from '@google/genai';
import type {
  AiFixActionType,
  AiModeId,
  DiagnosticFinding,
  DiagnosticReport,
} from '../shared/aiDiagnostics.ts';

const TIMEOUT_MS = 35_000;

const ONLINE_MODEL_MAP: Record<
  'online_fast_triage' | 'online_deep_doctor' | 'online_architect',
  { modelId: 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen'; thinking?: 'low' | 'medium' | 'high' }
> = {
  online_fast_triage: { modelId: 'gemini-3.5-flash-lite' },
  online_deep_doctor: { modelId: 'gemini-helium', thinking: 'low' },
  online_architect: { modelId: 'gemini-4-hydrogen', thinking: 'medium' },
};

const VALID_FIX_TYPES: Set<AiFixActionType> = new Set([
  'prune_dead_nodes',
  'deduplicate_nodes',
  'remove_private_ips',
  'select_best_node',
  'enable_fragmentation',
  'enable_reality',
  'enable_kill_switch',
  'enable_zero_log',
  'enable_auto_failover',
  'enable_auto_reconnect',
  'enable_sni_rotation',
  'enable_port_rotation',
  'rotate_now',
  'set_utls',
  'switch_dns_doh',
  'switch_dns_dot',
  'apply_profile_restricted',
  'apply_profile_unstable',
  'apply_profile_mobile',
]);

export function isAiDoctorConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 10 && key !== 'MY_GEMINI_API_KEY');
}

function getClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('زمان پاسخ‌گویی سرویس هوش مصنوعی به پایان رسید.');
      (err as Error & { status?: number }).status = 504;
      reject(err);
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

export interface OnlineDoctorInput {
  modeId: 'online_fast_triage' | 'online_deep_doctor' | 'online_architect';
  telemetrySummary: {
    totalNodes: number;
    testedNodes: number;
    deadNodes: number;
    duplicateNodes: number;
    privateIpNodes: number;
    highLossNodes: number;
    avgTunnelPingMs: number;
    avgDownloadMbps: number;
    activeProtocol: string;
    activeCountry: string;
    networkProfile: string;
    utlsFingerprint: string;
    fragmentationEnabled: boolean;
    realityEnabled: boolean;
    sniRotationEnabled: boolean;
    portRotationEnabled: boolean;
    cdnFrontingEnabled: boolean;
    killSwitch: boolean;
    zeroTrafficLogging: boolean;
    autoFailover: boolean;
    autoReconnect: boolean;
    dnsProtocol: string;
    concurrencyLimit: number;
  };
  scores: {
    ipHealthScore: number;
    securityScore: number;
    stabilityScore: number;
    overallScore: number;
  };
  userNote?: string;
}

export class AiDoctorApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function runOnlineAiDoctor(input: OnlineDoctorInput): Promise<DiagnosticReport> {
  if (!isAiDoctorConfigured()) {
    throw new AiDoctorApiError(
      'کلید سرویس هوش مصنوعی روی سرور تنظیم نشده است. می‌توانید فوراً از حالت‌های آفلاین استفاده کنید یا کلید را در Settings > Secrets بررسی کنید.',
      503
    );
  }

  const cfg = ONLINE_MODEL_MAP[input.modeId];
  const ai = getClient();

  const systemInstruction = [
    'شما یک مهندس ارشد شبکه، ضدفیلترینگ (sing-box / Xray-core / VLESS+Reality / Hysteria2 / TUIC) و تشخیص عیب اپلیکیشن VPN هستید.',
    'پاسخ را کاملاً به زبان فارسی روان، دقیق، فنی و کوتاه تولید کنید و فقط JSON منطبق با اسکیما برگردانید.',
    'مقصد هیچ کاربری را حدس نزنید و فقط بر اساس آمار فنی، تنظیمات و یادداشت کاربر مشکل IPها، کانفیگ یا اپلیکیشن را شناسایی و راه‌حل عملی پیشنهاد دهید.',
    'برای هر یافته اگر اقدام خودکار معتبر وجود دارد، fixType را دقیقاً یکی از مقادیر مجاز تعیین کنید.',
  ].join('\n');

  const prompt = [
    `حالت تحلیل: ${input.modeId}`,
    `آمار فنی (بدون هیچ لاگ ترافیک کاربر): ${JSON.stringify(input.telemetrySummary)}`,
    `امتیازهای فعلی: ${JSON.stringify(input.scores)}`,
    input.userNote?.trim()
      ? `توضیح یا خطای ارسالی کاربر:\n${input.userNote.trim().slice(0, 3000)}`
      : 'یادداشت اضافی کاربر: ندارد.',
    'لطفاً ۳ تا ۶ یافته دقیق و اولویت‌بندی‌شده (critical / warning / info) به‌همراه summary و technicalNotes برگردان.',
  ].join('\n\n');

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: cfg.modelId,
        input: prompt,
        system_instruction: systemInstruction,
        ...(cfg.thinking ? { generation_config: { thinking_level: cfg.thinking } } : {}),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summaryFa: { type: 'string' },
              technicalNotes: { type: 'string' },
              findings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    severity: { type: 'string', enum: ['critical', 'warning', 'info'] },
                    category: {
                      type: 'string',
                      enum: ['ip_health', 'security', 'stability', 'config', 'app'],
                    },
                    titleFa: { type: 'string' },
                    detailFa: { type: 'string' },
                    fixType: {
                      type: 'string',
                      enum: Array.from(VALID_FIX_TYPES),
                    },
                    fixLabelFa: { type: 'string' },
                    fixValue: { type: 'string' },
                  },
                  required: ['severity', 'category', 'titleFa', 'detailFa'],
                },
              },
            },
            required: ['summaryFa', 'findings'],
          },
        },
      }),
      TIMEOUT_MS
    );

    const rawText = interaction.output_text?.trim() ?? '';
    if (!rawText) {
      throw new AiDoctorApiError('پاسخ خالی از سرویس هوش مصنوعی دریافت شد.', 502);
    }

    const parsed = JSON.parse(rawText) as {
      summaryFa: string;
      technicalNotes?: string;
      findings: Array<{
        severity: 'critical' | 'warning' | 'info';
        category: 'ip_health' | 'security' | 'stability' | 'config' | 'app';
        titleFa: string;
        detailFa: string;
        fixType?: string;
        fixLabelFa?: string;
        fixValue?: string;
      }>;
    };

    const findings: DiagnosticFinding[] = (parsed.findings ?? []).slice(0, 8).map((f, idx) => ({
      id: `ai-${input.modeId}-${idx + 1}`,
      severity: f.severity,
      category: f.category,
      titleFa: f.titleFa,
      detailFa: f.detailFa,
      ...(f.fixType && VALID_FIX_TYPES.has(f.fixType as AiFixActionType)
        ? {
            fix: {
              type: f.fixType as AiFixActionType,
              labelFa: f.fixLabelFa || 'اعمال اصلاح',
              value: f.fixValue,
            },
          }
        : {}),
    }));

    return {
      modeId: input.modeId as AiModeId,
      modeKind: 'online',
      modelLabel: cfg.modelId,
      generatedAt: Date.now(),
      summaryFa: parsed.summaryFa,
      healthScore: input.scores.overallScore,
      ipHealthScore: input.scores.ipHealthScore,
      securityScore: input.scores.securityScore,
      stabilityScore: input.scores.stabilityScore,
      findings,
      technicalNotes: parsed.technicalNotes,
    };
  } catch (err) {
    if (err instanceof AiDoctorApiError) throw err;
    const status = (err as { status?: number })?.status;
    if (status === 429) {
      throw new AiDoctorApiError(
        'سهمیه موقت سرویس هوش مصنوعی تکمیل شده است. می‌توانید چند لحظه دیگر تلاش کنید یا از حالت‌های آفلاین استفاده نمایید.',
        429
      );
    }
    if (status === 401 || status === 403) {
      throw new AiDoctorApiError(
        'کلید سرویس هوش مصنوعی نامعتبر یا فاقد دسترسی است. لطفاً تنظیمات Settings > Secrets را بررسی کنید.',
        403
      );
    }
    if (status === 504) {
      throw new AiDoctorApiError(
        'زمان پاسخ‌گویی مدل آنلاین به پایان رسید. حالت‌های آفلاین فوراً و بدون نیاز به اینترنت در دسترس هستند.',
        504
      );
    }
    throw new AiDoctorApiError(
      'ارتباط با سرویس هوش مصنوعی آنلاین برقرار نشد. می‌توانید از حالت‌های آفلاین برای رفع فوری مشکلات استفاده کنید.',
      502
    );
  }
}
