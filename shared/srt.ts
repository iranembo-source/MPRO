import { getModelInfo } from './models.ts';
import type {
  CostEstimate,
  DetectedEncoding,
  ParsedSrtResult,
  ParseWarning,
  QualityIssue,
  RewriteOptions,
  SubtitleBlock,
  TextChunk,
} from './types.ts';

/** Standard SRT timecode line: 00:01:23,456 --> 00:01:26,789 (also accepts dot millis defensively) */
const TIMECODE_REGEX =
  /^\s*\d{1,2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{3}(?:\s+.*)?$/;

/** Valid SRT formatting/control tags & cues that must be preserved verbatim */
const TAG_OR_MARKER_REGEX =
  /(<\/?(?:i|b|u|s|font|em|strong)(?:\s+[^>]*)?>|\{\\[^}]+\}|\[[^\]\n]{1,40}\]|\([^)\n]{1,40}\)|[♪♫]+)/gi;

/** Pure formatting tags (no visible width) */
const INLINE_HTML_OR_ASS_TAG_REGEX =
  /(<\/?(?:i|b|u|s|font|em|strong)(?:\s+[^>]*)?>|\{\\[^}]+\})/gi;

export const DEFAULT_REWRITE_OPTIONS: RewriteOptions = {
  movieTitle: '',
  genre: 'درام',
  tone: 'colloquial',
  summary: '',
  characters: '',
  chunkSize: 25,
  contextWindow: 5,
  maxLineLength: 42,
  maxLines: 2,
  autoWrap: true,
  normalizeHalfSpace: true,
  autoFailover: true,
};

export const GENRE_OPTIONS = [
  'درام',
  'کمدی',
  'اکشن و هیجان‌انگیز',
  'علمی‌تخیلی و فانتزی',
  'جنایی و معمایی',
  'عاشقانه',
  'ترسناک',
  'مستند',
  'انیمیشن و خانوادگی',
  'تاریخی و بیوگرافی',
];

/**
 * Detect encoding of raw file bytes and decode into a JS string.
 * Supports UTF-8 (with/without BOM), UTF-16LE, UTF-16BE, and Windows-1256 (legacy Persian/Arabic SRT).
 */
export function detectAndDecodeBytes(bytes: Uint8Array): {
  text: string;
  encoding: DetectedEncoding;
} {
  if (bytes.length === 0) {
    return { text: '', encoding: 'UTF-8' };
  }

  // 1. Check BOM headers first
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const decoder = new TextDecoder('utf-8', { fatal: false });
    return { text: decoder.decode(bytes.subarray(3)), encoding: 'UTF-8 (BOM)' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    const decoder = new TextDecoder('utf-16le', { fatal: false });
    return { text: decoder.decode(bytes.subarray(2)), encoding: 'UTF-16LE' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const decoder = new TextDecoder('utf-16be', { fatal: false });
    return { text: decoder.decode(bytes.subarray(2)), encoding: 'UTF-16BE' };
  }

  // 2. Heuristic for BOM-less UTF-16 (high proportion of zero bytes in even or odd positions)
  const sampleLen = Math.min(bytes.length, 4096);
  if (sampleLen >= 8) {
    let evenZeros = 0;
    let oddZeros = 0;
    const pairs = Math.floor(sampleLen / 2);
    for (let i = 0; i < pairs; i++) {
      if (bytes[i * 2] === 0) evenZeros++;
      if (bytes[i * 2 + 1] === 0) oddZeros++;
    }
    if (oddZeros / pairs > 0.3 && evenZeros / pairs < 0.1) {
      return {
        text: new TextDecoder('utf-16le', { fatal: false }).decode(bytes),
        encoding: 'UTF-16LE',
      };
    }
    if (evenZeros / pairs > 0.3 && oddZeros / pairs < 0.1) {
      return {
        text: new TextDecoder('utf-16be', { fatal: false }).decode(bytes),
        encoding: 'UTF-16BE',
      };
    }
  }

  // 3. Strict UTF-8 check
  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
    return { text: strictUtf8.decode(bytes), encoding: 'UTF-8' };
  } catch {
    // Not valid UTF-8 — legacy Persian/Arabic SRT files are almost always Windows-1256
  }

  // 4. Decode as Windows-1256 (supported natively in browsers and Node 20+ ICU)
  try {
    const win1256 = new TextDecoder('windows-1256', { fatal: false });
    return { text: win1256.decode(bytes), encoding: 'Windows-1256' };
  } catch {
    // Fallback if runtime lacks windows-1256 table
    return {
      text: decodeWindows1256Fallback(bytes),
      encoding: 'Windows-1256',
    };
  }
}

