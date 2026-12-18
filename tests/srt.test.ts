import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  analyzeBlockQuality,
  chunkBlocks,
  DEFAULT_REWRITE_OPTIONS,
  detectAndDecodeBytes,
  estimateCost,
  findMissingTags,
  normalizePersianText,
  parseSrt,
  serializeSrt,
  visibleLength,
  wrapSubtitleLines,
} from '../shared/srt.ts';
import { parseAndValidateRewriteResponse } from '../server/claude.ts';
import { buildChunkUserPrompt, buildSystemPrompt } from '../server/prompt.ts';
import {
  AllModelsCooldownError,
  resetModelCooldowns,
  rewriteChunkWithFailover,
} from '../server/router.ts';
import type { ModelInfo } from '../shared/types.ts';

const fixturesDir = path.resolve(process.cwd(), 'tests', 'fixtures');

/** Minimal UTF-8 -> Windows-1256 encoder for testing legacy Persian SRT detection */
function encodeWindows1256TestSample(str: string): Uint8Array {
  const map: Record<string, number> = {
    'پ': 0x81,
    'چ': 0x8d,
    'ژ': 0x8e,
    'گ': 0x90,
    'ک': 0x98,
    'ی': 0xed,
    'ا': 0xc7,
    'آ': 0xc2,
    'ب': 0xc8,
    'ت': 0xca,
    'ج': 0xcc,
    'د': 0xcf,
    'ر': 0xd1,
    'ز': 0xd2,
    'س': 0xd3,
    'ش': 0xd4,
    'ط': 0xd8,
    'ف': 0xdd,
    'ق': 0xde,
    'ل': 0xe1,
    'م': 0xe3,
    'ن': 0xe4,
    'ه': 0xe5,
    'و': 0xe6,
    '،': 0xa1,
    '؟': 0xbf,
  };
  const bytes: number[] = [];
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code < 0x80) {
      bytes.push(code);
    } else if (map[ch] !== undefined) {
      bytes.push(map[ch]);
    } else {
      bytes.push(0x3f); // '?'
    }
  }
  return new Uint8Array(bytes);
}

