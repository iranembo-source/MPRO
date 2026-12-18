import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Info,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  AI_MODES,
  type AiFixAction,
  type AiModeId,
  type DiagnosticFinding,
  type DiagnosticReport,
} from '../../shared/aiDiagnostics.ts';

interface AiDoctorViewProps {
  selectedMode: AiModeId;
  onSelectMode: (mode: AiModeId) => void;
  onlineConfigured: boolean;
  isRunning: boolean;
  errorMessage: string | null;
  report: DiagnosticReport | null;
  scores: {
    ipHealthScore: number;
    securityScore: number;
    stabilityScore: number;
    overallScore: number;
  };
  appliedFixIds: string[];
  onRunDiagnostic: (modeId: AiModeId, userNote: string) => void;
  onApplyFix: (findingId: string, fix: AiFixAction) => void;
  onApplyAllFixes: (findings: DiagnosticFinding[]) => void;
}

function scoreColor(score: number): string {
  if (score >= 82) return 'text-emerald-400';
  if (score >= 60) return 'text-amber-300';
  return 'text-rose-400';
}

function scoreBarColor(score: number): string {
  if (score >= 82) return 'bg-emerald-500';
  if (score >= 60) return 'bg-amber-400';
  return 'bg-rose-500';
}

export function AiDoctorView({
  selectedMode,
  onSelectMode,
  onlineConfigured,
  isRunning,
  errorMessage,
  report,
  scores,
  appliedFixIds,
  onRunDiagnostic,
  onApplyFix,
  onApplyAllFixes,
}: AiDoctorViewProps) {
  const [userNote, setUserNote] = useState('');

  const offlineModes = AI_MODES.filter((m) => m.kind === 'offline');
  const onlineModes = AI_MODES.filter((m) => m.kind === 'online');
  const currentMeta = AI_MODES.find((m) => m.id === selectedMode) ?? AI_MODES[0];

  const pendingFixable = (report?.findings ?? []).filter(
    (f) => f.fix && !appliedFixIds.includes(f.id)
  );

  return (
    <div className="space-y-6">
      {/* Health overview strip */}
      <section className="surface-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-100 sm:text-xl">
              پزشک هوشمند عیب‌یابی IP و اپلیکیشن
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              سه حالت آفلاین برای اجرا روی هر شبکه‌ای بدون نیاز به اینترنت، به‌همراه سه حالت آنلاین هوش مصنوعی برای ریشه‌یابی و اصلاح عمیق.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 border-t border-slate-800/70 pt-3 md:border-t-0 md:border-r md:pt-0 md:pr-6">
            <div>
              <div className="text-[11px] text-slate-400">سلامت کل سیستم</div>
              <div className={`ltr-mono text-2xl font-semibold ${scoreColor(scores.overallScore)}`}>
                {scores.overallScore}
                <span className="text-xs font-normal text-slate-500">/100</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-t border-slate-800/70 pt-4 sm:grid-cols-3">
          {(
            [
              ['سلامت IPها و نودها', scores.ipHealthScore],
              ['امنیت و ضدفیلترینگ', scores.securityScore],
              ['پایداری و تأخیر شبکه', scores.stabilityScore],
            ] as const
          ).map(([label, val]) => (
            <div key={label} className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">{label}</span>
                <span className={`ltr-mono font-medium ${scoreColor(val)}`}>{val}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${scoreBarColor(val)}`}
                  style={{ width: `${val}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mode selector: Offline + Online */}
      <section className="surface-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Offline Modes */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>حالت‌های آفلاین (کارکرد بدون اینترنت روی هر نت)</span>
            </div>
            <div className="space-y-2">
              {offlineModes.map((mode) => {
                const active = selectedMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectMode(mode.id)}
                    className={`w-full rounded-xl border p-3.5 text-right transition-colors ${
                      active
                        ? 'border-emerald-500/45 bg-emerald-500/8'
                        : 'border-slate-800/80 bg-[#080d16] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">{mode.titleFa}</span>
                      <span className="text-[11px] text-slate-400">{mode.bestForFa}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{mode.subtitleFa}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Online Modes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-sky-300">
              <span className="flex items-center gap-2">
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حالت‌های آنلاین هوش مصنوعی</span>
              </span>
              <span className={onlineConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                {onlineConfigured ? 'آماده روی سرور' : 'نیازمند کلید سرور'}
              </span>
            </div>
            <div className="space-y-2">
              {onlineModes.map((mode) => {
                const active = selectedMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectMode(mode.id)}
                    className={`w-full rounded-xl border p-3.5 text-right transition-colors ${
                      active
                        ? 'border-sky-500/45 bg-sky-500/8'
                        : 'border-slate-800/80 bg-[#080d16] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">{mode.titleFa}</span>
                      <span className="ltr-mono text-[11px] text-slate-400">{mode.modelId}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {mode.subtitleFa} · {mode.bestForFa}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Optional diagnostic context */}
        <div className="border-t border-slate-800/70 pt-4 space-y-3">
          <label htmlFor="ai-user-note" className="block text-xs font-medium text-slate-300">
            توضیح اختیاری مشکل، پیام خطا یا لینک کانفیگ (بدون هیچ لاگ‌گیری از ترافیک کاربر)
          </label>
          <textarea
            id="ai-user-note"
            rows={2}
            value={userNote}
            onChange={(e) => setUserNote(e.target.value)}
            placeholder="مثلاً: روی دیتای همراه TLS Handshake قطع می‌شود یا پینگ سرورهای آلمان بالاست..."
            className="w-full rounded-xl border border-slate-800 bg-[#080d16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              حالت انتخابی: <span className="font-medium text-slate-200">{currentMeta.titleFa}</span>
              {currentMeta.kind === 'online' ? ' (بدون ذخیره‌ی داده روی سرور)' : ' (اجرای آنی داخل مرورگر)'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => onRunDiagnostic('offline_ip_doctor', userNote)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-200 disabled:opacity-50"
              >
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اسکن سریع آفلاین</span>
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => onRunDiagnostic(selectedMode, userNote)}
                className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-65"
              >
                {isRunning ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : currentMeta.kind === 'online' ? (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isRunning ? 'در حال تحلیل...' : `اجرای ${currentMeta.titleFa}`}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Honest upstream error state with offline fallback action */}
      {errorMessage && (
        <section className="rounded-xl border border-rose-500/35 bg-rose-500/8 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => onRunDiagnostic('offline_ip_doctor', userNote)}
              className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/25"
            >
              اجرای جایگزین آفلاین
            </button>
          </div>
        </section>
      )}

      {/* Diagnostic report & one-click repair list */}
      <section className="surface-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-800/75 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">گزارش عیب‌یابی و اصلاح خودکار</h2>
            {report ? (
              <p className="mt-1 text-xs text-slate-400">
                منبع تحلیل: <span className="text-slate-200">{report.modelLabel}</span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-400">
                یک حالت آفلاین یا آنلاین را اجرا کنید تا یافته‌ها و اصلاحات خودکار نمایش داده شوند.
              </p>
            )}
          </div>
          {pendingFixable.length > 0 && (
            <button
              type="button"
              onClick={() => onApplyAllFixes(pendingFixable)}
              className="flex shrink-0 items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-slate-950 hover:bg-emerald-400"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              <span>اعمال همه اصلاحات ایمن ({pendingFixable.length})</span>
            </button>
          )}
        </div>

        {!report ? (
          <div className="py-10 text-center text-sm text-slate-400">
            برای شروع بررسی IPها، خطاهای کانفیگ یا بهینه‌سازی پایداری شبکه، دکمه‌ی اجرا را بزنید.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-sm leading-7 text-slate-200">{report.summaryFa}</p>

            <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800/80 bg-[#080d16]">
              {report.findings.map((finding) => {
                const isApplied = appliedFixIds.includes(finding.id);
                const SeverityIcon =
                  finding.severity === 'critical'
                    ? ShieldAlert
                    : finding.severity === 'warning'
                    ? AlertTriangle
                    : Info;
                const iconClass =
                  finding.severity === 'critical'
                    ? 'text-rose-400'
                    : finding.severity === 'warning'
                    ? 'text-amber-300'
                    : 'text-sky-400';

                return (
                  <div
                    key={finding.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <SeverityIcon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`}
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <h3 className="text-sm font-medium text-slate-100">{finding.titleFa}</h3>
                        <p className="text-xs leading-6 text-slate-400">{finding.detailFa}</p>
                      </div>
                    </div>

                    {finding.fix && (
                      <div className="shrink-0 sm:mr-4">
                        {isApplied ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>اصلاح اعمال شد</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onApplyFix(finding.id, finding.fix!)}
                            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20"
                          >
                            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{finding.fix.labelFa}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {report.technicalNotes && (
              <div className="rounded-xl border border-slate-800/80 bg-[#080d16] p-4">
                <div className="mb-1.5 text-xs font-medium text-slate-300">یادداشت فنی</div>
                <p className="text-xs leading-6 text-slate-400">{report.technicalNotes}</p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