/** Minimal fallback table for Windows-1256 high bytes (0x80–0xFF) if host ICU lacks it */
function decodeWindows1256Fallback(bytes: Uint8Array): string {
  const table: Record<number, string> = {
    0x81: 'پ',
    0x8d: 'چ',
    0x8e: 'ژ',
    0x90: 'گ',
    0x98: 'ک',
    0x9d: '\u200c',
    0x9f: 'ں',
    0xa1: '،',
    0xba: '؛',
    0xbf: '؟',
    0xc1: 'ء',
    0xc2: 'آ',
    0xc3: 'أ',
    0xc4: 'ؤ',
    0xc5: 'إ',
    0xc6: 'ئ',
    0xc7: 'ا',
    0xc8: 'ب',
    0xc9: 'ة',
    0xca: 'ت',
    0xcb: 'ث',
    0xcc: 'ج',
    0xcd: 'ح',
    0xce: 'خ',
    0xcf: 'د',
    0xd0: 'ذ',
    0xd1: 'ر',
    0xd2: 'ز',
    0xd3: 'س',
    0xd4: 'ش',
    0xd5: 'ص',
    0xd6: 'ض',
    0xd8: 'ط',
    0xd9: 'ظ',
    0xda: 'ع',
    0xdb: 'غ',
    0xdc: 'ـ',
    0xdd: 'ف',
    0xde: 'ق',
    0xdf: 'ک',
    0xe1: 'ل',
    0xe3: 'م',
    0xe4: 'ن',
    0xe5: 'ه',
    0xe6: 'و',
    0xec: 'ی',
    0xed: 'ی',
  };
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b < 0x80) {
      out += String.fromCharCode(b);
    } else {
      out += table[b] ?? String.fromCharCode(b);
    }
  }
  return out;
}

/**
 * Parse an SRT string strictly preserving original block index and timecode verbatim.
 * Resilient to malformed entries (reports them in `warnings` instead of crashing).
 */