describe('SRT Parsing & Encoding Detection', () => {
  it('parses normal SRT fixture preserving indices, timecodes, and tags', () => {
    const raw = fs.readFileSync(path.join(fixturesDir, 'sample_normal.srt'));
    const decoded = detectAndDecodeBytes(new Uint8Array(raw));
    assert.equal(decoded.encoding, 'UTF-8');

    const parsed = parseSrt(decoded.text, decoded.encoding);
    assert.equal(parsed.blocks.length, 5);
    assert.equal(parsed.skippedCount, 0);
    assert.equal(parsed.warnings.length, 0);
    assert.equal(parsed.blocks[0].index, '1');
    assert.equal(parsed.blocks[0].timecode, '00:00:02,100 --> 00:00:05,400');
    assert.equal(parsed.blocks[0].originalText, '[موسیقی]');
    assert.equal(parsed.blocks[1].originalText, '<i>در آن شب بارانی، همه‌چیز برای همیشه تغییر کرد.</i>');
    assert.equal(parsed.blocks[4].originalText, '♪ من هنوز صدای تو را در باران می‌شنوم ♪');
  });

  it('handles UTF-8 BOM, UTF-16LE, and Windows-1256 legacy Persian SRTs', () => {
    const sample = '1\r\n00:00:01,000 --> 00:00:03,000\r\nسلام، چطوری رفیق؟\r\n';

    // UTF-8 with BOM
    const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from(sample, 'utf8')]);
    const resBom = detectAndDecodeBytes(utf8Bom);
    assert.equal(resBom.encoding, 'UTF-8 (BOM)');
    assert.equal(parseSrt(resBom.text).blocks[0].originalText, 'سلام، چطوری رفیق؟');

    // UTF-16LE with BOM
    const utf16Bytes = Buffer.from(sample, 'utf16le');
    const utf16Bom = new Uint8Array([0xff, 0xfe, ...utf16Bytes]);
    const resUtf16 = detectAndDecodeBytes(utf16Bom);
    assert.equal(resUtf16.encoding, 'UTF-16LE');
    assert.equal(parseSrt(resUtf16.text).blocks[0].originalText, 'سلام، چطوری رفیق؟');

    // Windows-1256 legacy bytes
    const winBytes = encodeWindows1256TestSample(sample);
    const resWin = detectAndDecodeBytes(winBytes);
    assert.equal(resWin.encoding, 'Windows-1256');
    const parsedWin = parseSrt(resWin.text, resWin.encoding);
    assert.equal(parsedWin.blocks.length, 1);
    const normalizedText = normalizePersianText(parsedWin.blocks[0].originalText);
    assert.ok(normalizedText.includes('سلام'));
    assert.ok(normalizedText.includes('چطوری'));
    assert.ok(normalizedText.includes('رفیق'));
  });

  it('gracefully handles empty SRT fixture', () => {
    const raw = fs.readFileSync(path.join(fixturesDir, 'sample_empty.srt'));
    const decoded = detectAndDecodeBytes(new Uint8Array(raw));
    const parsed = parseSrt(decoded.text, decoded.encoding);
    assert.equal(parsed.blocks.length, 0);
    assert.ok(parsed.warnings.length >= 1);
  });

  it('recovers valid entries and warns on malformed SRT fixture', () => {
    const raw = fs.readFileSync(path.join(fixturesDir, 'sample_malformed.srt'));
    const decoded = detectAndDecodeBytes(new Uint8Array(raw));
    const parsed = parseSrt(decoded.text, decoded.encoding);

    // 3 valid blocks recovered: #1, recovered missing-index block, #5
    assert.equal(parsed.blocks.length, 3);
    assert.equal(parsed.skippedCount, 2); // missing timecode + empty block
    assert.ok(parsed.warnings.length >= 3);
    assert.equal(parsed.blocks[0].index, '1');
    assert.equal(parsed.blocks[2].index, '5');
  });

  it('handles large SRT file (500 blocks) cleanly with chunking & exact round-trip', () => {
    const lines: string[] = [];
    for (let i = 1; i <= 500; i++) {
      const sec = String(i % 60).padStart(2, '0');
      const min = String(Math.floor(i / 60) % 60).padStart(2, '0');
      const nextSec = String((i + 2) % 60).padStart(2, '0');
      const nextMin = String(Math.floor((i + 2) / 60) % 60).padStart(2, '0');
      lines.push(
        `${i}\n00:${min}:${sec},120 --> 00:${nextMin}:${nextSec},850\nآیا تو می‌توانی باور کنی که شماره ${i} درست است؟`
      );
    }
    const largeSrt = lines.join('\n\n') + '\n';
    const parsed = parseSrt(largeSrt, 'UTF-8');
    assert.equal(parsed.blocks.length, 500);

    const chunks = chunkBlocks(parsed.blocks, 25, 5);
    assert.equal(chunks.length, 20);
    // Verify context windows never pollute target counts
    assert.equal(chunks[0].contextBefore.length, 0);
    assert.equal(chunks[0].contextAfter.length, 5);
    assert.equal(chunks[1].contextBefore.length, 5);
    assert.equal(chunks[19].contextAfter.length, 0);

    // Verify NEVER contains block numbers or timecodes in chunk payload or prompt
    const chunkPrompt = buildChunkUserPrompt({
      targetTexts: chunks[5].targetTexts,
      contextBefore: chunks[5].contextBefore,
      contextAfter: chunks[5].contextAfter,
    });
    assert.equal(chunkPrompt.includes('-->'), false);

    // Simulate rewriting and serialize back — every index & timecode must remain identical
    const updated = parsed.blocks.map((b) => ({
      ...b,
      rewrittenText: `بازنویسی شماره‌ی ${b.index}`,
    }));
    const serialized = serializeSrt(updated, { lineEnding: '\n' });
    const reparsed = parseSrt(serialized, 'UTF-8');
    assert.equal(reparsed.blocks.length, 500);
    for (let i = 0; i < 500; i++) {
      assert.equal(reparsed.blocks[i].index, parsed.blocks[i].index);
      assert.equal(reparsed.blocks[i].timecode, parsed.blocks[i].timecode);
    }
  });
});

