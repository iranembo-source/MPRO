import {
  Activity,
  ArrowDown,
  ArrowUp,
  Globe,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Zap,
} from 'lucide-react';
import {
  NETWORK_PROFILES,
  type NetworkProfileId,
} from '../../shared/aiDiagnostics.ts';
import { COUNTRY_FILTER_OPTIONS } from '../../shared/nodeSeed.ts';
import {
  PROTOCOL_LABELS,
  type AntiCensorshipSettings,
  type SecuritySettings,
  type ServerNode,
} from '../../shared/vpnTypes.ts';
import { type ConnectionStatus } from './TopNav.tsx';

interface ConnectViewProps {
  connectionStatus: ConnectionStatus;
  selectedCountry: string;
  onCountryChange: (code: string) => void;
  networkProfile: NetworkProfileId;
  onNetworkProfileChange: (id: NetworkProfileId) => void;
  activeNode: ServerNode | null;
  livePingMs: number;
  liveJitterMs: number;
  liveDownMbps: number;
  liveUpMbps: number;
  baseline204Ms: number | null;
  connectedSeconds: number;
  failoverEvents: string[];
  security: SecuritySettings;
  antiCensorship: AntiCensorshipSettings;
  rotationStep: number;
  totalNodes: number;
  healthyNodes: number;
  overallHealthScore: number;
  onConnectToggle: () => void;
  onTriggerFailover: () => void;
  onToggleSecurity: (key: 'autoFailover' | 'autoReconnect' | 'killSwitch') => void;
  onGoToServers: () => void;
  onGoToAiDoctor: () => void;
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function ConnectView({
  connectionStatus,
  selectedCountry,
  onCountryChange,
  networkProfile,
  onNetworkProfileChange,
  activeNode,
  livePingMs,
  liveJitterMs,
  liveDownMbps,
  liveUpMbps,
  baseline204Ms,
  connectedSeconds,
  failoverEvents,
  security,
  antiCensorship,
  rotationStep,
  totalNodes,
  healthyNodes,
  overallHealthScore,
  onConnectToggle,
  onTriggerFailover,
  onToggleSecurity,
  onGoToServers,
  onGoToAiDoctor,
}: ConnectViewProps) {
  const isConnected = connectionStatus === 'connected';
  const isBusy =
    connectionStatus === 'testing' ||
    connectionStatus === 'connecting' ||
    connectionStatus === 'failover';

  const activeSni =
    antiCensorship.sniRotationEnabled && antiCensorship.sniPool.length > 0
      ? antiCensorship.sniPool[rotationStep % antiCensorship.sniPool.length]
      : activeNode?.tls.sni || '—';

  const currentProfile = NETWORK_PROFILES.find((p) => p.id === networkProfile) ?? NETWORK_PROFILES[0];

  const statusHeadline =
    connectionStatus === 'connected'
      ? 'تونل امن برقرار است'
      : connectionStatus === 'testing'
      ? 'در حال تست هم‌زمان بهترین سرور...'
      : connectionStatus === 'connecting'
      ? 'در حال رمزنگاری و اتصال به هسته‌ی sing-box...'
      : connectionStatus === 'failover'
      ? 'افت کیفیت تشخیص داده شد · در حال جابجایی خودکار...'
      : 'آماده برای اتصال امن';

  const buttonRingClass = isConnected
    ? 'border-emerald-400/65 bg-emerald-500/12 text-emerald-300 shadow-[0_0_54px_rgba(16,185,129,0.2)] hover:bg-emerald-500/18'
    : isBusy
    ? 'border-sky-400/55 bg-sky-500/10 text-sky-200 shadow-[0_0_40px_rgba(56,189,248,0.16)]'
    : 'border-slate-700/90 bg-[#080d16] text-slate-100 hover:border-emerald-500/55 hover:bg-slate-900/90 hover:text-emerald-200';

  return (
    <div className="space-y-6">
      {/* Main hero connect stage */}
      <section className="surface-panel rounded-2xl px-5 py-7 sm:px-8 sm:py-9">
        <div className="grid items-center gap-8 lg:grid-cols-[1.08fr_0.92fr]">
          {/* Right side in RTL: Central Connect Button */}
          <div className="flex flex-col items-center justify-center text-center">
            <div className="relative flex h-56 w-56 items-center justify-center sm:h-60 sm:w-60">
              {isConnected && (
                <>
                  <span
                    aria-hidden="true"
                    className="animate-tunnel-ring pointer-events-none absolute inset-3 rounded-full border border-emerald-400/38"
                  />
                  <span
                    aria-hidden="true"
                    className="animate-tunnel-ring pointer-events-none absolute inset-7 rounded-full border border-emerald-400/22"
                    style={{ animationDelay: '1.3s' }}
                  />
                </>
              )}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-1 rounded-full border transition-colors ${
                  isConnected
                    ? 'border-emerald-500/30'
                    : isBusy
                    ? 'border-sky-500/30'
                    : 'border-slate-800/85'
                }`}
              />
              <button
                type="button"
                onClick={onConnectToggle}
                disabled={isBusy}
                aria-pressed={isConnected}
                aria-label={isConnected ? 'قطع اتصال VPN' : 'اتصال خودکار به بهترین سرور'}
                className={`relative z-10 flex h-44 w-44 flex-col items-center justify-center gap-2.5 rounded-full border-[1.5px] transition-all duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/35 disabled:cursor-wait sm:h-[184px] sm:w-[184px] ${buttonRingClass}`}
              >
                <Power
                  className={`h-11 w-11 transition-transform duration-200 ${
                    isConnected ? 'scale-105 text-emerald-300' : isBusy ? 'text-sky-300' : 'text-slate-200'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[15px] font-semibold">
                  {isConnected
                    ? 'قطع اتصال'
                    : isBusy
                    ? 'لطفاً صبر کنید'
                    : 'اتصال خودکار'}
                </span>
                <span className={isConnected ? 'ltr-mono text-xs text-slate-400' : 'text-xs text-slate-400'}>
                  {isConnected ? formatDuration(connectedSeconds) : 'آماده اتصال'}
                </span>
              </button>
            </div>

            <div className="mt-4 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-slate-100">
                {statusHeadline}
              </h1>
              <p className="text-sm text-slate-400">
                {activeNode
                  ? `${activeNode.countryFa} (${activeNode.city}) · ${PROTOCOL_LABELS[activeNode.protocol]} · ${activeNode.isp}`
                  : 'با فشردن دکمه، سرورها به‌صورت هم‌زمان تست و بهترین نود انتخاب می‌شود.'}
              </p>
            </div>
          </div>

          {/* Left side in RTL: Country selector, network profile, live metrics */}
          <div className="space-y-5 border-t border-slate-800/75 pt-6 lg:border-t-0 lg:border-r lg:pt-0 lg:pr-8">
            <div className="space-y-2">
              <label
                htmlFor="country-select"
                className="flex items-center gap-2 text-xs font-medium text-slate-300"
              >
                <Globe className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>فیلتر کشور مقصد</span>
              </label>
              <div className="relative">
                <select
                  id="country-select"
                  value={selectedCountry}
                  onChange={(e) => onCountryChange(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-700/75 bg-[#080d16] py-2.5 pr-3.5 pl-9 text-sm text-slate-100 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                >
                  {COUNTRY_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.fa}
                    </option>
                  ))}
                </select>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"
                >
                  ▾
                </span>
              </div>
            </div>

            {/* Adaptive network profile switcher */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">پروفایل تطبیقی شبکه</span>
                <span className="text-slate-500">{currentProfile.shortFa}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {NETWORK_PROFILES.map((profile) => {
                  const active = networkProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onNetworkProfileChange(profile.id)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200'
                          : 'border-slate-800 bg-[#080d16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {profile.shortFa}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live metrics row — 100% real measured values */}
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-800/80 border-y border-slate-800/80 py-3.5">
              <div className="px-2 text-center">
                <div className="flex items-center justify-center gap-1 whitespace-nowrap text-xs text-slate-400">
                  <Activity className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
                  <span>پینگ TCP</span>
                </div>
                <p className="ltr-mono mt-1 text-lg font-semibold text-slate-100">
                  {isConnected ? `${livePingMs} ms` : activeNode?.metrics?.alive ? `${activeNode.metrics.tcpPingMs} ms` : '—'}
                </p>
                <p className="ltr-mono text-[11px] text-slate-500">
                  {isConnected ? `±${liveJitterMs} ms` : baseline204Ms ? `204: ${baseline204Ms} ms` : 'jitter'}
                </p>
              </div>
              <div className="px-2 text-center">
                <div className="flex items-center justify-center gap-1 whitespace-nowrap text-xs text-slate-400">
                  <ArrowDown className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>دانلود واقعی</span>
                </div>
                <p className="ltr-mono mt-1 text-lg font-semibold text-slate-100">
                  {isConnected && liveDownMbps > 0 ? `${liveDownMbps.toFixed(1)}` : activeNode?.metrics?.downloadMbps ? `${activeNode.metrics.downloadMbps.toFixed(1)}` : '—'}
                </p>
                <p className="text-[11px] text-slate-500">Mbps</p>
              </div>
              <div className="px-2 text-center">
                <div className="flex items-center justify-center gap-1 whitespace-nowrap text-xs text-slate-400">
                  <ArrowUp className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                  <span>تخمین آپلود</span>
                </div>
                <p className="ltr-mono mt-1 text-lg font-semibold text-slate-100">
                  {isConnected && liveUpMbps > 0 ? `${liveUpMbps.toFixed(1)}` : activeNode?.metrics?.uploadMbps ? `${activeNode.metrics.uploadMbps.toFixed(1)}` : '—'}
                </p>
                <p className="text-[11px] text-slate-500">Mbps</p>
              </div>
            </div>

            {/* Active node precision strip */}
            <div className="space-y-1.5 text-xs text-slate-400">
              <div className="flex items-center justify-between gap-2">
                <span>آدرس سرور / پورت</span>
                <span className="ltr-mono text-slate-200">
                  {activeNode ? `${activeNode.host}:${activeNode.port}` : 'انتخاب نشده'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>SNI فعال (uTLS: {antiCensorship.utlsFingerprint})</span>
                <span className="ltr-mono truncate text-slate-200">{activeSni}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>مخزن فعال · سلامت کل</span>
                <span className="tabular-nums text-slate-200">
                  {healthyNodes}/{totalNodes} سرور ·{' '}
                  <span className={overallHealthScore >= 80 ? 'text-emerald-400' : 'text-amber-300'}>
                    {overallHealthScore}%
                  </span>
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onTriggerFailover}
                disabled={!isConnected}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700/85 bg-[#080d16] px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/50 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Failover</span>
              </button>
              <button
                type="button"
                onClick={onGoToServers}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700/85 bg-[#080d16] px-2.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-emerald-200"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تست سرورها</span>
              </button>
              <button
                type="button"
                onClick={onGoToAiDoctor}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/8 px-2.5 py-2 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/15"
              >
                <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                <span>عیب‌یاب AI</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Smart protection toggles (flat single-elevation row) */}
      <section aria-label="حفاظت هوشمند اتصال" className="grid gap-3.5 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onToggleSecurity('autoFailover')}
          aria-pressed={security.autoFailover}
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-right transition-colors ${
            security.autoFailover
              ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
              : 'border-slate-800/80 bg-[#0c121d] hover:border-slate-700'
          }`}
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">Failover خودکار</h2>
            <p className="text-xs leading-6 text-slate-400">
              سوییچ آنی به سرور سالم بعدی هنگام افت سرعت یا قطعی.
            </p>
          </div>
          <RefreshCw
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              security.autoFailover ? 'text-emerald-400' : 'text-slate-500'
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => onToggleSecurity('autoReconnect')}
          aria-pressed={security.autoReconnect}
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-right transition-colors ${
            security.autoReconnect
              ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
              : 'border-slate-800/80 bg-[#0c121d] hover:border-slate-700'
          }`}
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">اتصال مجدد خودکار</h2>
            <p className="text-xs leading-6 text-slate-400">
              بازسازی سریع تونل هنگام جابجایی بین وای‌فای و دیتای همراه.
            </p>
          </div>
          <ShieldCheck
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              security.autoReconnect ? 'text-emerald-400' : 'text-slate-500'
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => onToggleSecurity('killSwitch')}
          aria-pressed={security.killSwitch}
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-right transition-colors ${
            security.killSwitch
              ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
              : 'border-slate-800/80 bg-[#0c121d] hover:border-slate-700'
          }`}
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">Kill Switch</h2>
            <p className="text-xs leading-6 text-slate-400">
              مسدودسازی ترافیک خارج از تونل برای جلوگیری از نشت <span className="ltr-mono">IP</span> و <span className="ltr-mono">DNS</span>{'\u200f'}.
            </p>
          </div>
          <ShieldAlert
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              security.killSwitch ? 'text-emerald-400' : 'text-slate-500'
            }`}
            aria-hidden="true"
          />
        </button>
      </section>

      {/* Honest runtime note & recent local session events */}
      <section className="grid gap-3.5 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="surface-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-100">رویدادهای نشست جاری (بدون ثبت ترافیک)</h2>
          {failoverEvents.length === 0 ? (
            <p className="mt-2.5 text-sm text-slate-400">
              هنوز اتصالی برقرار نشده است. هیچ لاگی از مقصد وب‌سایت‌ها یا ترافیک کاربر ذخیره نمی‌شود.
            </p>
          ) : (
            <ul className="mt-2.5 divide-y divide-slate-800/65 text-xs sm:text-sm">
              {failoverEvents.map((ev, idx) => (
                <li key={idx} className="py-2 text-slate-300">
                  {ev}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="surface-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-100">دقت اندازه‌گیری در shahvpn</h2>
          <p className="mt-2.5 text-xs leading-6 text-slate-400 sm:text-sm sm:leading-7">
            تمامی پینگ‌ها، جیتر و درصد <span className="ltr-mono">packet loss</span> به‌صورت ۱۰۰٪ واقعی با اتصال <span className="ltr-mono">TCP Socket</span>، درخواست <span className="ltr-mono">generate_204</span> و تست دانلود ۲۵۶ کیلوبایت اندازه‌گیری می‌شوند. برای عبور واقعی کل ترافیک گوشی از <span className="ltr-mono">TUN</span>، کد کامل اندروید (<span className="ltr-mono">VpnService + tun2socks + libbox</span>) در تب «کد اندروید و هسته» قرار دارد.
          </p>
        </div>
      </section>
    </div>
  );
}
