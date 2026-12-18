import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AVAILABLE_MODELS, DEFAULT_MODEL_ID, getModelInfo } from '../shared/models.ts';
import { SAMPLE_SRT_CONTENT, SAMPLE_SRT_METADATA } from '../shared/samples.ts';
import {
  chunkBlocks,
  DEFAULT_REWRITE_OPTIONS,
  detectAndDecodeBytes,
  estimateCost,
  normalizePersianText,
  parseSrt,
  serializeSrt,
  wrapSubtitleLines,
} from '../shared/srt.ts';
import type {
  DetectedEncoding,
  HealthResponse,
  ModelRuntimeStatus,
  ParseWarning,
  RewriteChunkResponse,
  RewriteOptions,
  SavedJobState,
  SubtitleBlock,
} from '../shared/types.ts';
import { ConfigPanel } from './components/ConfigPanel.tsx';
import { Header } from './components/Header.tsx';
import { HelpSection } from './components/HelpSection.tsx';
import { ProgressBar } from './components/ProgressBar.tsx';
import { SubtitleEditor } from './components/SubtitleEditor.tsx';
import { UploadStage } from './components/UploadStage.tsx';
import { clearJobState, loadJobState, saveJobState } from './utils/storage.ts';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const INITIAL_MODELS_STATUS: ModelRuntimeStatus[] = AVAILABLE_MODELS.map((m) => ({
  ...m,
  configured: false,
  status: 'unconfigured',
  cooldownSecondsRemaining: 0,
}));

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pausedRef = useRef(false);
  const stopRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const blocksRef = useRef<SubtitleBlock[]>([]);

  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [configuredFreeCount, setConfiguredFreeCount] = useState<number>(0);
  const [models, setModels] = useState<ModelRuntimeStatus[]>(INITIAL_MODELS_STATUS);
  const [selectedModelId, setSelectedModelId] = useState<string>(DEFAULT_MODEL_ID);

  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [encoding, setEncoding] = useState<DetectedEncoding>('UTF-8');
  const [lineEnding, setLineEnding] = useState<'\r\n' | '\n'>('\r\n');
  const [parseWarnings, setParseWarnings] = useState<ParseWarning[]>([]);
  const [skippedCount, setSkippedCount] = useState<number>(0);
  const [blocks, setBlocks] = useState<SubtitleBlock[]>([]);
  const [options, setOptions] = useState<RewriteOptions>(DEFAULT_REWRITE_OPTIONS);
  const [includeBom, setIncludeBom] = useState<boolean>(false);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);
  const [activeModelName, setActiveModelName] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [currentChunk, setCurrentChunk] = useState<number>(0);
  const [totalChunks, setTotalChunks] = useState<number>(0);

  const [actualInputTokens, setActualInputTokens] = useState<number>(0);
  const [actualOutputTokens, setActualOutputTokens] = useState<number>(0);
  const [actualCostUsd, setActualCostUsd] = useState<number>(0);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [restorableJob, setRestorableJob] = useState<SavedJobState | null>(null);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const data = (await res.json()) as HealthResponse;
      setApiConfigured(data.configured);
      setConfiguredFreeCount(data.configuredFreeCount ?? 0);
      if (Array.isArray(data.models) && data.models.length > 0) {
        setModels(data.models);
      }
      if (data.defaultModel) {
        setSelectedModelId((curr) => curr || data.defaultModel);
      }
    } catch {
      setApiConfigured(false);
    }
  }, []);

  // Check server multi-model status and load restorable job on mount
  useEffect(() => {
    void refreshHealth();

    let mounted = true;
    loadJobState().then((saved) => {
      if (mounted && saved && saved.blocks.length > 0) {
        setRestorableJob(saved);
      }
    });

    return () => {
      mounted = false;
    };
  }, [refreshHealth]);

  // Auto-save whenever blocks, options, model, or token usage changes
  useEffect(() => {
    if (blocks.length === 0 || !fileName) return;
    const timer = window.setTimeout(() => {
      const nowIso = new Date().toISOString();
      const snapshot: SavedJobState = {
        version: 1,
        fileName,
        fileSize,
        encoding,
        lineEnding,
        parseWarnings,
        skippedCount,
        blocks,
        options,
        selectedModelId,
        actualInputTokens,
        actualOutputTokens,
        actualCostUsd,
        lastSavedAt: nowIso,
      };
      saveJobState(snapshot).then(() => {
        setLastSavedAt(nowIso);
      });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    blocks,
    fileName,
    fileSize,
    encoding,
    lineEnding,
    parseWarnings,
    skippedCount,
    options,
    selectedModelId,
    actualInputTokens,
    actualOutputTokens,
    actualCostUsd,
  ]);

  const completedCount = useMemo(
    () => blocks.filter((b) => b.status === 'rewritten' || b.status === 'edited').length,
    [blocks]
  );

  const errorCount = useMemo(
    () => blocks.filter((b) => b.status === 'error').length,
    [blocks]
  );

  const costEstimate = useMemo(
    () => estimateCost(blocks, options, selectedModelId),
    [blocks, options, selectedModelId]
  );

  const loadParsedSrt = useCallback(
    (
      name: string,
      size: number,
      bytes: Uint8Array,
      presetOptions?: Partial<RewriteOptions>
    ) => {
      setUploadError(null);
      setRuntimeError(null);
      setFailoverNotice(null);
      setActiveModelName(null);
      setCooldownSeconds(0);

      if (bytes.length === 0) {
        setUploadError('این فایل کاملاً خالی است. لطفاً یک فایل زیرنویس SRT معتبر انتخاب کنید.');
        return;
      }

      const decoded = detectAndDecodeBytes(bytes);
      const parsed = parseSrt(decoded.text, decoded.encoding);

      if (parsed.blocks.length === 0) {
        setUploadError(
          'هیچ بلوک زیرنویس معتبری در این فایل پیدا نشد. مطمئن شوید ساختار فایل شامل تایم‌کد استاندارد (00:00:01,000 --> 00:00:04,000) است.'
        );
        return;
      }

      stopRef.current = true;
      pausedRef.current = false;
      abortControllerRef.current?.abort();

      setIsRunning(false);
      setIsPaused(false);
      setFileName(name);
      setFileSize(size);
      setEncoding(parsed.encoding);
      setLineEnding(parsed.lineEnding);
      setParseWarnings(parsed.warnings);
      setSkippedCount(parsed.skippedCount);
      setBlocks(parsed.blocks);
      setOptions((prev) => ({
        ...DEFAULT_REWRITE_OPTIONS,
        chunkSize: prev.chunkSize,
        contextWindow: prev.contextWindow,
        maxLineLength: prev.maxLineLength,
        maxLines: prev.maxLines,
        autoWrap: prev.autoWrap,
        normalizeHalfSpace: prev.normalizeHalfSpace,
        autoFailover: prev.autoFailover,
        ...presetOptions,
      }));
      setActualInputTokens(0);
      setActualOutputTokens(0);
      setActualCostUsd(0);
      setCurrentChunk(0);
      setTotalChunks(0);
      setRestorableJob(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      setUploadError(null);
      if (file.size === 0) {
        setUploadError('فایل انتخاب‌شده خالی است.');
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setUploadError('حجم فایل بیش از ۱۰ مگابایت است. لطفاً یک فایل زیرنویس SRT استاندارد انتخاب کنید.');
        return;
      }
      try {
        const buffer = await file.arrayBuffer();
        const inferredTitle = file.name.replace(/\.[^.]+$/, '').replace(/[._-]+/g, ' ').trim();
        loadParsedSrt(file.name, file.size, new Uint8Array(buffer), {
          movieTitle: inferredTitle,
        });
      } catch {
        setUploadError('خواندن فایل از دستگاه ناموفق بود. لطفاً دوباره امتحان کنید.');
      }
    },
    [loadParsedSrt]
  );

  const handleLoadSample = useCallback(() => {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(SAMPLE_SRT_CONTENT);
    loadParsedSrt(SAMPLE_SRT_METADATA.fileName, bytes.byteLength, bytes, {
      movieTitle: SAMPLE_SRT_METADATA.movieTitle,
      genre: SAMPLE_SRT_METADATA.genre,
      tone: SAMPLE_SRT_METADATA.tone,
      summary: SAMPLE_SRT_METADATA.summary,
      characters: SAMPLE_SRT_METADATA.characters,
    });
  }, [loadParsedSrt]);

  const handleRestoreJob = useCallback(() => {
    if (!restorableJob) return;
    setFileName(restorableJob.fileName);
    setFileSize(restorableJob.fileSize);
    setEncoding(restorableJob.encoding);
    setLineEnding(restorableJob.lineEnding);
    setParseWarnings(restorableJob.parseWarnings);
    setSkippedCount(restorableJob.skippedCount);
    setBlocks(restorableJob.blocks);
    setOptions({
      ...DEFAULT_REWRITE_OPTIONS,
      ...restorableJob.options,
    });
    setSelectedModelId(restorableJob.selectedModelId || DEFAULT_MODEL_ID);
    setActualInputTokens(restorableJob.actualInputTokens || 0);
    setActualOutputTokens(restorableJob.actualOutputTokens || 0);
    setActualCostUsd(restorableJob.actualCostUsd || 0);
    setLastSavedAt(restorableJob.lastSavedAt);
    setRestorableJob(null);
    setRuntimeError(null);
    setFailoverNotice(null);
  }, [restorableJob]);

  const handleDiscardRestorableJob = useCallback(() => {
    clearJobState();
    setRestorableJob(null);
  }, []);

  const handleClearProject = useCallback(() => {
    stopRef.current = true;
    pausedRef.current = false;
    abortControllerRef.current?.abort();
    clearJobState();
    setIsRunning(false);
    setIsPaused(false);
    setFileName('');
    setFileSize(0);
    setBlocks([]);
    setParseWarnings([]);
    setSkippedCount(0);
    setUploadError(null);
    setRuntimeError(null);
    setFailoverNotice(null);
    setActiveModelName(null);
    setCooldownSeconds(0);
    setActualInputTokens(0);
    setActualOutputTokens(0);
    setActualCostUsd(0);
    setLastSavedAt(null);
    setCurrentChunk(0);
    setTotalChunks(0);
  }, []);

  const triggerFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  /** Wait with live countdown when all models temporarily hit rate limits */
  const waitWithCountdown = useCallback(async (waitMs: number) => {
    let remainingSec = Math.max(2, Math.ceil(waitMs / 1000));
    setCooldownSeconds(remainingSec);
    while (remainingSec > 0 && !stopRef.current && !pausedRef.current) {
      await new Promise((r) => setTimeout(r, 1000));
      remainingSec--;
      setCooldownSeconds(remainingSec);
    }
    setCooldownSeconds(0);
  }, []);

  /**
   * Core chunked rewriting loop:
   * - Sends strictly text-only arrays (never indices or timecodes)
   * - Server automatically rotates across multiple free models on timeout/429/error
   * - If ALL models briefly hit cooldown simultaneously, waits automatically and resumes without stopping!
   */
  const executeRewriteForIds = useCallback(
    async (targetIdSet: Set<number>) => {
      if (blocksRef.current.length === 0 || targetIdSet.size === 0) return;

      const allChunks = chunkBlocks(
        blocksRef.current,
        options.chunkSize,
        options.contextWindow
      );
      const chunksToRun = allChunks.filter((chunk) =>
        chunk.targetIds.some((id) => targetIdSet.has(id))
      );

      if (chunksToRun.length === 0) return;

      stopRef.current = false;
      pausedRef.current = false;
      setIsRunning(true);
      setIsPaused(false);
      setRuntimeError(null);
      setFailoverNotice(null);
      setCooldownSeconds(0);
      setTotalChunks(chunksToRun.length);
      setCurrentChunk(0);

      for (let i = 0; i < chunksToRun.length; i++) {
        while (pausedRef.current && !stopRef.current) {
          await new Promise((r) => setTimeout(r, 250));
        }
        if (stopRef.current) break;

        const chunkDef = chunksToRun[i];
        const activeIds = chunkDef.targetIds.filter((id) => targetIdSet.has(id));
        if (activeIds.length === 0) continue;

        const snapshot = blocksRef.current;
        const activeTexts = activeIds.map((id) => snapshot[id].originalText);

        const firstIdx = activeIds[0];
        const lastIdx = activeIds[activeIds.length - 1];
        const contextBefore = snapshot
          .slice(Math.max(0, firstIdx - options.contextWindow), firstIdx)
          .map((b) => b.rewrittenText ?? b.originalText);
        const contextAfter = snapshot
          .slice(lastIdx + 1, Math.min(snapshot.length, lastIdx + 1 + options.contextWindow))
          .map((b) => b.originalText);

        setCurrentChunk(i + 1);
        setBlocks((prev) =>
          prev.map((block) =>
            activeIds.includes(block.id)
              ? { ...block, status: 'processing', error: undefined }
              : block
          )
        );

        let chunkCompleted = false;
        let cooldownWaitCycles = 0;
        const MAX_COOLDOWN_CYCLES = 8;

        while (!chunkCompleted && !stopRef.current) {
          while (pausedRef.current && !stopRef.current) {
            await new Promise((r) => setTimeout(r, 250));
          }
          if (stopRef.current) break;

          const controller = new AbortController();
          abortControllerRef.current = controller;

          try {
            const response = await fetch('/api/rewrite-chunk', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                targetTexts: activeTexts,
                contextBefore,
                contextAfter,
                options,
                modelId: selectedModelId,
              }),
            });

            const data = (await response.json()) as RewriteChunkResponse & {
              error?: string;
              code?: string;
              retryAfterMs?: number;
            };

            if (!response.ok) {
              // No API keys configured at all -> stop cleanly and show message
              if (data?.code === 'NO_PROVIDER_CONFIGURED' || response.status === 503) {
                const errMsg = data?.error || 'هیچ کلید API روی سرور تنظیم نشده است.';
                setBlocks((prev) =>
                  prev.map((block) =>
                    activeIds.includes(block.id)
                      ? { ...block, status: 'error', error: errMsg }
                      : block
                  )
                );
                setRuntimeError(errMsg);
                stopRef.current = true;
                break;
              }

              // All configured models briefly cooling down -> wait automatically & resume without stopping!
              if (
                (data?.code === 'ALL_MODELS_COOLDOWN' || data?.code === 'LOCAL_RATE_LIMIT') &&
                cooldownWaitCycles < MAX_COOLDOWN_CYCLES
              ) {
                cooldownWaitCycles++;
                const waitMs = Math.max(5_000, Math.min(90_000, data?.retryAfterMs ?? 15_000));
                setFailoverNotice(
                  data?.error ||
                    `همه‌ی مدل‌های فعال موقتاً مشغول‌اند؛ برنامه پس از ${Math.ceil(waitMs / 1000)} ثانیه خودکار ادامه می‌دهد.`
                );
                void refreshHealth();
                await waitWithCountdown(waitMs);
                continue;
              }

              const errMsg = data?.error || 'در ارتباط با سرور خطایی رخ داد.';
              setBlocks((prev) =>
                prev.map((block) =>
                  activeIds.includes(block.id)
                    ? { ...block, status: 'error', error: errMsg }
                    : block
                )
              );
              setRuntimeError(errMsg);
              chunkCompleted = true;
              continue;
            }

            // Defensive double-check on client: exact 1-to-1 line count required
            if (!Array.isArray(data.lines) || data.lines.length !== activeIds.length) {
              const mismatchMsg =
                'تعداد خطوط دریافت‌شده از سرور با ورودی برابر نبود و این دسته اعمال نشد.';
              setBlocks((prev) =>
                prev.map((block) =>
                  activeIds.includes(block.id)
                    ? { ...block, status: 'error', error: mismatchMsg }
                    : block
                )
              );
              setRuntimeError(mismatchMsg);
              chunkCompleted = true;
              continue;
            }

            // Update active model & failover notice so user sees seamless switching
            const usedModelLabel = data.modelName || data.modelUsed;
            setActiveModelName(usedModelLabel);
            setRuntimeError(null);

            if (Array.isArray(data.failoverEvents) && data.failoverEvents.length > 0) {
              const lastSwitch = data.failoverEvents[data.failoverEvents.length - 1];
              setFailoverNotice(
                `انتقال خودکار انجام شد: ${lastSwitch.fromModel} ← ${lastSwitch.toModel} (${lastSwitch.reason}). کار بدون توقف ادامه دارد.`
              );
              void refreshHealth();
            }

            // Update real token usage & cost (free models stay $0.00)
            const inTok = data.usage?.inputTokens ?? 0;
            const outTok = data.usage?.outputTokens ?? 0;
            const modelInfo = getModelInfo(data.modelUsed);
            const chunkCost = data.isFreeUsed
              ? 0
              : (inTok / 1_000_000) * modelInfo.inputPricePerMTok +
                (outTok / 1_000_000) * modelInfo.outputPricePerMTok;
            setActualInputTokens((v) => v + inTok);
            setActualOutputTokens((v) => v + outTok);
            setActualCostUsd((v) => v + chunkCost);

            // Apply rewritten lines strictly onto matching IDs; index & timecode untouched
            const idToLine = new Map<number, string>();
            activeIds.forEach((id, idx) => {
              idToLine.set(id, data.lines[idx]);
            });

            setBlocks((prev) =>
              prev.map((block) => {
                const updated = idToLine.get(block.id);
                if (updated === undefined) return block;
                return {
                  ...block,
                  aiText: updated,
                  rewrittenText: updated,
                  modelUsed: usedModelLabel,
                  status: 'rewritten',
                  error: undefined,
                };
              })
            );
            chunkCompleted = true;
          } catch (err) {
            if ((err as Error)?.name === 'AbortError') {
              setBlocks((prev) =>
                prev.map((block) =>
                  activeIds.includes(block.id) && block.status === 'processing'
                    ? { ...block, status: block.rewrittenText ? 'rewritten' : 'pending' }
                    : block
                )
              );
              chunkCompleted = true;
              break;
            }

            // Transient network hiccup: wait briefly and retry automatically before pausing
            if (cooldownWaitCycles < 2) {
              cooldownWaitCycles++;
              setFailoverNotice('اختلال کوتاه در ارتباط با سرور؛ تلاش مجدد خودکار تا چند ثانیه دیگر...');
              await waitWithCountdown(4_000);
              continue;
            }

            const netMsg = 'ارتباط با سرور قطع شد. اتصال اینترنت یا اجرای سرور را بررسی کنید.';
            setBlocks((prev) =>
              prev.map((block) =>
                activeIds.includes(block.id)
                  ? { ...block, status: 'error', error: netMsg }
                  : block
              )
            );
            setRuntimeError(netMsg);
            pausedRef.current = true;
            setIsPaused(true);
            chunkCompleted = true;
          } finally {
            abortControllerRef.current = null;
          }
        }
      }

      setCooldownSeconds(0);
      setIsRunning(false);
      setIsPaused(false);
      pausedRef.current = false;
      void refreshHealth();
    },
    [options, selectedModelId, refreshHealth, waitWithCountdown]
  );

  const handleStart = useCallback(() => {
    const pendingOrErrorIds = blocksRef.current
      .filter((b) => b.status === 'pending' || b.status === 'error')
      .map((b) => b.id);

    const targetIds =
      pendingOrErrorIds.length > 0
        ? new Set(pendingOrErrorIds)
        : new Set(blocksRef.current.map((b) => b.id));

    void executeRewriteForIds(targetIds);
  }, [executeRewriteForIds]);

  const handlePause = useCallback(() => {
    pausedRef.current = true;
    setIsPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    pausedRef.current = false;
    setIsPaused(false);
    setRuntimeError(null);
  }, []);

  const handleStop = useCallback(() => {
    stopRef.current = true;
    pausedRef.current = false;
    setCooldownSeconds(0);
    abortControllerRef.current?.abort();
    setIsPaused(false);
    setIsRunning(false);
    setBlocks((prev) =>
      prev.map((block) =>
        block.status === 'processing'
          ? { ...block, status: block.rewrittenText ? 'rewritten' : 'pending' }
          : block
      )
    );
  }, []);

  const handleRetryErrors = useCallback(() => {
    const errIds = blocksRef.current.filter((b) => b.status === 'error').map((b) => b.id);
    if (errIds.length > 0) {
      void executeRewriteForIds(new Set(errIds));
    }
  }, [executeRewriteForIds]);

  const handleRetrySingleBlock = useCallback(
    (id: number) => {
      void executeRewriteForIds(new Set([id]));
    },
    [executeRewriteForIds]
  );

  const handleEditBlock = useCallback((id: number, newText: string) => {
    setBlocks((prev) =>
      prev.map((block) =>
        block.id === id
          ? {
              ...block,
              rewrittenText: newText,
              status: 'edited',
              error: undefined,
            }
          : block
      )
    );
  }, []);

  const handleAutoWrapBlock = useCallback(
    (id: number) => {
      setBlocks((prev) =>
        prev.map((block) => {
          if (block.id !== id) return block;
          const source = block.rewrittenText ?? block.originalText;
          const normalized = options.normalizeHalfSpace ? normalizePersianText(source) : source;
          const wrapped = wrapSubtitleLines(
            normalized,
            options.maxLineLength,
            options.maxLines
          );
          return {
            ...block,
            rewrittenText: wrapped,
            status: 'edited',
          };
        })
      );
    },
    [options.maxLineLength, options.maxLines, options.normalizeHalfSpace]
  );

  const handleResetBlockToAi = useCallback((id: number) => {
    setBlocks((prev) =>
      prev.map((block) =>
        block.id === id && block.aiText !== undefined
          ? { ...block, rewrittenText: block.aiText, status: 'rewritten' }
          : block
      )
    );
  }, []);

  const handleResetBlockToOriginal = useCallback((id: number) => {
    setBlocks((prev) =>
      prev.map((block) =>
        block.id === id
          ? { ...block, rewrittenText: block.originalText, status: 'edited' }
          : block
      )
    );
  }, []);

  const handleDownload = useCallback(() => {
    if (blocks.length === 0) return;
    const content = serializeSrt(blocks, {
      lineEnding,
      includeBom,
    });
    const blob = new Blob([content], { type: 'application/x-subrip;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const baseName = fileName.replace(/\.srt$/i, '') || 'subtitle';
    link.href = url;
    link.download = `${baseName}_fa_rewritten.srt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [blocks, fileName, lineEnding, includeBom]);

  const scrollToSection = (id: string) => {
    if (id === 'workspace') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept=".srt,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFileSelected(file);
        }}
      />

      <Header
        hasFile={blocks.length > 0}
        onTriggerUpload={triggerFilePicker}
        onDownload={handleDownload}
        onNavigateWorkspace={() => scrollToSection('workspace')}
        onNavigateStandards={() => scrollToSection('standards')}
        onNavigateGuide={() => scrollToSection('guide')}
        onClearProject={handleClearProject}
      />

      <main className="flex-1">
        {blocks.length === 0 ? (
          <UploadStage
            onFileSelected={handleFileSelected}
            onLoadSample={handleLoadSample}
            onTriggerFilePicker={triggerFilePicker}
            errorMessage={uploadError}
            apiConfigured={apiConfigured}
            restorableJob={restorableJob}
            onRestoreJob={handleRestoreJob}
            onDiscardRestorableJob={handleDiscardRestorableJob}
          />
        ) : (
          <section className="mx-auto max-w-[1440px] px-6 py-8">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="min-w-0">
                <h1 className="truncate text-2xl font-bold text-slate-900" dir="auto">
                  {fileName}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="tabular-nums">{blocks.length} بلوک زیرنویس</span>
                  <span aria-hidden="true">·</span>
                  <span>انکودینگ ورودی: {encoding}</span>
                  <span aria-hidden="true">·</span>
                  <span>خروجی: UTF-8</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium">
                    {configuredFreeCount} مدل رایگان آماده
                  </span>
                  {skippedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">
                        {skippedCount} بلوک نامعتبر یا خالی نادیده گرفته شد
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={triggerFilePicker}
                disabled={isRunning}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                جایگزینی فایل SRT
              </button>
            </div>

            {parseWarnings.length > 0 && (
              <details className="mb-5 rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-3 text-xs text-amber-900">
                <summary className="cursor-pointer font-medium select-none">
                  {parseWarnings.length} هشدار ساختاری هنگام خواندن فایل مشاهده شد (برای مشاهده کلیک کنید)
                </summary>
                <ul className="mt-2.5 space-y-1 list-disc pr-5 leading-6">
                  {parseWarnings.slice(0, 15).map((warn, idx) => (
                    <li key={idx}>{warn.message}</li>
                  ))}
                  {parseWarnings.length > 15 && (
                    <li>و {parseWarnings.length - 15} هشدار دیگر...</li>
                  )}
                </ul>
              </details>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-4 xl:col-span-3">
                <ConfigPanel
                  options={options}
                  onChangeOptions={setOptions}
                  models={models}
                  selectedModelId={selectedModelId}
                  onSelectModel={setSelectedModelId}
                  costEstimate={costEstimate}
                  actualCostUsd={actualCostUsd}
                  actualInputTokens={actualInputTokens}
                  actualOutputTokens={actualOutputTokens}
                  isRunning={isRunning}
                  isPaused={isPaused}
                  completedCount={completedCount}
                  errorCount={errorCount}
                  totalCount={blocks.length}
                  apiConfigured={apiConfigured}
                  configuredFreeCount={configuredFreeCount}
                  onStart={handleStart}
                  onPause={handlePause}
                  onResume={handleResume}
                  onStop={handleStop}
                  onRetryErrors={handleRetryErrors}
                  onDownload={handleDownload}
                  includeBom={includeBom}
                  onChangeIncludeBom={setIncludeBom}
                />
              </div>

              <div className="lg:col-span-8 xl:col-span-9 space-y-5 min-w-0">
                <ProgressBar
                  completedCount={completedCount}
                  totalCount={blocks.length}
                  currentChunk={currentChunk}
                  totalChunks={totalChunks}
                  isRunning={isRunning}
                  isPaused={isPaused}
                  activeModelName={activeModelName}
                  failoverNotice={failoverNotice}
                  cooldownSeconds={cooldownSeconds}
                  errorMessage={runtimeError}
                  lastSavedAt={lastSavedAt}
                  actualCostUsd={actualCostUsd}
                  onPause={handlePause}
                  onResume={handleResume}
                  onStop={handleStop}
                />

                <SubtitleEditor
                  blocks={blocks}
                  maxLineLength={options.maxLineLength}
                  maxLines={options.maxLines}
                  onEditBlock={handleEditBlock}
                  onAutoWrapBlock={handleAutoWrapBlock}
                  onResetBlockToAi={handleResetBlockToAi}
                  onResetBlockToOriginal={handleResetBlockToOriginal}
                  onRetrySingleBlock={handleRetrySingleBlock}
                  isRunning={isRunning}
                />
              </div>
            </div>
          </section>
        )}

        <HelpSection />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-slate-500">
          <span>نگارش زیرنویس · بازنویسی فارسی فایل‌های SRT با حفظ زمان‌بندی</span>
          <span>چرخش خودکار مدل‌های رایگان · خروجی استاندارد UTF-8</span>
        </div>
      </footer>
    </div>
  );
}