export function parseSrt(
  rawContent: string,
  encoding: DetectedEncoding = 'UTF-8'
): ParsedSrtResult {
  const warnings: ParseWarning[] = [];
  if (!rawContent || rawContent.trim().length === 0) {
    return {
      blocks: [],
      encoding,
      warnings: [{ line: 1, message: 'فایل زیرنویس خالی است.' }],
      skippedCount: 0,
      totalRawBlocks: 0,
      lineEnding: '\r\n',
    };
  }

  const lineEnding: '\r\n' | '\n' = rawContent.includes('\r\n') ? '\r\n' : '\n';
  // Strip any leading BOM and normalize line endings internally for parsing
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  const blocks: SubtitleBlock[] = [];
  let skippedCount = 0;
  let totalRawBlocks = 0;

  let i = 0;
  while (i < lines.length) {
    // Skip blank lines between blocks
    while (i < lines.length && lines[i].trim() === '') {
      i++;
    }
    if (i >= lines.length) break;

    const startLineNum = i + 1;
    const rawChunkLines: string[] = [];
    while (i < lines.length && lines[i].trim() !== '') {
      rawChunkLines.push(lines[i]);
      i++;
    }

    totalRawBlocks++;

    // Case A: First line is index number, second line is timecode
    let indexLine: string | null = null;
    let timecodeLine: string | null = null;
    let textLines: string[] = [];

    if (rawChunkLines.length >= 2 && TIMECODE_REGEX.test(rawChunkLines[1])) {
      indexLine = rawChunkLines[0].trim();
      timecodeLine = rawChunkLines[1].trim();
      textLines = rawChunkLines.slice(2);
      if (!/^\d+$/.test(indexLine)) {
        warnings.push({
          line: startLineNum,
          message: `شماره‌ی بلوک در خط ${startLineNum} غیرمعمول است («${indexLine}») اما حفظ شد.`,
          rawSnippet: rawChunkLines[0],
        });
      }
    } else if (TIMECODE_REGEX.test(rawChunkLines[0])) {
      // Missing index line — assign sequential fallback index and warn
      indexLine = String(blocks.length + 1);
      timecodeLine = rawChunkLines[0].trim();
      textLines = rawChunkLines.slice(1);
      warnings.push({
        line: startLineNum,
        message: `بلوک در خط ${startLineNum} شماره‌ی بلوک نداشت و با شماره‌ی ${indexLine} بازیابی شد.`,
        rawSnippet: rawChunkLines[0],
      });
    } else {
      // Completely malformed chunk (missing valid timecode)
      skippedCount++;
      warnings.push({
        line: startLineNum,
        message: `بلوک نامعتبر در خط ${startLineNum} به دلیل نداشتن تایم‌کد استاندارد نادیده گرفته شد.`,
        rawSnippet: rawChunkLines[0]?.slice(0, 60),
      });
      continue;
    }

    const originalText = textLines.join('\n').trim();
    if (!originalText) {
      skippedCount++;
      warnings.push({
        line: startLineNum,
        message: `بلوک شماره ${indexLine} (خط ${startLineNum}) متن خالی داشت و نادیده گرفته شد.`,
        rawSnippet: timecodeLine,
      });
      continue;
    }

    blocks.push({
      id: blocks.length,
      index: indexLine,
      timecode: timecodeLine,
      originalText,
      status: 'pending',
    });
  }

  return {
    blocks,
    encoding,
    warnings,
    skippedCount,
    totalRawBlocks,
    lineEnding,
  };
}

/**
 * Reassemble final SRT file in UTF-8.
 * Strictly preserves every original `index` and `timecode` verbatim.
 */
export function serializeSrt(
  blocks: SubtitleBlock[],
  options?: { lineEnding?: '\r\n' | '\n'; includeBom?: boolean }
): string {
  const eol = options?.lineEnding ?? '\r\n';
  const bom = options?.includeBom ? '\uFEFF' : '';

  const serializedBlocks = blocks.map((block) => {
    const finalText = (block.rewrittenText ?? block.originalText)
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .join(eol);

    return `${block.index}${eol}${block.timecode}${eol}${finalText}`;
  });

  return bom + serializedBlocks.join(`${eol}${eol}`) + (serializedBlocks.length > 0 ? eol : '');
}

/**
 * Split blocks into chunks containing ONLY dialogue text + contextBefore/contextAfter.
 * Block numbers and timecodes are NEVER included in the output payload.
 */
export function chunkBlocks(
  blocks: SubtitleBlock[],
  chunkSize: number,
  contextWindow: number
): TextChunk[] {
  const safeChunkSize = Math.max(1, Math.min(80, Math.floor(chunkSize)));
  const safeContext = Math.max(0, Math.min(15, Math.floor(contextWindow)));
  const chunks: TextChunk[] = [];

  for (let start = 0; start < blocks.length; start += safeChunkSize) {
    const end = Math.min(blocks.length, start + safeChunkSize);
    const targetSlice = blocks.slice(start, end);
    const beforeSlice = blocks.slice(Math.max(0, start - safeContext), start);
    const afterSlice = blocks.slice(end, Math.min(blocks.length, end + safeContext));

    chunks.push({
      chunkIndex: chunks.length,
      startBlockId: targetSlice[0].id,
      endBlockId: targetSlice[targetSlice.length - 1].id,
      targetIds: targetSlice.map((b) => b.id),
      targetTexts: targetSlice.map((b) => b.originalText),
      contextBefore: beforeSlice.map((b) => b.rewrittenText ?? b.originalText),
      contextAfter: afterSlice.map((b) => b.originalText),
    });
  }

  return chunks;
}