describe('Persian Formatting, Tag Preservation & Cost Estimation', () => {
  it('normalizes Arabic letters and Persian half-spaces without breaking tags', () => {
    const input = '<i>من مي خواهم كتاب ها و ميزهاي كوچك ترين خانه را ببينم.</i>';
    const normalized = normalizePersianText(input);
    assert.equal(normalized.startsWith('<i>'), true);
    assert.equal(normalized.endsWith('</i>'), true);
    assert.equal(normalized.includes('می\u200cخواهم'), true);
    assert.equal(normalized.includes('کتاب\u200cها'), true);
    assert.equal(normalized.includes('کوچک\u200cترین'), true);
    assert.equal(normalized.includes('ي'), false);
    assert.equal(normalized.includes('ك'), false);
  });

  it('wraps long single-line Persian subtitles into 2 balanced lines under 42 chars', () => {
    const longLine =
      'اگر تا قبل از طلوع خورشید به ایستگاه نرسیم همه‌ی کارهای ما به هدر خواهد رفت.';
    const wrapped = wrapSubtitleLines(longLine, 42, 2);
    const lines = wrapped.split('\n');
    assert.equal(lines.length, 2);
    assert.ok(visibleLength(lines[0]) <= 42, `line1 too long: ${visibleLength(lines[0])}`);
    assert.ok(visibleLength(lines[1]) <= 42, `line2 too long: ${visibleLength(lines[1])}`);
  });

  it('detects missing formatting tags and musical markers', () => {
    const original = '<i>♪ سلام دنیا ♪</i>';
    assert.deepEqual(findMissingTags(original, '<i>♪ درود دنیا ♪</i>'), []);
    const missing = findMissingTags(original, 'درود دنیا');
    assert.ok(missing.includes('<i>'));
    assert.ok(missing.includes('</i>'));
    assert.ok(missing.includes('♪'));

    const quality = analyzeBlockQuality(original, 'درود دنیا', 42, 2);
    assert.ok(quality.issues.some((i) => i.type === 'missing_tag'));
  });

  it('validates strict JSON and exact line counts for Claude responses', () => {
    const valid = parseAndValidateRewriteResponse('{"lines":["سلام","خداحافظ"]}', 2);
    assert.deepEqual(valid, ['سلام', 'خداحافظ']);

    const fenced = parseAndValidateRewriteResponse(
      '```json\n{"lines":["خط اول","خط دوم"]}\n```',
      2
    );
    assert.deepEqual(fenced, ['خط اول', 'خط دوم']);

    assert.throws(
      () => parseAndValidateRewriteResponse('{"lines":["فقط یک خط"]}', 2),
      /برابر نیست/
    );
    assert.throws(
      () => parseAndValidateRewriteResponse('این اصلاً JSON نیست', 2),
      /JSON/
    );
  });

  it('generates realistic cost estimates and rich system prompt', () => {
    const raw = fs.readFileSync(path.join(fixturesDir, 'sample_normal.srt'), 'utf8');
    const parsed = parseSrt(raw, 'UTF-8');
    const estimate = estimateCost(parsed.blocks, DEFAULT_REWRITE_OPTIONS, 'claude-sonnet-5-5');
    assert.equal(estimate.totalBlocks, 5);
    assert.equal(estimate.totalChunks, 1);
    assert.ok(estimate.estimatedInputTokens > 500);
    assert.ok(estimate.estimatedOutputTokens > 10);
    assert.ok(estimate.estimatedTotalCostUsd > 0);

    const sysPrompt = buildSystemPrompt({
      ...DEFAULT_REWRITE_OPTIONS,
      movieTitle: 'شب بارانی',
      characters: 'علی: آرام',
    });
    assert.ok(sysPrompt.includes('شب بارانی'));
    assert.ok(sysPrompt.includes('علی: آرام'));
    assert.ok(sysPrompt.includes('JSON'));

    // Free model mode must show zero cost
    const freeEstimate = estimateCost(parsed.blocks, DEFAULT_REWRITE_OPTIONS, 'auto');
    assert.equal(freeEstimate.isFree, true);
    assert.equal(freeEstimate.estimatedTotalCostUsd, 0);
  });
});

