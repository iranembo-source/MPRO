import { AVAILABLE_MODELS, AUTO_FAILOVER_MODEL_ID } from '../shared/models.ts';
import { normalizePersianText, wrapSubtitleLines } from '../shared/srt.ts';
import type {
  FailoverEvent,
  ModelInfo,
  ModelRuntimeStatus,
  ProviderId,
  RewriteChunkResponse,
  RewriteOptions,
} from '../shared/types.ts';
import {
  FriendlyApiError,
  isAnthropicConfigured,
  parseAndValidateRewriteResponse,
  callAnthropicSingle,
} from './claude.ts';
import {
  callGeminiModel,
  isGeminiConfigured,
  type ProviderCallInput,
  type ProviderCallOutput,
} from './gemini.ts';
import {
  callGroqModel,
  callOpenRouterModel,
  isGroqConfigured,
  isOpenRouterConfigured,
} from './openaiCompat.ts';

interface ModelCooldownState {
  cooldownUntil: number;
  lastError?: string;
}

const modelCooldowns = new Map<string, ModelCooldownState>();

export function resetModelCooldowns(): void {
  modelCooldowns.clear();
}

export function isProviderConfigured(provider: ProviderId): boolean {
  if (provider === 'gemini') return isGeminiConfigured();
  if (provider === 'groq') return isGroqConfigured();
  if (provider === 'openrouter') return isOpenRouterConfigured();
  if (provider === 'anthropic') return isAnthropicConfigured();
  return false;
}

export function getModelsRuntimeStatus(now = Date.now()): ModelRuntimeStatus[] {
  return AVAILABLE_MODELS.map((model) => {
    const configured = isProviderConfigured(model.provider);
    if (!configured) {
      return {
        ...model,
        configured: false,
        status: 'unconfigured',
        cooldownSecondsRemaining: 0,
      };
    }

    const state = modelCooldowns.get(model.id);
    if (state && state.cooldownUntil > now) {
      return {
        ...model,
        configured: true,
        status: 'cooldown',
        cooldownSecondsRemaining: Math.ceil((state.cooldownUntil - now) / 1000),
        lastError: state.lastError,
      };
    }

    return {
      ...model,
      configured: true,
      status: 'ready',
      cooldownSecondsRemaining: 0,
      lastError: state?.lastError,
    };
  });
}

export function getConfiguredModelCount(): { total: number; free: number } {
  let total = 0;
  let free = 0;
  for (const model of AVAILABLE_MODELS) {
    if (isProviderConfigured(model.provider)) {
      total++;
      if (model.isFree) free++;
    }
  }
  return { total, free };
}

interface ClassifiedFailure {
  reasonFa: string;
  cooldownMs: number;
  retryableOnSameModel: boolean;
}

