import type { ModelInfo } from './types.ts';

export const AUTO_FAILOVER_MODEL_ID = 'auto';

/**
 * Ordered priority chain:
 * 1) Free Google Gemini models via @google/genai (automatically available in AI Studio)
 * 2) Free OpenRouter models (optional OPENROUTER_API_KEY)
 * 3) Free Groq models (optional GROQ_API_KEY)
 * 4) Optional Anthropic Claude models (optional ANTHROPIC_API_KEY)
 */
export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: 'gemini-helium',
    name: 'Gemini Helium',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    subtitle: 'کیفیت عالی و روان برای فارسی (رایگان)',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'quality',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    subtitle: 'بسیار سریع و سبک برای جایگزینی فوری (رایگان)',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'fast',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    subtitle: 'قدرت درک بافت و دیالوگ بالا (رایگان)',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'quality',
  },
  {
    id: 'llama-3.3-70b-versatile',
    name: 'Llama 3.3 70B (Groq)',
    provider: 'groq',
    providerLabel: 'Groq',
    subtitle: 'سرعت بسیار بالا با کلید رایگان Groq',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'quality',
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    name: 'Llama 3.3 70B (OpenRouter)',
    provider: 'openrouter',
    providerLabel: 'OpenRouter',
    subtitle: 'مدل رایگان OpenRouter برای پشتیبانی',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'quality',
  },
  {
    id: 'deepseek/deepseek-chat-v3-0324:free',
    name: 'DeepSeek V3 (OpenRouter)',
    provider: 'openrouter',
    providerLabel: 'OpenRouter',
    subtitle: 'درک اصطلاحات و بازنویسی روان (رایگان)',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'quality',
  },
  {
    id: 'qwen/qwen-2.5-72b-instruct:free',
    name: 'Qwen 2.5 72B (OpenRouter)',
    provider: 'openrouter',
    providerLabel: 'OpenRouter',
    subtitle: 'عملکرد خوب در زبان‌های غیرانگلیسی (رایگان)',
    inputPricePerMTok: 0,
    outputPricePerMTok: 0,
    isFree: true,
    tier: 'fast',
  },
  {
    id: 'claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    provider: 'anthropic',
    providerLabel: 'Anthropic',
    subtitle: 'کیفیت ادبی بالا (نیازمند کلید Anthropic)',
    inputPricePerMTok: 2.0,
    outputPricePerMTok: 10.0,
    isFree: false,
    tier: 'quality',
  },
  {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    provider: 'anthropic',
    providerLabel: 'Anthropic',
    subtitle: 'سریع و اقتصادی (نیازمند کلید Anthropic)',
    inputPricePerMTok: 0.1,
    outputPricePerMTok: 0.5,
    isFree: false,
    tier: 'fast',
  },
];

export const DEFAULT_MODEL_ID = AUTO_FAILOVER_MODEL_ID;

export function getModelInfo(modelId?: string): ModelInfo {
  if (!modelId || modelId === AUTO_FAILOVER_MODEL_ID) {
    return {
      id: AUTO_FAILOVER_MODEL_ID,
      name: 'چرخش خودکار مدل‌های رایگان',
      provider: 'gemini',
      providerLabel: 'چندمدلی خودکار',
      subtitle: 'انتخاب هوشمند بهترین مدل رایگان و انتقال خودکار هنگام محدودیت یا کندی',
      inputPricePerMTok: 0,
      outputPricePerMTok: 0,
      isFree: true,
      tier: 'quality',
    };
  }
  const exact = AVAILABLE_MODELS.find((m) => m.id === modelId);
  if (exact) return exact;

  // Safe fallback for custom model ids
  return AVAILABLE_MODELS[0];
}
