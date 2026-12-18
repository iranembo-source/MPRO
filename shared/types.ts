export type ToneOption = 'colloquial' | 'formal';

export type ProviderId = 'gemini' | 'groq' | 'openrouter' | 'anthropic';

export type DetectedEncoding =
  | 'UTF-8'
  | 'UTF-8 (BOM)'
  | 'UTF-16LE'
  | 'UTF-16BE'
  | 'Windows-1256';

export type BlockStatus = 'pending' | 'processing' | 'rewritten' | 'edited' | 'error';

export type QualityIssueType =
  | 'too_many_lines'
  | 'too_long_line'
  | 'missing_tag'
  | 'empty_output';

export interface QualityIssue {
  type: QualityIssueType;
  message: string;
}

export interface SubtitleBlock {
  /** Immutable original sequential slot (0-based internal id) */
  id: number;
  /** Immutable original SRT block number (verbatim string, never sent to AI) */
  index: string;
  /** Immutable original SRT timecode line (verbatim string, never sent to AI) */
  timecode: string;
  /** Original decoded subtitle text */
  originalText: string;
  /** AI-rewritten text (before manual user override) */
  aiText?: string;
  /** Current effective rewritten text (equals aiText or manual edit) */
  rewrittenText?: string;
  /** Model display name or ID that produced aiText */
  modelUsed?: string;
  /** Current processing status */
  status: BlockStatus;
  /** Optional Persian error message for this block */
  error?: string;
  /** Tags/markers missing compared to original text */
  missingTags?: string[];
  /** Number of lines exceeding max or char warnings */
  issues?: QualityIssue[];
}

export interface ParseWarning {
  line: number;
  message: string;
  rawSnippet?: string;
}

export interface ParsedSrtResult {
  blocks: SubtitleBlock[];
  encoding: DetectedEncoding;
  warnings: ParseWarning[];
  skippedCount: number;
  totalRawBlocks: number;
  lineEnding: '\r\n' | '\n';
}

export interface RewriteOptions {
  movieTitle: string;
  genre: string;
  tone: ToneOption;
  summary: string;
  characters: string;
  chunkSize: number;
  contextWindow: number;
  maxLineLength: number;
  maxLines: number;
  autoWrap: boolean;
  normalizeHalfSpace: boolean;
  autoFailover: boolean;
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: ProviderId;
  providerLabel: string;
  subtitle: string;
  inputPricePerMTok: number;
  outputPricePerMTok: number;
  isFree: boolean;
  tier: 'quality' | 'fast';
}

export interface ModelRuntimeStatus extends ModelInfo {
  configured: boolean;
  status: 'ready' | 'cooldown' | 'unconfigured';
  cooldownSecondsRemaining: number;
  lastError?: string;
}

export interface CostEstimate {
  modelId: string;
  modelName: string;
  isFree: boolean;
  totalBlocks: number;
  totalChunks: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedInputCostUsd: number;
  estimatedOutputCostUsd: number;
  estimatedTotalCostUsd: number;
}

/** Strict AI payload: contains ONLY dialogue text — NEVER block numbers or timecodes */
export interface TextChunk {
  chunkIndex: number;
  startBlockId: number;
  endBlockId: number;
  targetIds: number[];
  targetTexts: string[];
  contextBefore: string[];
  contextAfter: string[];
}

export interface FailoverEvent {
  fromModel: string;
  toModel: string;
  reason: string;
}

export interface RewriteChunkRequest {
  targetTexts: string[];
  contextBefore: string[];
  contextAfter: string[];
  options: RewriteOptions;
  modelId?: string;
}

export interface RewriteChunkResponse {
  lines: string[];
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  attempts: number;
  modelUsed: string;
  modelName: string;
  providerUsed: ProviderId;
  isFreeUsed: boolean;
  failoverEvents: FailoverEvent[];
  warnings: string[];
}

export interface HealthResponse {
  configured: boolean;
  configuredFreeCount: number;
  defaultModel: string;
  models: ModelRuntimeStatus[];
}

export interface SavedJobState {
  version: 1;
  fileName: string;
  fileSize: number;
  encoding: DetectedEncoding;
  lineEnding: '\r\n' | '\n';
  parseWarnings: ParseWarning[];
  skippedCount: number;
  blocks: SubtitleBlock[];
  options: RewriteOptions;
  selectedModelId: string;
  actualInputTokens: number;
  actualOutputTokens: number;
  actualCostUsd: number;
  lastSavedAt: string;
}