/**
 * Extract formatting tags and special subtitle markers from text.
 */
export function extractTagsAndMarkers(text: string): string[] {
  const matches = text.match(TAG_OR_MARKER_REGEX);
  if (!matches) return [];
  return matches.map((m) => m.trim());
}

/**
 * Check which tags/markers from original text are missing in the rewritten text.
 * Compares multiplicities for exact preservation (e.g. two <i> tags or ♪ markers).
 */
export function findMissingTags(originalText: string, rewrittenText: string): string[] {
  const originalTokens = extractTagsAndMarkers(originalText);
  if (originalTokens.length === 0) return [];

  const rewrittenTokens = extractTagsAndMarkers(rewrittenText).map((t) => t.toLowerCase());
  const pool = new Map<string, number>();
  for (const token of rewrittenTokens) {
    pool.set(token, (pool.get(token) ?? 0) + 1);
  }

  const missing: string[] = [];
  for (const token of originalTokens) {
    const key = token.toLowerCase();
    const count = pool.get(key) ?? 0;
    if (count > 0) {
      pool.set(key, count - 1);
    } else {
      // Allow Persian equivalents of bracketed audio tags like [music] -> [موسیقی] if bracket exists
      if (/^\[.+\]$/.test(token) && rewrittenText.includes('[') && rewrittenText.includes(']')) {
        continue;
      }
      if (/^\(.+\)$/.test(token) && rewrittenText.includes('(') && rewrittenText.includes(')')) {
        continue;
      }
      missing.push(token);
    }
  }

  return missing;
}

/** Measure visible character length excluding HTML/ASS formatting tags and zero-width characters */
export function visibleLength(line: string): number {
  return line
    .replace(INLINE_HTML_OR_ASS_TAG_REGEX, '')
    .replace(/\u200c/g, '')
    .replace(/\u200f|\u200e/g, '')
    .trim().length;
}

/**
 * Normalize common Persian typography rules (Arabic letter cleanup + ZWNJ / نیم‌فاصله).
 */
export function normalizePersianText(text: string): string {
  if (!text) return text;

  // Protect HTML/ASS tags from accidental edits
  const placeholders: string[] = [];
  let result = text.replace(INLINE_HTML_OR_ASS_TAG_REGEX, (match) => {
    placeholders.push(match);
    return `\uE000${placeholders.length - 1}\uE001`;
  });

  // Arabic -> Persian characters
  result = result
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ى/g, 'ی')
    .replace(/ة/g, 'ه');

  // Fix spaces after "می" / "نمی" prefix before verbs
  result = result.replace(/(^|[\s\u200c([«\-–—])((?:ن)?می)\s+(?=[آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی])/g, '$1$2\u200c');

  // Fix plural / comparative suffixes preceded by space (های، هام، تر، ترین)
  result = result.replace(
    /([ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی])\s+(های(?:م|ت|ش|مان|تان|شان)?|ها(?:م|ت|ش|مان|تان|شان|یی|ی)?|تر(?:ین)?)(?=[\s.,!?؟،؛:»)\]…—–-]|$)/g,
    '$1\u200c$2'
  );

  // Restore protected tags
  result = result.replace(/\uE000(\d+)\uE001/g, (_, idx) => placeholders[Number(idx)] ?? '');

  // Clean duplicate spaces on each line without collapsing intentional newlines
  result = result
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n');

  return result;
}

/**
 * Smart Persian-aware subtitle line wrapper.
 * Aims for at most `maxLines` (default 2) and ~`maxLineLength` (default 42) visible chars per line.
 * Preserves dialogue speaker dashes and balances line lengths nicely.
 */
