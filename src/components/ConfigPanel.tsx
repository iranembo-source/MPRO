import { ChevronDown, ChevronUp, Download, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { useState } from 'react';
import { AUTO_FAILOVER_MODEL_ID } from '../../shared/models.ts';
import { formatUsd, GENRE_OPTIONS } from '../../shared/srt.ts';
import type { CostEstimate, ModelRuntimeStatus, RewriteOptions } from '../../shared/types.ts';

interface ConfigPanelProps {
  options: RewriteOptions;
  onChangeOptions: (next: RewriteOptions) => void;
  models: ModelRuntimeStatus[];
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  costEstimate: CostEstimate;
  actualCostUsd: number;
  actualInputTokens: number;
  actualOutputTokens: number;
  isRunning: boolean;
  isPaused: boolean;
  completedCount: number;
  errorCount: number;
  totalCount: number;
  apiConfigured: boolean | null;
  configuredFreeCount: number;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRetryErrors: () => void;
  onDownload: () => void;
  includeBom: boolean;
  onChangeIncludeBom: (val: boolean) => void;
}

export function ConfigPanel({
  options,
  onChangeOptions,
  models,
  selectedModelId,
  onSelectModel,
  costEstimate,
  actualCostUsd,
  actualInputTokens,
  actualOutputTokens,
  isRunning,
  isPaused,
  completedCount,
  errorCount,
  totalCount,
  apiConfigured,
  configuredFreeCount,
  onStart,
  onPause,
  onResume,
  onStop,
  onRetryErrors,
  onDownload,
  includeBom,
  onChangeIncludeBom,
}: ConfigPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showModelsList, setShowModelsList] = useState(false);

  const update = <K extends keyof RewriteOptions>(key: K, value: RewriteOptions[K]) => {
    onChangeOptions({ ...options, [key]: value });
  };

  const configuredModels = models.filter((m) => m.configured);
  const hasPending = completedCount < totalCount;
  const startLabel =
    completedCount > 0 && hasPending
      ? 'ادامه‌ی بازنویسی بخش‌های باقی‌مانده'
      : completedCount === totalCount && totalCount > 0
      ? 'بازنویسی مجدد کل فایل'
      : 'شروع بازنویسی';

  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-5 lg:sticky lg:top-22">
      <h2 className="text-base font-semibold text-slate-900">تنظیمات بازنویسی</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        این اطلاعات برای حفظ لحن و یکدستی نام‌ها همراه هر بخش ارسال می‌شود.
      </p>

      <div className="mt-5 space-y-4">
        {/* Movie title */}
        <div>
          <label htmlFor="movie-title" className="block text-xs font-medium text-slate-700 mb-1.5">
            نام فیلم یا سریال
          </label>
          <input
            id="movie-title"
            type="text"
            value={options.movieTitle}
            onChange={(e) => update('movieTitle', e.target.value)}
            disabled={isRunning}
            placeholder="مثلاً: شب بارانی"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        {/* Genre */}
        <div>
          <label htmlFor="movie-genre" className="block text-xs font-medium text-slate-700 mb-1.5">
            ژانر
          </label>
          <select
            id="movie-genre"
            value={options.genre}
            onChange={(e) => update('genre', e.target.value)}
            disabled={isRunning}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500"
          >
            {GENRE_OPTIONS.map((genre) => (
              <option key={genre} value={genre}>
                {genre}
              </option>
            ))}
          </select>
        </div>

        {/* Tone segmented control */}
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">
            لحن دیالوگ‌ها
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => update('tone', 'colloquial')}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
                options.tone === 'colloquial'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              محاوره‌ای
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => update('tone', 'formal')}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
                options.tone === 'formal'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              رسمی و روان
            </button>
          </div>
        </div>

        {/* Summary */}
        <div>
          <label htmlFor="plot-summary" className="block text-xs font-medium text-slate-700 mb-1.5">
            خلاصه‌ی داستان <span className="text-slate-400 font-normal">(اختیاری)</span>
          </label>
          <textarea
            id="plot-summary"
            rows={2}
            value={options.summary}
            onChange={(e) => update('summary', e.target.value)}
            disabled={isRunning}
            placeholder="فضای کلی داستان و رابطه‌ی شخصیت‌ها..."
            className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        {/* Characters */}
        <div>
          <label htmlFor="characters-list" className="block text-xs font-medium text-slate-700 mb-1.5">
            فهرست شخصیت‌ها <span className="text-slate-400 font-normal">(اختیاری)</span>
          </label>
          <textarea
            id="characters-list"
            rows={2}
            value={options.characters}
            onChange={(e) => update('characters', e.target.value)}
            disabled={isRunning}
            placeholder={'علی: آرام و محتاط\nسارا: جسور و پرانرژی'}
            className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        {/* Model selector with Auto-Failover free chain */}
        <div>
          <label htmlFor="model-select" className="block text-xs font-medium text-slate-700 mb-1.5">
            انتخاب مدل هوش مصنوعی
          </label>
          <select
            id="model-select"
            value={selectedModelId}
            onChange={(e) => onSelectModel(e.target.value)}
            disabled={isRunning}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500"
          >
            <option value={AUTO_FAILOVER_MODEL_ID}>
              چرخش خودکار بین مدل‌های رایگان ({configuredFreeCount} مدل فعال)
            </option>
            {models.map((m) => (
              <option key={m.id} value={m.id} disabled={!m.configured}>
                {m.name} {m.isFree ? '· رایگان' : '· پولی'}
                {!m.configured ? ' (کلید تنظیم نشده)' : ''}
              </option>
            ))}
          </select>

          <label className="mt-2.5 flex items-start gap-2 text-xs leading-5 text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={options.autoFailover}
              onChange={(e) => update('autoFailover', e.target.checked)}
              disabled={isRunning}
              className="mt-0.5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
            />
            <span>
              انتقال خودکار به مدل بعدی هنگام محدودیت یا کندی (بدون توقف کار)
            </span>
          </label>

          {/* Compact live model chain overview */}
          <button
            type="button"
            onClick={() => setShowModelsList((v) => !v)}
            className="mt-2 flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
          >
            <span>مشاهده‌ی وضعیت {configuredModels.length} مدل فعال</span>
            {showModelsList ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showModelsList && (
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1 text-xs">
              {models.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{m.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {m.providerLabel} · {m.isFree ? 'رایگان' : 'پولی'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-medium ${
                      m.status === 'ready'
                        ? 'text-emerald-700'
                        : m.status === 'cooldown'
                        ? 'text-amber-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {m.status === 'ready'
                      ? 'آماده'
                      : m.status === 'cooldown'
                      ? `استراحت (${m.cooldownSecondsRemaining}ث)`
                      : 'غیرفعال'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Collapsible advanced options */}
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer py-1"
          >
            <span>تنظیمات پیشرفته‌ی قطعه‌بندی و قالب</span>
            {showAdvanced ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showAdvanced && (
            <div className="mt-3 space-y-3 text-xs text-slate-700">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="chunk-size" className="block text-slate-600 mb-1">
                    بلوک در هر دسته
                  </label>
                  <input
                    id="chunk-size"
                    type="number"
                    min={5}
                    max={60}
                    value={options.chunkSize}
                    onChange={(e) =>
                      update('chunkSize', Math.max(5, Math.min(60, Number(e.target.value) || 25)))
                    }
                    disabled={isRunning}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="context-window" className="block text-slate-600 mb-1">
                    بلوک‌های زمینه
                  </label>
                  <input
                    id="context-window"
                    type="number"
                    min={0}
                    max={12}
                    value={options.contextWindow}
                    onChange={(e) =>
                      update('contextWindow', Math.max(0, Math.min(12, Number(e.target.value) || 0)))
                    }
                    disabled={isRunning}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="max-line-len" className="block text-slate-600 mb-1">
                    حداکثر کاراکتر در خط
                  </label>
                  <input
                    id="max-line-len"
                    type="number"
                    min={28}
                    max={60}
                    value={options.maxLineLength}
                    onChange={(e) =>
                      update('maxLineLength', Math.max(28, Math.min(60, Number(e.target.value) || 42)))
                    }
                    disabled={isRunning}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="max-lines" className="block text-slate-600 mb-1">
                    حداکثر خطوط بلوک
                  </label>
                  <input
                    id="max-lines"
                    type="number"
                    min={1}
                    max={3}
                    value={options.maxLines}
                    onChange={(e) =>
                      update('maxLines', Math.max(1, Math.min(3, Number(e.target.value) || 2)))
                    }
                    disabled={isRunning}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={options.normalizeHalfSpace}
                  onChange={(e) => update('normalizeHalfSpace', e.target.checked)}
                  disabled={isRunning}
                  className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
                />
                <span>اصلاح خودکار نیم‌فاصله و حروف فارسی</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={options.autoWrap}
                  onChange={(e) => update('autoWrap', e.target.checked)}
                  disabled={isRunning}
                  className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
                />
                <span>خط‌بندی خودکار تا سقف کاراکتر و ۲ خط</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeBom}
                  onChange={(e) => onChangeIncludeBom(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
                />
                <span>افزودن UTF-8 BOM در خروجی (سازگاری بهتر با تلویزیون‌ها)</span>
              </label>
            </div>
          )}
        </div>

        {/* Transparent cost estimate section */}
        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-slate-600">هزینه‌ی تقریبی کل</span>
            {costEstimate.isFree ? (
              <span className="text-sm font-semibold text-emerald-700">
                رایگان ($0.00)
              </span>
            ) : (
              <span className="font-mono text-base font-semibold text-slate-900 tabular-nums" dir="ltr">
                {formatUsd(costEstimate.estimatedTotalCostUsd)}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="tabular-nums">{costEstimate.totalChunks} دسته</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {costEstimate.estimatedInputTokens.toLocaleString('en-US')} توکن ورودی
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {costEstimate.estimatedOutputTokens.toLocaleString('en-US')} خروجی
            </span>
          </div>

          {(actualInputTokens > 0 || actualOutputTokens > 0) && (
            <div className="mt-2.5 flex items-baseline justify-between text-xs text-slate-600 border-t border-slate-100 pt-2">
              <span>مصرف واقعی تا این لحظه</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums" dir="ltr">
                {actualCostUsd === 0 ? 'رایگان' : formatUsd(actualCostUsd)}
              </span>
            </div>
          )}
        </div>

        {/* Primary action controls */}
        <div className="space-y-2 pt-1">
          {!isRunning && !isPaused && (
            <button
              type="button"
              onClick={onStart}
              disabled={totalCount === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {startLabel}
            </button>
          )}

          {isRunning && !isPaused && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPause}
                className="flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
                توقف موقت
              </button>
              <button
                type="button"
                onClick={onStop}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                لغو
              </button>
            </div>
          )}

          {isPaused && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onResume}
                className="flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-3 py-2.5 text-sm font-medium text-white hover:bg-indigo-800 transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                ادامه
              </button>
              <button
                type="button"
                onClick={onStop}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                توقف کامل
              </button>
            </div>
          )}

          {!isRunning && errorCount > 0 && (
            <button
              type="button"
              onClick={onRetryErrors}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-800 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              تلاش مجدد برای {errorCount} بلوک ناموفق
            </button>
          )}

          <button
            type="button"
            onClick={onDownload}
            disabled={totalCount === 0}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            دانلود فایل نهایی (UTF-8)
          </button>

          {apiConfigured === false && (
            <p className="pt-1 text-xs leading-5 text-amber-800">
              هنوز هیچ کلید هوش مصنوعی در سرور تنظیم نشده است. حداقل یکی از کلیدهای{' '}
              <span dir="ltr" className="font-mono">GEMINI_API_KEY</span>،{' '}
              <span dir="ltr" className="font-mono">GROQ_API_KEY</span> یا{' '}
              <span dir="ltr" className="font-mono">OPENROUTER_API_KEY</span> را در تنظیمات سرور قرار دهید.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
