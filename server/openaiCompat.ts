import { buildChunkUserPrompt, buildSystemPrompt } from './prompt.ts';
import type { ProviderCallInput, ProviderCallOutput } from './gemini.ts';

const COMPAT_TIMEOUT_MS = 45_000;

export function isGroqConfigured(): boolean {
  const key = process.env.GROQ_API_KEY?.trim();
  return Boolean(key && key.length > 10 && key !== 'gsk_your_key_here');
}

export function isOpenRouterConfigured(): boolean {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  return Boolean(key && key.length > 10 && key !== 'sk-or-your_key_here');
}

async function callOpenAiCompatibleEndpoint(
  endpointUrl: string,
  apiKey: string,
  input: ProviderCallInput,
  extraHeaders?: Record<string, string>
): Promise<ProviderCallOutput> {
  const systemPrompt = buildSystemPrompt(input.options);
  const userPrompt = buildChunkUserPrompt({
    targetTexts: input.targetTexts,
    contextBefore: input.contextBefore,
    contextAfter: input.contextAfter,
    retryHint: input.retryHint,
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), COMPAT_TIMEOUT_MS);

  try {
    const response = await fetch(endpointUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        model: input.modelId,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      let bodyText = '';
      try {
        bodyText = await response.text();
      } catch {
        // Ignore body read error
      }
      const err = new Error(bodyText || `HTTP ${response.status}`);
      (err as Error & { status?: number; retryAfterSeconds?: number }).status = response.status;
      const retryAfter = response.headers.get('retry-after');
      if (retryAfter) {
        const parsedSeconds = Number(retryAfter);
        if (Number.isFinite(parsedSeconds) && parsedSeconds > 0) {
          (err as Error & { retryAfterSeconds?: number }).retryAfterSeconds = parsedSeconds;
        }
      }
      throw err;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const rawText = data.choices?.[0]?.message?.content ?? '';
    return {
      rawText,
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
    };
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      const err = new Error(`زمان پاسخ‌گویی مدل ${input.modelId} به پایان رسید.`);
      (err as Error & { status?: number; code?: string }).status = 504;
      (err as Error & { code?: string }).code = 'TIMEOUT';
      throw err;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function callGroqModel(input: ProviderCallInput): Promise<ProviderCallOutput> {
  return callOpenAiCompatibleEndpoint(
    'https://api.groq.com/openai/v1/chat/completions',
    process.env.GROQ_API_KEY!.trim(),
    input
  );
}

export async function callOpenRouterModel(input: ProviderCallInput): Promise<ProviderCallOutput> {
  const headers: Record<string, string> = {
    'X-Title': 'Persian SRT Rewriter',
  };
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl.startsWith('http')) {
    headers['HTTP-Referer'] = appUrl;
  }
  return callOpenAiCompatibleEndpoint(
    'https://openrouter.ai/api/v1/chat/completions',
    process.env.OPENROUTER_API_KEY!.trim(),
    input,
    headers
  );
}
