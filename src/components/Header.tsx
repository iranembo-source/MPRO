import { Download, Upload } from 'lucide-react';

interface HeaderProps {
  hasFile: boolean;
  onTriggerUpload: () => void;
  onDownload: () => void;
  onNavigateWorkspace: () => void;
  onNavigateGuide: () => void;
  onNavigateStandards: () => void;
  onClearProject: () => void;
}

export function Header({
  hasFile,
  onTriggerUpload,
  onDownload,
  onNavigateWorkspace,
  onNavigateGuide,
  onNavigateStandards,
  onClearProject,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={onNavigateWorkspace}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer hover:text-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 rounded"
        >
          نگارش زیرنویس
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={onNavigateWorkspace}
            className="whitespace-nowrap shrink-0 cursor-pointer hover:text-slate-900 transition-colors hover:underline underline-offset-8 decoration-slate-300"
          >
            میز کار
          </button>
          <button
            type="button"
            onClick={onNavigateStandards}
            className="whitespace-nowrap shrink-0 cursor-pointer hover:text-slate-900 transition-colors hover:underline underline-offset-8 decoration-slate-300"
          >
            استانداردها
          </button>
          <button
            type="button"
            onClick={onNavigateGuide}
            className="whitespace-nowrap shrink-0 cursor-pointer hover:text-slate-900 transition-colors hover:underline underline-offset-8 decoration-slate-300"
          >
            راهنمای سریع
          </button>
          {hasFile && (
            <button
              type="button"
              onClick={onClearProject}
              className="whitespace-nowrap shrink-0 cursor-pointer hover:text-rose-700 transition-colors hover:underline underline-offset-8 decoration-rose-200"
            >
              فایل جدید
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {hasFile ? (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              دانلود SRT
            </button>
          ) : (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              انتخاب فایل SRT
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