export function wrapSubtitleLines(
  text: string,
  maxLineLength = 42,
  maxLines = 2
): string {
  const cleaned = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (cleaned.length === 0) return '';

  // Keep multi-speaker dialogue lines (lines starting with `-` or `–`) separate
  const hasDialogueDashes =
    cleaned.length >= 2 && cleaned.every((l) => /^[-–—]\s*/.test(l));
  if (hasDialogueDashes) {
    return cleaned.slice(0, Math.max(maxLines, cleaned.length)).join('\n');
  }

  // Extract outer full-block italic wrapper if present (e.g. <i>...</i>)
  let prefixTag = '';
  let suffixTag = '';
  let joined = cleaned.join(' ');
  const outerTagMatch = joined.match(/^(<i>)([\s\S]*)(<\/i>)$/i);
  if (outerTagMatch && !outerTagMatch[2].includes('<i>') && !outerTagMatch[2].includes('</i>')) {
    prefixTag = outerTagMatch[1];
    joined = outerTagMatch[2].trim();
    suffixTag = outerTagMatch[3];
  }

  const assPrefixMatch = joined.match(/^(\{\\[^}]+\})\s*([\s\S]*)$/);
  if (assPrefixMatch) {
    prefixTag = assPrefixMatch[1] + prefixTag;
    joined = assPrefixMatch[2].trim();
  }

  // Already fits cleanly in 1 line
  if (visibleLength(joined) <= maxLineLength) {
    return `${prefixTag}${joined}${suffixTag}`;
  }

  // If original had explicit 2 lines that are both within limits, keep them as-is
  if (
    cleaned.length === 2 &&
    cleaned.every((line) => visibleLength(line) <= maxLineLength)
  ) {
    return cleaned.join('\n');
  }

  // For maxLines === 2, find the most balanced natural break point near the middle
  const words = joined.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return `${prefixTag}${joined}${suffixTag}`;
  }

  if (maxLines === 2) {
    const totalLen = visibleLength(joined);
    let bestIndex = Math.floor(words.length / 2);
    let bestScore = Infinity;

    for (let i = 1; i < words.length; i++) {
      const first = words.slice(0, i).join(' ');
      const second = words.slice(i).join(' ');
      const len1 = visibleLength(first);
      const len2 = visibleLength(second);

      // Strong penalty if either line exceeds maxLineLength
      const overflowPenalty =
        (len1 > maxLineLength ? (len1 - maxLineLength) * 10 : 0) +
        (len2 > maxLineLength ? (len2 - maxLineLength) * 10 : 0);

      // Slight preference for breaking after Persian punctuation
      const endsWithPunctuation = /[،,.!?؟؛:…]$/.test(words[i - 1]) ? -6 : 0;

      // Avoid stranding tiny single words on bottom or leaving unclosed <i> inside line
      const orphanPenalty = len1 < 8 || len2 < 6 ? 12 : 0;
      const balancePenalty = Math.abs(len1 - len2);

      // Prefer slightly shorter top line or balanced lines (in RTL Persian bottom-heavy feels natural)
      const score = overflowPenalty + balancePenalty + orphanPenalty + endsWithPunctuation + (totalLen > maxLineLength * 2 ? 0 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }

    const line1 = words.slice(0, bestIndex).join(' ');
    const line2 = words.slice(bestIndex).join(' ');
    return `${prefixTag}${line1}\n${line2}${suffixTag}`;
  }

  // Generic greedy fallback for maxLines > 2
  const wrapped: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && visibleLength(candidate) > maxLineLength && wrapped.length < maxLines - 1) {
      wrapped.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) wrapped.push(current);
  return `${prefixTag}${wrapped.join('\n')}${suffixTag}`;
}

/**
 * Analyze a rewritten subtitle block for formatting or tag-preservation issues.
 */
