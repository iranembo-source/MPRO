import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderTree } from 'lucide-react';
import { generateCoreConfig } from '../../shared/configGenerator.ts';
import {
  PROTOCOL_LABELS,
  type AntiCensorshipSettings,
  type CoreTarget,
  type DeliverableFile,
  type SecuritySettings,
  type ServerNode,
} from '../../shared/vpnTypes.ts';

interface DeliverablesViewProps {
  tree: string;
  files: DeliverableFile[];
  selectedNode: ServerNode | null;
  antiCensorship: AntiCensorshipSettings;
  security: SecuritySettings;
  rotationStep: number;
}

function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DeliverablesView({
  tree,
  files,
  selectedNode,
  antiCensorship,
  security,
  rotationStep,
}: DeliverablesViewProps) {
  const [coreTarget, setCoreTarget] = useState<CoreTarget>('sing-box');
  const [activeFileId, setActiveFileId] = useState<string>(files[0]?.id ?? 'settings-gradle');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const generatedJson = useMemo(() => {
    if (!selectedNode) return '';
    return generateCoreConfig(coreTarget, selectedNode, antiCensorship, security, rotationStep);
  }, [coreTarget, selectedNode, antiCensorship, security, rotationStep]);

  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0] ?? null;

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard may be blocked in headless or restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      {/* Live sing-box / Xray-core JSON config generator */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              تولیدکننده‌ی زنده‌ی کانفیگ <span className="ltr-mono">sing-box / Xray-core</span>
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {selectedNode
                ? `بر اساس نود انتخابی: ${selectedNode.countryFa} (${selectedNode.city}) · ${PROTOCOL_LABELS[selectedNode.protocol]}`
                : 'ابتدا یک سرور از تب اتصال یا سرورها انتخاب کنید.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['sing-box', 'xray'] as const).map((target) => (
              <button
                key={target}
                type="button"
                onClick={() => setCoreTarget(target)}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  coreTarget === target
                    ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-300'
                    : 'border-slate-700 bg-[#090d14] text-slate-300 hover:border-slate-500'
                }`}
              >
                <span className="ltr-mono">{target}</span>
              </button>
            ))}
            <button
              type="button"
              disabled={!generatedJson}
              onClick={() => copyText('config-json', generatedJson)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-45"
            >
              {copiedId === 'config-json' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedId === 'config-json' ? 'کپی شد' : 'کپی JSON'}</span>
            </button>
            <button
              type="button"
              disabled={!generatedJson}
              onClick={() =>
                downloadTextFile(`shahvpn-${coreTarget}.json`, generatedJson)
              }
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>دانلود JSON</span>
            </button>
          </div>
        </div>

        <pre className="ltr-block mt-4 max-h-80 overflow-auto rounded-xl border border-slate-800 bg-[#090d14] p-4 font-mono text-xs leading-6 text-slate-200">
          {generatedJson || '// هیچ نودی انتخاب نشده است.'}
        </pre>
      </section>

      {/* Project tree & full Android Kotlin / Go Desktop / Build Guide */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <FolderTree className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-100">
            ساختار کامل پروژه، کد اندروید (Kotlin) و راهنمای Build و تست
          </h2>
        </div>

        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {/* Sidebar file list */}
          <div className="min-w-0 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#090d14] p-3">
              <div className="mb-2 text-xs font-medium text-slate-400">درخت پروژه</div>
              <pre className="ltr-block overflow-x-auto font-mono text-[10.5px] leading-5 text-slate-300">
                {tree}
              </pre>
            </div>

            <div className="space-y-1">
              {files.map((file) => {
                const isActive = activeFile?.id === file.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setActiveFileId(file.id)}
                    className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-right transition-colors ${
                      isActive
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-transparent text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium">{file.titleFa}</span>
                      <span className="ltr-mono block truncate text-[11px] text-slate-500">
                        {file.path}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Code viewer */}
          <div className="min-w-0 space-y-3">
            {activeFile && (
              <>
                <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#090d14] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">{activeFile.titleFa}</h3>
                    <p className="mt-0.5 text-xs text-slate-400">{activeFile.descriptionFa}</p>
                    <p className="ltr-mono mt-1 text-[11px] text-emerald-400">{activeFile.path}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(activeFile.id, activeFile.content)}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
                    >
                      {copiedId === activeFile.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedId === activeFile.id ? 'کپی شد' : 'کپی کد'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          activeFile.path.split('/').pop() || 'file.txt',
                          activeFile.content
                        )
                      }
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-emerald-400"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>دانلود</span>
                    </button>
                  </div>
                </div>

                <pre
                  className={`${
                    activeFile.language === 'markdown' ? 'text-right whitespace-pre-wrap' : 'ltr-block'
                  } max-h-[540px] overflow-auto rounded-xl border border-slate-800 bg-[#090d14] p-4 font-mono text-xs leading-6 text-slate-200`}
                >
                  {activeFile.content}
                </pre>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