export function classifyFailure(error: unknown): ClassifiedFailure {
  const errObj = error as {
    status?: number;
    code?: string;
    message?: string;
    retryAfterSeconds?: number;
  };
  const status = errObj?.status;
  const code = errObj?.code ?? '';
  const msg = (errObj?.message ?? '').toLowerCase();

  if (msg.includes('برابر نیست') || msg.includes('json') || msg.includes('ساختار')) {
    return {
      reasonFa: 'ناسازگاری تعداد خطوط یا قالب خروجی',
      cooldownMs: 10_000,
      retryableOnSameModel: true,
    };
  }

  if (
    status === 429 ||
    msg.includes('rate_limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('too many requests')
  ) {
    const serverRetryMs = errObj?.retryAfterSeconds
      ? Math.min(90_000, Math.max(15_000, errObj.retryAfterSeconds * 1000))
      : 60_000;
    return {
      reasonFa: 'محدودیت سرعت یا سهمیه‌ی موقت (429)',
      cooldownMs: serverRetryMs,
      retryableOnSameModel: false,
    };
  }

  if (
    status === 504 ||
    code === 'TIMEOUT' ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('زمان پاسخ')
  ) {
    return {
      reasonFa: 'پایان مهلت زمانی پاسخ‌گویی',
      cooldownMs: 25_000,
      retryableOnSameModel: false,
    };
  }

  if (status === 401 || status === 403 || msg.includes('api_key_invalid') || msg.includes('unauthorized')) {
    return {
      reasonFa: 'خطای کلید یا مجوز دسترسی مدل',
      cooldownMs: 10 * 60_000,
      retryableOnSameModel: false,
    };
  }

  if (status === 404 || msg.includes('not_found') || msg.includes('model not found')) {
    return {
      reasonFa: 'مدل موقتاً در دسترس نبود',
      cooldownMs: 10 * 60_000,
      retryableOnSameModel: false,
    };
  }

  if (status === 500 || status === 502 || status === 503 || status === 529 || msg.includes('overloaded')) {
    return {
      reasonFa: 'شلوغی یا خطای موقت سرور مدل',
      cooldownMs: 25_000,
      retryableOnSameModel: false,
    };
  }

  return {
    reasonFa: 'خطای ارتباطی موقت با مدل',
    cooldownMs: 20_000,
    retryableOnSameModel: false,
  };
}

export class AllModelsCooldownError extends FriendlyApiError {
  public readonly retryAfterMs: number;
  constructor(retryAfterMs: number) {
    const seconds = Math.max(5, Math.ceil(retryAfterMs / 1000));
    super(
      `همه‌ی مدل‌های فعال موقتاً به سقف درخواست رسیدند. برنامه به‌صورت خودکار پس از ${seconds} ثانیه ادامه می‌دهد.`,
      429,
      'ALL_MODELS_COOLDOWN'
    );
    this.retryAfterMs = Math.max(5_000, Math.min(90_000, retryAfterMs));
  }
}

export type ProviderInvoker = (
  model: ModelInfo,
  input: ProviderCallInput
) => Promise<ProviderCallOutput>;

const defaultInvoker: ProviderInvoker = async (model, input) => {
  if (model.provider === 'gemini') return callGeminiModel(input);
  if (model.provider === 'groq') return callGroqModel(input);
  if (model.provider === 'openrouter') return callOpenRouterModel(input);
  return callAnthropicSingle(input);
};

export interface FailoverRewriteParams {
  targetTexts: string[];
  contextBefore: string[];
  contextAfter: string[];
  options: RewriteOptions;
  modelId?: string;
  /** Optional dependency injection for deterministic automated testing */
  _testModels?: ModelInfo[];
  _testInvoker?: ProviderInvoker;
}

/**
 * Build ordered candidate chain for a chunk request:
 * - Free models first when in 'auto' mode (so no surprise billing occurs)
 * - If user chose a specific model, try it first; when autoFailover is enabled,
 *   append remaining configured models as backups (preferring free backups first).
 * - Models currently in cooldown are pushed to the back (or skipped when ready models exist).
 */
function buildCandidateChain(
  availableModels: ModelInfo[],
  preferredModelId: string | undefined,
  autoFailover: boolean,
  isConfiguredFn: (provider: ProviderId) => boolean,
  now: number
): { candidates: ModelInfo[]; soonestCooldownMs: number | null } {
  const configured = availableModels.filter((m) => isConfiguredFn(m.provider));
  if (configured.length === 0) {
    return { candidates: [], soonestCooldownMs: null };
  }

  let ordered: ModelInfo[];
  if (!preferredModelId || preferredModelId === AUTO_FAILOVER_MODEL_ID) {
    const freeFirst = configured.filter((m) => m.isFree);
    const paidFallback = configured.filter((m) => !m.isFree);
    ordered = [...freeFirst, ...paidFallback];
  } else {
    const chosen = configured.find((m) => m.id === preferredModelId);
    if (!autoFailover && chosen) {
      ordered = [chosen];
    } else {
      const rest = configured.filter((m) => m.id !== preferredModelId);
      const restFree = rest.filter((m) => m.isFree);
      const restPaid = rest.filter((m) => !m.isFree);
      ordered = chosen ? [chosen, ...restFree, ...restPaid] : [...restFree, ...restPaid];
    }
  }

  const ready: ModelInfo[] = [];
  let soonestCooldownUntil = Infinity;

  for (const model of ordered) {
    const state = modelCooldowns.get(model.id);
    if (state && state.cooldownUntil > now) {
      if (state.cooldownUntil < soonestCooldownUntil) {
        soonestCooldownUntil = state.cooldownUntil;
      }
    } else {
      ready.push(model);
    }
  }

  if (ready.length > 0) {
    return { candidates: ready, soonestCooldownMs: null };
  }

  // Every configured model is currently cooling down
  const soonestCooldownMs = Number.isFinite(soonestCooldownUntil)
    ? Math.max(1000, soonestCooldownUntil - now)
    : 15_000;
  return { candidates: [], soonestCooldownMs };
}

/**
 * Execute one isolated text chunk across multiple models with automatic failover,
 * cooldown tracking, JSON validation, exact block-count verification, and Persian formatting.
 */
export async function rewriteChunkWithFailover(
  params: FailoverRewriteParams
): Promise<RewriteChunkResponse> {
  const pool = params._testModels ?? AVAILABLE_MODELS;
  const invoke = params._testInvoker ?? defaultInvoker;
  const isConfiguredFn = params._testModels
    ? () => true
    : isProviderConfigured;
  const now = Date.now();

  const { candidates, soonestCooldownMs } = buildCandidateChain(
    pool,
    params.modelId,
    params.options.autoFailover ?? true,
    isConfiguredFn,
    now
  );

  if (candidates.length === 0) {
    if (soonestCooldownMs !== null) {
      throw new AllModelsCooldownError(soonestCooldownMs);
    }
    throw new FriendlyApiError(
      'هیچ کلید API روی سرور تنظیم نشده است. حداقل یکی از کلیدهای GEMINI_API_KEY، GROQ_API_KEY، OPENROUTER_API_KEY یا ANTHROPIC_API_KEY را در تنظیمات سرور قرار دهید.',
      503,
      'NO_PROVIDER_CONFIGURED'
    );
  }

  const expectedCount = params.targetTexts.length;
  const failoverEvents: FailoverEvent[] = [];
  const warnings: string[] = [];

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalAttempts = 0;
  let previousFailedModelName: string | null = null;
  let previousFailureReason = '';

  for (const model of candidates) {
    if (previousFailedModelName) {
      failoverEvents.push({
        fromModel: previousFailedModelName,
        toModel: model.name,
        reason: previousFailureReason,
      });
    }

    let retryHint: string | undefined;
    const maxAttemptsPerModel = 2;

    for (let attempt = 1; attempt <= maxAttemptsPerModel; attempt++) {
      totalAttempts++;
      try {
        const result = await invoke(model, {
          modelId: model.id,
          targetTexts: params.targetTexts,
          contextBefore: params.contextBefore,
          contextAfter: params.contextAfter,
          options: params.options,
          retryHint,
        });

        totalInputTokens += result.inputTokens;
        totalOutputTokens += result.outputTokens;

        const lines = parseAndValidateRewriteResponse(result.rawText, expectedCount);

        // Clear any old cooldown error on success
        modelCooldowns.delete(model.id);

        const processedLines = lines.map((rawLine, idx) => {
          let line = rawLine.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
          if (!line && params.targetTexts[idx].trim()) {
            line = params.targetTexts[idx].trim();
          }
          if (params.options.normalizeHalfSpace) {
            line = normalizePersianText(line);
          }
          if (params.options.autoWrap) {
            line = wrapSubtitleLines(
              line,
              params.options.maxLineLength,
              params.options.maxLines
            );
          }
          return line;
        });

        if (failoverEvents.length > 0) {
          warnings.push(
            `انتقال خودکار به مدل ${model.name} انجام شد و این بخش کامل بازنویسی شد.`
          );
        } else if (attempt > 1) {
          warnings.push(`این بخش پس از ${attempt} تلاش با موفقیت هم‌تراز شد.`);
        }

        return {
          lines: processedLines,
          usage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
          },
          attempts: totalAttempts,
          modelUsed: model.id,
          modelName: model.name,
          providerUsed: model.provider,
          isFreeUsed: model.isFree,
          failoverEvents,
          warnings,
        };
      } catch (error) {
        const classified = classifyFailure(error);
        const errMessage = (error as Error)?.message || classified.reasonFa;

        if (classified.retryableOnSameModel && attempt < maxAttemptsPerModel) {
          retryHint = `در تلاش قبلی این خطا رخ داد: «${errMessage}». لطفاً فقط یک شیء JSON معتبر با کلید "lines" برگردان که دقیقاً ${expectedCount} رشته داشته باشد. هیچ خطی را ادغام یا حذف نکن.`;
          continue;
        }

        // Put this model on temporary cooldown and seamlessly jump to next model
        modelCooldowns.set(model.id, {
          cooldownUntil: Date.now() + classified.cooldownMs,
          lastError: classified.reasonFa,
        });
        previousFailedModelName = model.name;
        previousFailureReason = classified.reasonFa;
        break;
      }
    }
  }

  // All candidates failed during this pass — report shortest cooldown so client waits & auto-continues
  let minCooldownMs = 15_000;
  const afterNow = Date.now();
  for (const model of candidates) {
    const state = modelCooldowns.get(model.id);
    if (state && state.cooldownUntil > afterNow) {
      minCooldownMs = Math.min(minCooldownMs, state.cooldownUntil - afterNow);
    }
  }

  throw new AllModelsCooldownError(minCooldownMs);
}
