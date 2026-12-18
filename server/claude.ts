import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { DEFAULT_MODEL_ID } from '../shared/models.ts';
import type { ProviderCallInput, ProviderCallOutput } from './gemini.ts';
import { buildChunkUserPrompt, buildSystemPrompt } from './prompt.ts';

const OutputLinesSchema = z.object({
  lines: z.array(z.string()),
});

export class FriendlyApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = 'FriendlyApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function isAnthropicConfigured(): boolean {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return Boolean(key && key.length > 10 && key !== 'sk-ant-your-key-here');
}

export function getActiveDefaultModel(): string {
  const envModel = process.env.ANTHROPIC_MODEL?.trim();
  return envModel && envModel.length > 0 ? envModel : DEFAULT_MODEL_ID;
}

/**
 * Extract valid JSON object from model text output even if wrapped in markdown fences.
 */
export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('پاسخ مدل خالی بود.');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fence if present
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // Continue to brace extraction
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = trimmed.slice(firstBrace, lastBrace + 1);
    return JSON.parse(candidate);
  }

  throw new Error('ساختار JSON معتبر در پاسخ مدل پیدا نشد.');
}

/**
 * Validate and parse JSON string into an exact-length string array.
 */
export function parseAndValidateRewriteResponse(
  rawText: string,
  expectedCount: number
): string[] {
  const parsed = extractJsonObject(rawText);
  const validated = OutputLinesSchema.safeParse(parsed);
  if (!validated.success) {
    throw new Error('ساختار خروجی باید شیء JSON با آرایه‌ی lines از رشته‌ها باشد.');
  }
  const lines = validated.data.lines;
  if (lines.length !== expectedCount) {
    throw new Error(
      `تعداد خطوط برگشتی (${lines.length}) با تعداد ورودی (${expectedCount}) برابر نیست.`
    );
  }
  return lines;
}

/**
 * Single-attempt call to Anthropic Claude used by the multi-model failover router.
 */
export async function callAnthropicSingle(
  input: ProviderCallInput
): Promise<ProviderCallOutput> {
  if (!isAnthropicConfigured()) {
    const err = new Error('کلید ANTHROPIC_API_KEY تنظیم نشده است.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }

  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY!.trim(),
    timeout: 60_000,
    maxRetries: 0,
  });

  const systemPrompt = buildSystemPrompt(input.options);
  const userPrompt = buildChunkUserPrompt({
    targetTexts: input.targetTexts,
    contextBefore: input.contextBefore,
    contextAfter: input.contextAfter,
    retryHint: input.retryHint,
  });

  const response = await client.messages.create({
    model: input.modelId,
    max_tokens: Math.min(8192, Math.max(1024, input.targetTexts.length * 160)),
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const rawText = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('\n');

  return {
    rawText,
    inputTokens: response.usage?.input_tokens ?? 0,
    outputTokens: response.usage?.output_tokens ?? 0,
  };
}
