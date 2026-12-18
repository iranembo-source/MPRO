import {
  AlignJustify,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { analyzeBlockQuality, visibleLength } from '../../shared/srt.ts';
import type { SubtitleBlock } from '../../shared/types.ts';

type FilterMode = 'all' | 'rewritten' | 'edited' | 'issues' | 'pending' | 'error';

interface SubtitleEditorProps {
  blocks: SubtitleBlock[];
  maxLineLength: number;
  maxLines: number;
  onEditBlock: (id: number, newText: string) => void;
  onAutoWrapBlock: (id: number) => void;
  onResetBlockToAi: (id: number) => void;
  onResetBlockToOriginal: (id: number) => void;
  onRetrySingleBlock: (id: number) => void;
  isRunning: boolean;
}

const PAGE_SIZE = 40;

export function SubtitleEditor({
  blocks,
  maxLineLength,
  maxLines,
  onEditBlock,
  onAutoWrapBlock,
  onResetBlockToAi,
  onResetBlockToOriginal,
  onRetrySingleBlock,
  isRunning,
}: SubtitleEditorProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const counts = useMemo(() => {
    let rewritten = 0;
    let edited = 0;
    let issues = 0;
    let pending = 0;
    let error = 0;
    for (const block of blocks) {
      if (block.status === 'rewritten') rewritten++;
      if (block.status === 'edited') edited++;
      if (block.status === 'pending' || block.status === 'processing') pending++;
      if (block.status === 'error') error++;
      if (block.rewrittenText !== undefined) {
        const quality = analyzeBlockQuality(
          block.originalText,
          block.rewrittenText,
          maxLineLength,
          maxLines
        );
        if (quality.issues.length > 0) issues++;
      }
    }
    return { all: blocks.length, rewritten, edited, issues, pending, error };
  }, [blocks, maxLineLength, maxLines]);

  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return blocks.filter((block) => {
      if (filter === 'rewritten' && block.status !== 'rewritten') return false;
      if (filter === 'edited' && block.status !== 'edited') return false;
      if (filter === 'pending' && block.status !== 'pending' && block.status !== 'processing') return false;
      if (filter === 'error' && block.status !== 'error') return false;
      if (filter === 'issues') {
        if (block.rewrittenText === undefined) return false;
        const quality = analyzeBlockQuality(
          block.originalText,
          block.rewrittenText,
          maxLineLength,
          maxLines
        );
        if (quality.issues.length === 0) return false;
      }

      if (!q) return true;
      return (
        block.originalText.toLowerCase().includes(q) ||
        (block.rewrittenText ?? '').toLowerCase().includes(q) ||
        block.index.includes(q) ||
        block.timecode.toLowerCase().includes(q)
      );
    });
  }, [blocks, filter, searchQuery, maxLineLength, maxLines]);

  const totalPages = Math.max(1, Math.ceil(filteredBlocks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleBlocks = filteredBlocks.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  };

  const handleFilterChange = (next: FilterMode) => {
    setFilter(next);
    setPage(0);
  };

  const filterTabs: { id: FilterMode; label: string; count: number }[] = [
    { id: 'all', label: 'همه', count: counts.all },
    { id: 'rewritten', label: 'بازنویسی‌شده', count: counts.rewritten },
    { id: 'edited', label: 'ویرایش دستی', count: counts.edited },
    { id: 'issues', label: 'نیازمند بررسی', count: counts.issues },
    { id: 'pending', label: 'در انتظار', count: counts.pending },
  ];
  if (counts.error > 0) {
    filterTabs.push({ id: 'error', label: 'خطا', count: counts.error });
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Toolbar: search + segmented filter controls */}
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleFilterChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span className="tabular-nums text-slate-400">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full xl:w-64">
          <Search
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(0);
            }}
            placeholder="جستجو در متن، شماره یا تایم‌کد..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>
      </div>

      {/* Column headers */}
      <div className="hidden md:grid md:grid-cols-12 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-medium text-slate-500">
        <div className="col-span-2">شماره و تایم‌کد (قفل‌شده)</div>
        <div className="col-span-5 pr-4">متن اصلی</div>
        <div className="col-span-5 pr-4">متن بازنویسی‌شده (قابل ویرایش)</div>
      </div>

      {/* Rows */}
      {visibleBlocks.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-slate-500">
          موردی با فیلتر یا عبارت جستجوی فعلی پیدا نشد.
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {visibleBlocks.map((block) => {
            const effectiveText = block.rewrittenText ?? '';
            const quality =
              block.rewrittenText !== undefined
                ? analyzeBlockQuality(block.originalText, block.rewrittenText, maxLineLength, maxLines)
                : { issues: [], missingTags: [] };
            const lineLengths = (effectiveText || '').split('\n').map((l) => visibleLength(l));
            const maxLen = Math.max(0, ...lineLengths);
            const lineCount = effectiveText ? effectiveText.split('\n').length : 0;

            const statusText =
              block.status === 'processing'
                ? 'در حال بازنویسی'
                : block.status === 'edited'
                ? 'ویرایش دستی'
                : block.status === 'rewritten'
                ? 'بازنویسی‌شده'
                : block.status === 'error'
                ? 'خطا'
                : 'در انتظار';

            const statusColor =
              block.status === 'error'
                ? 'text-rose-700'
                : block.status === 'edited'
                ? 'text-indigo-700'
                : block.status === 'rewritten'
                ? 'text-emerald-700'
                : block.status === 'processing'
                ? 'text-amber-700'
                : 'text-slate-400';

            return (
              <div
                key={block.id}
                className={`grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-12 md:gap-4 transition-colors ${
                  block.status === 'processing'
                    ? 'bg-amber-50/40'
                    : block.status === 'error'
                    ? 'bg-rose-50/30'
                    : 'hover:bg-slate-50/60'
                }`}
              >
                {/* Immutable Index & Timecode column */}
                <div className="md:col-span-2 flex flex-row items-center justify-between md:flex-col md:items-start md:justify-start gap-1">
                  <div className="font-timecode text-xs font-medium text-slate-900">
                    #{block.index}
                  </div>
                  <div className="font-timecode text-[11px] leading-4 text-slate-500">
                    {block.timecode}
                  </div>
                  <div className={`text-xs font-medium md:mt-1.5 ${statusColor}`}>
                    {statusText}
                  </div>
                  {block.modelUsed && (
                    <div className="hidden md:block text-[11px] text-slate-400 leading-4 truncate max-w-full" title={block.modelUsed}>
                      {block.modelUsed}
                    </div>
                  )}
                </div>

                {/* Original text column */}
                <div className="md:col-span-5 md:pr-4 md:border-r md:border-slate-100">
                  <div className="md:hidden text-[11px] font-medium text-slate-400 mb-1">
                    متن اصلی
                  </div>
                  <p className="whitespace-pre-line text-sm leading-7 text-slate-700">
                    {block.originalText}
                  </p>
                </div>

                {/* Rewritten / Editable column */}
                <div className="md:col-span-5 md:pr-4">
                  <div className="md:hidden text-[11px] font-medium text-slate-400 mb-1">
                    متن بازنویسی‌شده
                  </div>
                  <textarea
                    rows={Math.max(2, Math.min(4, lineCount || 2))}
                    value={block.rewrittenText ?? ''}
                    placeholder={
                      block.status === 'processing'
                        ? 'در حال دریافت بازنویسی از هوش مصنوعی...'
                        : 'هنوز بازنویسی نشده؛ می‌توانید همین‌جا بنویسید یا بازنویسی را شروع کنید.'
                    }
                    onChange={(e) => onEditBlock(block.id, e.target.value)}
                    className={`w-full resize-y rounded-lg border px-3 py-2 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100 ${
                      quality.issues.length > 0
                        ? 'border-amber-300 bg-amber-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  />

                  {/* Metadata & actions row (clean unboxed text) */}
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500">
                      {effectiveText ? (
                        <>
                          <span
                            className={`tabular-nums ${
                              lineCount > maxLines ? 'text-amber-700 font-medium' : ''
                            }`}
                          >
                            {lineCount} خط
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`tabular-nums ${
                              maxLen > maxLineLength ? 'text-amber-700 font-medium' : ''
                            }`}
                          >
                            بلندترین خط: {maxLen} کاراکتر
                          </span>
                        </>
                      ) : (
                        <span>خالی (در خروجی، متن اصلی حفظ می‌شود)</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-slate-500">
                      {effectiveText && (
                        <>
                          <button
                            type="button"
                            onClick={() => onAutoWrapBlock(block.id)}
                            title="تنظیم خودکار خط‌ها تا سقف ۲ خط و ۴۲ کاراکتر"
                            className="inline-flex items-center gap-1 hover:text-indigo-700 transition-colors cursor-pointer"
                          >
                            <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>خط‌بندی</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(block.id, effectiveText)}
                            title="کپی متن بازنویسی‌شده"
                            className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors cursor-pointer"
                          >
                            {copiedId === block.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}

                      {block.status === 'edited' && block.aiText !== undefined && (
                        <button
                          type="button"
                          onClick={() => onResetBlockToAi(block.id)}
                          title="بازگردانی به پیشنهاد هوش مصنوعی"
                          className="inline-flex items-center gap-1 hover:text-indigo-700 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>پیشنهاد هوش مصنوعی</span>
                        </button>
                      )}

                      {block.rewrittenText !== undefined && (
                        <button
                          type="button"
                          onClick={() => onResetBlockToOriginal(block.id)}
                          title="جایگزینی با متن اصلی"
                          className="hover:text-slate-900 transition-colors cursor-pointer"
                        >
                          متن اصلی
                        </button>
                      )}

                      {block.status === 'error' && !isRunning && (
                        <button
                          type="button"
                          onClick={() => onRetrySingleBlock(block.id)}
                          className="font-medium text-rose-700 hover:text-rose-900 transition-colors cursor-pointer"
                        >
                          تلاش مجدد
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quality / Tag / Error warnings as plain readable Persian prose */}
                  {block.error && (
                    <p className="mt-1.5 text-xs leading-5 text-rose-700">
                      {block.error}
                    </p>
                  )}
                  {quality.issues.length > 0 && (
                    <p className="mt-1.5 text-xs leading-5 text-amber-800">
                      {quality.issues.map((item) => item.message).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
          <div className="tabular-nums">
            نمایش {safePage * PAGE_SIZE + 1} تا{' '}
            {Math.min((safePage + 1) * PAGE_SIZE, filteredBlocks.length)} از{' '}
            {filteredBlocks.length} بلوک
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              قبلی
            </button>
            <span className="tabular-nums font-medium text-slate-800 px-1">
              صفحه {safePage + 1} از {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              بعدی
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
