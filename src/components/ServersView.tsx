import { useMemo, useState } from 'react';
import {
  Download,
  Filter,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { COUNTRY_FILTER_OPTIONS } from '../../shared/nodeSeed.ts';
import { isResultFresh, sortNodesByScore } from '../../shared/scoring.ts';
import {
  PROTOCOL_LABELS,
  ProxyProtocol,
  type RepositorySource,
  type ScoringWeights,
  type SecuritySettings,
  type ServerNode,
} from '../../shared/vpnTypes.ts';

interface ServersViewProps {
  nodes: ServerNode[];
  sources: RepositorySource[];
  activeNodeId: string | null;
  weights: ScoringWeights;
  security: SecuritySettings;
  isTesting: boolean;
  lastTestSummary: {
    peakConcurrency: number;
    elapsedMs: number;
    testedAt: number;
    baseline204Ms: number | null;
    baseline204Endpoint: string | null;
    measuredDownloadMbps: number | null;
    aliveCount: number;
    deadCount: number;
  } | null;
  prunedTotal: number;
  onWeightsChange: (weights: ScoringWeights) => void;
  onConcurrencyChange: (limit: number) => void;
  onToggleAutoPrune: () => void;
  onRunBatchTest: () => void;
  onPruneNow: () => void;
  onSelectNode: (node: ServerNode) => void;
  onImportPayload: (payload: string) => Promise<{ ok: boolean; message: string }>;
  onFetchSubscriptionUrl: (url: string) => Promise<{ ok: boolean; message: string }>;
}

const SOURCE_STATUS_LABEL: Record<RepositorySource['status'], string> = {
  online: 'فعال',
  degraded: 'کند / اضطراری',
  fallback: 'آماده‌باش',
};

const SOURCE_STATUS_CLASS: Record<RepositorySource['status'], string> = {
  online: 'text-emerald-400',
  degraded: 'text-amber-400',
  fallback: 'text-sky-400',
};

export function ServersView({
  nodes,
  sources,
  activeNodeId,
  weights,
  security,
  isTesting,
  lastTestSummary,
  prunedTotal,
  onWeightsChange,
  onConcurrencyChange,
  onToggleAutoPrune,
  onRunBatchTest,
  onPruneNow,
  onSelectNode,
  onImportPayload,
  onFetchSubscriptionUrl,
}: ServersViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('AUTO');
  const [protocolFilter, setProtocolFilter] = useState<string>('ALL');
  const [importOpen, setImportOpen] = useState(false);
  const [subUrl, setSubUrl] = useState('');
  const [rawUris, setRawUris] = useState('');
  const [importNotice, setImportNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = nodes.filter((node) => {
      if (countryFilter !== 'AUTO' && node.countryCode !== countryFilter) return false;
      if (protocolFilter !== 'ALL' && node.protocol !== protocolFilter) return false;
      if (q) {
        const hay = `${node.name} ${node.countryFa} ${node.city} ${node.isp} ${node.host} ${PROTOCOL_LABELS[node.protocol]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortNodesByScore(list);
  }, [nodes, searchQuery, countryFilter, protocolFilter]);

  const handleParseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsImporting(true);
    setImportNotice(null);
    const result = await onImportPayload(rawUris);
    setImportNotice(result);
    if (result.ok) setRawUris('');
    setIsImporting(false);
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsImporting(true);
    setImportNotice(null);
    const result = await onFetchSubscriptionUrl(subUrl);
    setImportNotice(result);
    if (result.ok) setSubUrl('');
    setIsImporting(false);
  };

  return (
    <div className="space-y-6">
      {/* Header controls */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">مخزن سرورها و تست هم‌زمان</h1>
            <p className="mt-1 text-sm text-slate-400">
              ارزیابی TCP ping، تأخیر واقعی (<span className="ltr-mono">generate_204</span>)، packet loss، سرعت دانلود و پایداری با امتیازدهی ترکیبی.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-200 transition-colors hover:border-slate-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>افزودن اشتراک</span>
            </button>
            <button
              type="button"
              onClick={onPruneNow}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-200 transition-colors hover:border-rose-500/50 hover:text-rose-200"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>حذف نودهای مرده</span>
            </button>
            <button
              type="button"
              onClick={onRunBatchTest}
              disabled={isTesting || nodes.length === 0}
              className="flex shrink-0 items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium whitespace-nowrap text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-65"
            >
              {isTesting ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isTesting ? 'در حال تست هم‌زمان...' : 'اجرای تست هم‌زمان'}</span>
            </button>
          </div>
        </div>

        {/* Concurrency & scoring weights */}
        <div className="mt-5 grid gap-5 border-t border-slate-800/80 pt-5 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="concurrency-range" className="font-medium text-slate-300">
                محدودیت تست هم‌زمان (Concurrent Pool)
              </label>
              <span className="ltr-mono text-emerald-400">{security.concurrencyLimit}</span>
            </div>
            <input
              id="concurrency-range"
              type="range"
              min={16}
              max={100}
              step={4}
              value={security.concurrencyLimit}
              onChange={(e) => onConcurrencyChange(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-emerald-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={security.autoPruneDead}
                  onChange={onToggleAutoPrune}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
                />
                <span>حذف خودکار نودهای مرده یا کند پس از تست</span>
              </label>
              <span className="tabular-nums">
                کش TTL: {security.cacheTtlMinutes} دقیقه
                {prunedTotal > 0 ? ` · حذف‌شده: ${prunedTotal}` : ''}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['ping', 'وزن پینگ'],
                ['loss', 'وزن loss'],
                ['speed', 'وزن سرعت'],
                ['stability', 'وزن پایداری'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <label
                  htmlFor={`weight-${key}`}
                  className="flex items-center justify-between text-xs text-slate-400"
                >
                  <span>{label}</span>
                  <span className="ltr-mono text-slate-200">{Math.round(weights[key] * 100)}%</span>
                </label>
                <input
                  id={`weight-${key}`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={weights[key]}
                  onChange={(e) =>
                    onWeightsChange({ ...weights, [key]: Number(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-400"
                />
              </div>
            ))}
          </div>
        </div>

        {lastTestSummary && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-800/70 pt-3 text-xs text-slate-400">
            <span>
              نتیجه واقعی: <span className="ltr-mono text-emerald-400">{lastTestSummary.aliveCount}</span> سالم ·{' '}
              <span className="ltr-mono text-rose-400">{lastTestSummary.deadCount}</span> ناموفق
            </span>
            <span className="ltr-mono text-slate-300">
              generate_204:{' '}
              <span className="text-sky-300">
                {lastTestSummary.baseline204Ms !== null ? `${lastTestSummary.baseline204Ms} ms` : 'ERR'}
              </span>
            </span>
            <span>
              سرعت دانلود واقعی:{' '}
              <span className="ltr-mono text-slate-200">
                {lastTestSummary.measuredDownloadMbps !== null
                  ? `${lastTestSummary.measuredDownloadMbps.toFixed(1)} Mbps`
                  : '—'}
              </span>
            </span>
            <span>
              اوج هم‌زمانی <span className="ltr-mono text-slate-200">{lastTestSummary.peakConcurrency}</span> · زمان کل{' '}
              <span className="ltr-mono text-slate-200">{lastTestSummary.elapsedMs} ms</span>
            </span>
          </div>
        )}
      </section>

      {/* Collapsible import drawer */}
      {importOpen && (
        <section className="rounded-2xl border border-slate-700/90 bg-[#0d131f] p-5">
          <h2 className="text-base font-semibold text-slate-100">
            افزودن از لینک اشتراک یا متن URI / Base64
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            پشتیبانی از <span className="ltr-mono">vless://</span>، <span className="ltr-mono">vmess://</span>، <span className="ltr-mono">trojan://</span>، <span className="ltr-mono">ss://</span>، <span className="ltr-mono">hysteria2://</span> و <span className="ltr-mono">tuic://</span>. آدرس‌های داخلی و خصوصی در سرور مسدود می‌شوند.
          </p>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <form onSubmit={handleUrlSubmit} className="space-y-2.5">
              <label htmlFor="sub-url-input" className="block text-xs font-medium text-slate-300">
                دریافت از Subscription URL (HTTPS)
              </label>
              <div className="flex gap-2">
                <input
                  id="sub-url-input"
                  type="url"
                  dir="ltr"
                  value={subUrl}
                  onChange={(e) => setSubUrl(e.target.value)}
                  placeholder="https://sub.example.com/bundle.b64"
                  className="ltr-block flex-1 rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={isImporting}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2 text-sm font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>دریافت</span>
                </button>
              </div>
            </form>

            <form onSubmit={handleParseSubmit} className="space-y-2.5">
              <label htmlFor="raw-uri-input" className="block text-xs font-medium text-slate-300">
                یا چسباندن مستقیم لینک‌ها / متن Base64
              </label>
              <textarea
                id="raw-uri-input"
                dir="ltr"
                rows={3}
                value={rawUris}
                onChange={(e) => setRawUris(e.target.value)}
                placeholder="vless://uuid@de.example.com:443?security=reality&sni=www.cloudflare.com#DE-Edge"
                className="ltr-block w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={isImporting}
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-sm font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                تجزیه و افزودن به لیست
              </button>
            </form>
          </div>

          {importNotice && (
            <p
              className={`mt-3 text-sm ${
                importNotice.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {importNotice.message}
            </p>
          )}
        </section>
      )}

      {/* Filters & compact data table */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f]">
        <div className="flex flex-col gap-3 border-b border-slate-800/80 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو بر اساس نام، کشور، ISP یا IP..."
              aria-label="جستجوی سرورها"
              className="w-full rounded-lg border border-slate-700/80 bg-[#090d14] py-2 pr-9 pl-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <div className="relative">
              <select
                aria-label="فیلتر کشور"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="appearance-none rounded-lg border border-slate-700/80 bg-[#090d14] py-2 pr-3 pl-8 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                {COUNTRY_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.fa}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                ▾
              </span>
            </div>

            <div className="relative">
              <select
                aria-label="فیلتر پروتکل"
                value={protocolFilter}
                onChange={(e) => setProtocolFilter(e.target.value)}
                className="appearance-none rounded-lg border border-slate-700/80 bg-[#090d14] py-2 pr-3 pl-8 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="ALL">همه پروتکل‌ها</option>
                {Object.values(ProxyProtocol).map((p) => (
                  <option key={p} value={p}>
                    {PROTOCOL_LABELS[p]}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                ▾
              </span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="px-4 py-3">سرور / کشور</th>
                <th className="px-4 py-3">پروتکل</th>
                <th className="px-4 py-3">TCP / تونل</th>
                <th className="px-4 py-3">Loss</th>
                <th className="px-4 py-3">سرعت</th>
                <th className="px-4 py-3">امتیاز</th>
                <th className="px-4 py-3 text-left">اقدام</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredNodes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                    سروری با این فیلتر یافت نشد. می‌توانید فیلترها را تغییر دهید یا لینک اشتراک جدید وارد کنید.
                  </td>
                </tr>
              ) : (
                filteredNodes.map((node) => {
                  const m = node.metrics;
                  const fresh = isResultFresh(m, security.cacheTtlMinutes);
                  const isActive = node.id === activeNodeId;
                  return (
                    <tr
                      key={node.id}
                      className={`transition-colors hover:bg-slate-800/35 ${
                        isActive ? 'bg-emerald-500/8' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-100">{node.countryFa} · {node.city}</div>
                        <div className="ltr-mono text-xs text-slate-400">
                          {node.host}:{node.port} · {node.isp}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-300">
                        <span className="ltr-mono">{PROTOCOL_LABELS[node.protocol]}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {m ? (
                          m.alive ? (
                            <div className="ltr-mono text-xs text-slate-200">
                              <span>{m.tcpPingMs}</span>
                              <span className="text-slate-500"> / </span>
                              <span className="text-sky-300">{m.tunnelLatencyMs} ms</span>
                              {typeof m.jitterMs === 'number' && (
                                <div className="text-[10.5px] text-slate-500">±{m.jitterMs} ms jitter</div>
                              )}
                            </div>
                          ) : (
                            <span className="ltr-mono text-xs text-rose-400">
                              {m.failureReason || 'timeout'}
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-slate-500">تست نشده</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`ltr-mono text-xs ${
                            !m
                              ? 'text-slate-500'
                              : m.packetLossPct === 0
                              ? 'text-emerald-400'
                              : m.packetLossPct > 10
                              ? 'text-rose-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {m ? `${m.packetLossPct}%` : '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span className="ltr-mono text-xs text-slate-200">
                          {m && m.alive ? `${m.downloadMbps.toFixed(1)} Mbps` : '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {m ? (
                          <span
                            className={`ltr-mono text-xs font-semibold ${
                              !m.alive
                                ? 'text-rose-400'
                                : m.compositeScore >= 75
                                ? 'text-emerald-400'
                                : m.compositeScore >= 50
                                ? 'text-amber-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {m.compositeScore.toFixed(1)}
                            {!fresh ? ' *' : ''}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-left">
                        <button
                          type="button"
                          onClick={() => onSelectNode(node)}
                          disabled={m ? !m.alive : false}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            isActive
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'border border-slate-700 text-slate-200 hover:border-emerald-500/60 hover:text-emerald-200'
                          }`}
                        >
                          {isActive ? 'فعال' : 'انتخاب'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Multi-source censorship fallback repository */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-slate-100">منابع دریافت و زنجیره‌ی Fallback در فیلترینگ شدید</h2>
          <span className="text-xs text-slate-400">به‌روزرسانی پس‌زمینه: هر ۱۵ دقیقه</span>
        </div>
        <div className="mt-4 divide-y divide-slate-800/70">
          {sources.map((src) => (
            <div
              key={src.id}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                  <span>
                    {src.priority}. {src.nameFa}
                  </span>
                  <span className={`text-xs ${SOURCE_STATUS_CLASS[src.status]}`}>
                    · {SOURCE_STATUS_LABEL[src.status]}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{src.descriptionFa}</p>
              </div>
              <div className="text-right sm:text-left">
                <div className="ltr-mono text-xs text-slate-300">{src.endpoint}</div>
                <div className="text-[11px] text-slate-500">
                  {src.nodeCount.toLocaleString('fa-IR')} نود · {src.lastSyncLabel}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
