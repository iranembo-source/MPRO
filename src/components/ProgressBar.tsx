import { Pause, Play, Square } from 'lucide-react';
import { formatUsd } from '../../shared/srt.ts';

interface ProgressBarProps {
  completedCount: number;
  totalCount: number;
  currentChunk: number;
  totalChunks: number;
  isRunning: boolean;
  isPaused: boolean;
  activeModelName: string | null;
  failoverNotice: string | null;
  cooldownSeconds: number;
  errorMessage: string | null;
  lastSavedAt: string | null;
  actualCostUsd: number;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export function ProgressBar({
  completedCount,
  totalCount,
  currentChunk,
  totalChunks,
  isRunning,
  isPaused,
  activeModelName,
  failoverNotice,
  cooldownSeconds,
  errorMessage,
  lastSavedAt,
  actualCostUsd,
  onPause,
  onResume,
  onStop,
}: ProgressBarProps) {
  const percent = totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;

  const statusLabel = isPaused
    ? 'متوقف شده (آماده‌ی ادامه)'
    : cooldownSeconds > 0
    ? `انتظار کوتاه برای آزادشدن سهمیه (${cooldownSeconds} ثانیه)`
    : isRunning
    ? `در حال بازنویسی دسته‌ی ${currentChunk} از ${totalChunks}`
    : completedCount === totalCount && totalCount > 0
    ? 'بازنویسی کل فایل تکمیل شد'
    : completedCount > 0
    ? 'پیشرفت ذخیره شده است'
    : 'آماده‌ی شروع بازنویسی';

  const savedTimeText = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="font-semibold text-slate-900">{statusLabel}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums text-slate-600">
              {completedCount} از {totalCount} بلوک ({percent}٪)
            </span>
            {activeModelName && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-xs text-slate-600">
                  آخرین مدل: {activeModelName}
                </span>
              </>
            )}
            {actualCostUsd > 0 && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-mono text-xs text-slate-500 tabular-nums" dir="ltr">
                  {formatUsd(actualCostUsd)}
                </span>
              </>
            )}
          </div>
          {savedTimeText && (
            <p className="mt-1 text-xs text-slate-500">
              ذخیره‌سازی خودکار فعال است (آخرین ذخیره: {savedTimeText})
            </p>
          )}
        </div>

        {(isRunning || isPaused) && (
          <div className="flex items-center gap-2 shrink-0">
            {isPaused ? (
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                ادامه
              </button>
            ) : (
              <button
                type="button"
                onClick={onPause}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                توقف
              </button>
            )}
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              لغو
            </button>
          </div>
        )}
      </div>

      {/* Determinate progress track */}
      <div
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="پیشرفت بازنویسی زیرنویس"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isPaused || cooldownSeconds > 0
              ? 'bg-amber-500'
              : completedCount === totalCount && totalCount > 0
              ? 'bg-emerald-600'
              : 'bg-indigo-700'
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {failoverNotice && (
        <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs leading-6 text-indigo-900">
          {failoverNotice}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm leading-6 text-rose-800"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}
