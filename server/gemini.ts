import { GoogleGenAI } from '@google/genai';
import type { RewriteOptions } from '../shared/types.ts';
import { buildChunkUserPrompt, buildSystemPrompt } from './prompt.ts';

const GEMINI_TIMEOUT_MS = 45_000;

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 10 && key !== 'MY_GEMINI_API_KEY');
}

function createGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`زمان پاسخ‌گویی مدل ${label} به پایان رسید.`);
      (err as Error & { code?: string; status?: number }).code = 'TIMEOUT';
      (err as Error & { status?: number }).status = 504;
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export interface ProviderCallInput {
  modelId: string;
  targetTexts: string[];
  contextBefore: string[];
  contextAfter: string[];
  options: RewriteOptions;
  retryHint?: string;
}

export interface ProviderCallOutput {
  rawText: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Call Google Gemini models via the Interactions API (ai.interactions.create)
 * with strict JSON schema output and server-side store: false.
 */
export async function callGeminiModel(input: ProviderCallInput): Promise<ProviderCallOutput> {
  const ai = createGeminiClient();
  const systemInstruction = buildSystemPrompt(input.options);
  const userPrompt = buildChunkUserPrompt({
    targetTexts: input.targetTexts,
    contextBefore: input.contextBefore,
    contextAfter: input.contextAfter,
    retryHint: input.retryHint,
  });

  // Flash Lite defaults to minimal thinking; others use low thinking for fast subtitle latency
  const generationConfig =
    input.modelId === 'gemini-3.5-flash-lite'
      ? undefined
      : { thinking_level: 'low' as const };

  const interaction = await withTimeout(
    ai.interactions.create({
      model: input.modelId,
      input: userPrompt,
      system_instruction: systemInstruction,
      ...(generationConfig ? { generation_config: generationConfig } : {}),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            lines: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['lines'],
        },
      },
    }),
    GEMINI_TIMEOUT_MS,
    input.modelId
  );

  const rawText = interaction.output_text ?? '';
  const usageAny = (interaction as { usage?: { input_tokens?: number; output_tokens?: number; total_input_tokens?: number; total_output_tokens?: number } }).usage;

  return {
    rawText,
    inputTokens: usageAny?.input_tokens ?? usageAny?.total_input_tokens ?? 0,
    outputTokens: usageAny?.output_tokens ?? usageAny?.total_output_tokens ?? 0,
  };
}