describe('Multi-Model Automatic Failover & Cooldown Router', () => {
  const testModels: ModelInfo[] = [
    {
      id: 'mock-free-1',
      name: 'Free Model 1',
      provider: 'gemini',
      providerLabel: 'Gemini',
      subtitle: 'test',
      inputPricePerMTok: 0,
      outputPricePerMTok: 0,
      isFree: true,
      tier: 'quality',
    },
    {
      id: 'mock-free-2',
      name: 'Free Model 2',
      provider: 'groq',
      providerLabel: 'Groq',
      subtitle: 'test',
      inputPricePerMTok: 0,
      outputPricePerMTok: 0,
      isFree: true,
      tier: 'fast',
    },
    {
      id: 'mock-free-3',
      name: 'Free Model 3',
      provider: 'openrouter',
      providerLabel: 'OpenRouter',
      subtitle: 'test',
      inputPricePerMTok: 0,
      outputPricePerMTok: 0,
      isFree: true,
      tier: 'quality',
    },
  ];

  it('seamlessly fails over from timeout (504) -> rate limit (429) -> healthy model', async () => {
    resetModelCooldowns();
    const called: string[] = [];

    const result = await rewriteChunkWithFailover({
      targetTexts: ['سلام خوبی؟', 'بیا بریم خونه'],
      contextBefore: [],
      contextAfter: [],
      options: DEFAULT_REWRITE_OPTIONS,
      modelId: 'auto',
      _testModels: testModels,
      _testInvoker: async (model) => {
        called.push(model.id);
        if (model.id === 'mock-free-1') {
          const err = new Error('timeout');
          (err as Error & { status?: number }).status = 504;
          throw err;
        }
        if (model.id === 'mock-free-2') {
          const err = new Error('rate_limit');
          (err as Error & { status?: number }).status = 429;
          throw err;
        }
        return {
          rawText: JSON.stringify({ lines: ['سلام، چطوری؟', 'بیا بریم خونه'] }),
          inputTokens: 120,
          outputTokens: 40,
        };
      },
    });

    assert.deepEqual(called, ['mock-free-1', 'mock-free-2', 'mock-free-3']);
    assert.equal(result.modelUsed, 'mock-free-3');
    assert.equal(result.isFreeUsed, true);
    assert.equal(result.lines.length, 2);
    assert.equal(result.failoverEvents.length, 2);
    assert.equal(result.failoverEvents[0].fromModel, 'Free Model 1');
    assert.equal(result.failoverEvents[1].toModel, 'Free Model 3');

    // Subsequent chunk skips cooling-down models 1 & 2 and goes directly to model 3
    const nextCalls: string[] = [];
    const nextRes = await rewriteChunkWithFailover({
      targetTexts: ['باشه حله'],
      contextBefore: [],
      contextAfter: [],
      options: DEFAULT_REWRITE_OPTIONS,
      modelId: 'auto',
      _testModels: testModels,
      _testInvoker: async (model) => {
        nextCalls.push(model.id);
        return {
          rawText: JSON.stringify({ lines: ['باشه، قبوله'] }),
          inputTokens: 50,
          outputTokens: 15,
        };
      },
    });
    assert.deepEqual(nextCalls, ['mock-free-3']);
    assert.equal(nextRes.modelUsed, 'mock-free-3');
  });

  it('switches to next model when first model keeps returning mismatched line counts', async () => {
    resetModelCooldowns();
    const result = await rewriteChunkWithFailover({
      targetTexts: ['خط یک', 'خط دو'],
      contextBefore: [],
      contextAfter: [],
      options: DEFAULT_REWRITE_OPTIONS,
      modelId: 'auto',
      _testModels: testModels,
      _testInvoker: async (model) => {
        if (model.id === 'mock-free-1') {
          return {
            rawText: JSON.stringify({ lines: ['فقط یک خط'] }),
            inputTokens: 30,
            outputTokens: 10,
          };
        }
        return {
          rawText: JSON.stringify({ lines: ['اول', 'دوم'] }),
          inputTokens: 35,
          outputTokens: 12,
        };
      },
    });

    assert.equal(result.modelUsed, 'mock-free-2');
    assert.deepEqual(result.lines, ['اول', 'دوم']);
    assert.equal(result.failoverEvents.length, 1);
  });

  it('reports AllModelsCooldownError with retryAfterMs when all models hit rate limits', async () => {
    resetModelCooldowns();
    await assert.rejects(
      () =>
        rewriteChunkWithFailover({
          targetTexts: ['سلام'],
          contextBefore: [],
          contextAfter: [],
          options: DEFAULT_REWRITE_OPTIONS,
          modelId: 'auto',
          _testModels: testModels,
          _testInvoker: async () => {
            const err = new Error('rate_limit');
            (err as Error & { status?: number; retryAfterSeconds?: number }).status = 429;
            (err as Error & { retryAfterSeconds?: number }).retryAfterSeconds = 20;
            throw err;
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof AllModelsCooldownError);
        assert.ok(err.retryAfterMs >= 5000);
        return true;
      }
    );
  });
});

