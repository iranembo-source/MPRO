import { FileText, Upload } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import type { SavedJobState } from '../../shared/types.ts';

interface UploadStageProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  onTriggerFilePicker: () => void;
  errorMessage: string | null;
  apiConfigured: boolean | null;
  restorableJob: SavedJobState | null;
  onRestoreJob: () => void;
  onDiscardRestorableJob: () => void;
}

export function UploadStage({
  onFileSelected,
  onLoadSample,
  onTriggerFilePicker,
  errorMessage,
  apiConfigured,
  restorableJob,
  onRestoreJob,
  onDiscardRestorableJob,
}: UploadStageProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <section className="mx-auto max-w-[1160px] px-6 py-12 lg:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
        {/* Editorial intro column */}
        <div className="flex flex-col justify-center lg:col-span-5">
          <p className="text-sm font-medium text-indigo-700 mb-3">
            ویرایش حرفه‌ای زیرنویس فارسی
          </p>
          <h1 className="headline-balance text-3xl font-bold leading-[1.35] text-slate-900 sm:text-4xl">
            ترجمه‌ی ماشینی را به فارسی روان و سینمایی تبدیل کنید
          </h1>
          <p className="mt-4 max-w-prose text-base leading-8 text-slate-600">
            فایل زیرنویس SRT را رها کنید تا هوش مصنوعی فقط متن دیالوگ‌ها را بازنویسی کند؛
            شماره‌ی بلوک‌ها و تایم‌کدها هرگز به مدل فرستاده نمی‌شوند و دقیقاً دست‌نخورده
            باقی می‌مانند.
          </p>

          <div className="mt-8 border-t border-slate-200 pt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm text-slate-700">
            <div>
              <div className="font-semibold text-slate-900">تشخیص خودکار انکودینگ</div>
              <div className="mt-1 text-slate-500">پشتیبانی از UTF-8 و Windows-1256</div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">خروجی استاندارد</div>
              <div className="mt-1 text-slate-500">حداکثر ۲ خط و حدود ۴۲ کاراکتر</div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">حفظ تگ‌ها و نشانه‌ها</div>
              <div className="mt-1 text-slate-500">تضمین باقی‌ماندن &lt;i&gt;، ♪ و [موسیقی]</div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">ویرایش دوستونی زنده</div>
              <div className="mt-1 text-slate-500">مقایسه و اصلاح دستی هر خط</div>
            </div>
          </div>

          {apiConfigured === false && (
            <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
              <strong className="font-semibold">نکته‌ی تنظیم سرور:</strong> هنوز هیچ کلید API
              روی سرور تنظیم نشده است. می‌توانید فایل آپلود کنید و ویرایش دستی انجام دهید؛ برای
              بازنویسی خودکار چندمدلی، کلید رایگان{' '}
              <code className="font-mono text-xs bg-amber-100/80 px-1.5 py-0.5 rounded" dir="ltr">
                GEMINI_API_KEY
              </code>{' '}
              (یا کلیدهای رایگان Groq / OpenRouter) را در تنظیمات سرور قرار دهید.
            </div>
          )}
        </div>

        {/* Upload Dropzone column */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          {restorableJob && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/60 px-5 py-4">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  یک فایل ذخیره‌شده آماده ادامه است
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span dir="ltr" className="truncate max-w-[240px]">{restorableJob.fileName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{restorableJob.blocks.length} بلوک</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {restorableJob.blocks.filter((b) => b.status === 'rewritten' || b.status === 'edited').length}{' '}
                    بازنویسی‌شده
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onRestoreJob}
                  className="rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  ادامه‌ی کار قبلی
                </button>
                <button
                  type="button"
                  onClick={onDiscardRestorableJob}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  حذف
                </button>
              </div>
            </div>
          )}

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={onTriggerFilePicker}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTriggerFilePicker();
              }
            }}
            className={`group flex flex-1 min-h-[340px] flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              isDragging
                ? 'border-indigo-600 bg-indigo-50/70'
                : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/60'
            }`}
          >
            <div
              className={`mb-5 flex h-14 w-14 items-center justify-center rounded-xl transition-colors ${
                isDragging
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-slate-100 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-700'
              }`}
            >
              <Upload className="h-7 w-7" aria-hidden="true" />
            </div>

            <h2 className="text-lg font-semibold text-slate-900">
              فایل زیرنویس SRT را اینجا رها کنید
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              یا برای انتخاب فایل از رایانه، کلیک کنید
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white group-hover:bg-indigo-700 transition-colors">
                انتخاب فایل از دستگاه
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLoadSample();
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                امتحان با فایل نمونه
              </button>
            </div>

            <p className="mt-6 text-xs text-slate-400">
              فرمت مجاز: .srt · تشخیص خودکار UTF-8، UTF-16 و Windows-1256 · خروجی همیشه UTF-8
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800"
            >
              <strong className="font-semibold">خطا در خواندن فایل: </strong>
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