export function analyzeBlockQuality(
  originalText: string,
  rewrittenText: string,
  maxLineLength = 42,
  maxLines = 2
): { issues: QualityIssue[]; missingTags: string[] } {
  const issues: QualityIssue[] = [];
  const trimmed = (rewrittenText ?? '').trim();

  if (!trimmed) {
    issues.push({
      type: 'empty_output',
      message: 'متن بازنویسی‌شده خالی است.',
    });
    return { issues, missingTags: extractTagsAndMarkers(originalText) };
  }

  const lines = trimmed.split('\n');
  if (lines.length > maxLines) {
    issues.push({
      type: 'too_many_lines',
      message: `تعداد خطوط ${lines.length} است (حداکثر پیشنهادی ${maxLines} خط).`,
    });
  }

  const longest = lines.reduce((max, line) => Math.max(max, visibleLength(line)), 0);
  if (longest > maxLineLength) {
    issues.push({
      type: 'too_long_line',
      message: `طولانی‌ترین خط ${longest} کاراکتر دارد (پیشنهاد: حداکثر ${maxLineLength}).`,
    });
  }

  const missingTags = findMissingTags(originalText, trimmed);
  if (missingTags.length > 0) {
    issues.push({
      type: 'missing_tag',
      message: `تگ یا علامت حفظ نشده: ${missingTags.join(' ، ')}`,
    });
  }

  return { issues, missingTags };
}

/**
 * Rough, honest token estimator for Persian + JSON content.
 * Persian characters typically tokenize at ~1.5–2.2 characters per token in Claude models.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let persianChars = 0;
  let otherChars = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x0600 && code <= 0x06ff) {
      persianChars++;
    } else {
      otherChars++;
    }
  }
  return Math.ceil(persianChars / 1.7 + otherChars / 3.8);
}

/**
 * Estimate API token usage and USD cost BEFORE starting a rewrite job.
 */
export function estimateCost(
  blocks: SubtitleBlock[],
  options: RewriteOptions,
  modelId?: string
): CostEstimate {
  const model = getModelInfo(modelId);
  const chunks = chunkBlocks(blocks, options.chunkSize, options.contextWindow);

  // Base system prompt overhead (~750 tokens) + movie metadata + glossary
  const metaText = [
    options.movieTitle,
    options.genre,
    options.summary,
    options.characters,
  ]
    .filter(Boolean)
    .join('\n');
  const systemTokensPerChunk = 780 + estimateTokens(metaText);

  let estimatedInputTokens = 0;
  let estimatedOutputTokens = 0;

  for (const chunk of chunks) {
    const targetTextJoined = chunk.targetTexts.join('\n');
    const contextTextJoined = [...chunk.contextBefore, ...chunk.contextAfter].join('\n');
    const targetTokens = estimateTokens(targetTextJoined);
    const contextTokens = estimateTokens(contextTextJoined);
    // JSON envelope overhead per chunk
    const jsonOverheadInput = chunk.targetTexts.length * 6 + 60;
    const jsonOverheadOutput = chunk.targetTexts.length * 6 + 30;

    estimatedInputTokens += systemTokensPerChunk + targetTokens + contextTokens + jsonOverheadInput;
    // Persian natural rewrite is typically ~90%-115% length of machine-translated input
    estimatedOutputTokens += Math.ceil(targetTokens * 1.05) + jsonOverheadOutput;
  }

  const estimatedInputCostUsd = (estimatedInputTokens / 1_000_000) * model.inputPricePerMTok;
  const estimatedOutputCostUsd = (estimatedOutputTokens / 1_000_000) * model.outputPricePerMTok;
  const estimatedTotalCostUsd = estimatedInputCostUsd + estimatedOutputCostUsd;

  return {
    modelId: model.id,
    modelName: model.name,
    isFree: model.isFree,
    totalBlocks: blocks.length,
    totalChunks: chunks.length,
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedInputCostUsd,
    estimatedOutputCostUsd,
    estimatedTotalCostUsd,
  };
}

/** Format USD cost for display to everyday users */
export function formatUsd(amount: number): string {
  if (amount <= 0) return '$0.00';
  if (amount < 0.001) return '< $0.001';
  if (amount < 0.01) return `$${amount.toFixed(4)}`;
  if (amount < 1) return `$${amount.toFixed(3)}`;
  return `$${amount.toFixed(2)}`;
}
