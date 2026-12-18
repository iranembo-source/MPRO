import { Shield, Server, SlidersHorizontal, Code2, Power, Stethoscope } from 'lucide-react';

export type AppTab = 'connect' | 'servers' | 'ai' | 'security' | 'deliverables';
export type ConnectionStatus = 'disconnected' | 'testing' | 'connecting' | 'connected' | 'failover';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  connectionStatus: ConnectionStatus;
  onQuickToggle: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof Shield }> = [
  { id: 'connect', label: 'اتصال', shortLabel: 'اتصال', icon: Shield },
  { id: 'servers', label: 'سرورها و تست واقعی', shortLabel: 'سرورها', icon: Server },
  { id: 'ai', label: 'پزشک هوشمند', shortLabel: 'هوش مصنوعی', icon: Stethoscope },
  { id: 'security', label: 'ضدفیلتر و امنیت', shortLabel: 'امنیت', icon: SlidersHorizontal },
  { id: 'deliverables', label: 'کد اندروید و هسته', shortLabel: 'کد و هسته', icon: Code2 },
];

function ShahMark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2.5L4.5 5.6V11.8C4.5 16.4 7.7 20.4 12 21.8C16.3 20.4 19.5 16.4 19.5 11.8V5.6L12 2.5Z"
        stroke="url(#shahShieldGrad)"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M8 13.6L9.1 9.5L12 11.6L14.9 9.5L16 13.6H8Z"
        stroke="#e2c792"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="shahShieldGrad" x1="4.5" y1="2.5" x2="19.5" y2="21.8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34d399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function TopNav({
  activeTab,
  onSelectTab,
  connectionStatus,
  onQuickToggle,
}: TopNavProps) {
  const isBusy =
    connectionStatus === 'connecting' ||
    connectionStatus === 'testing' ||
    connectionStatus === 'failover';
  const isConnected = connectionStatus === 'connected';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#06090f]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[62px] max-w-6xl items-center justify-between gap-4 px-4 sm:gap-6 sm:px-6">
        {/* Zone 1: Bespoke shahvpn emblem & wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('connect')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/25 bg-gradient-to-b from-emerald-500/12 to-slate-900/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <ShahMark />
          </span>
          <span className="ltr-mono text-[15px] font-semibold tracking-tight text-slate-50">
            shah<span className="text-emerald-400">vpn</span>
          </span>
        </button>

        {/* Zone 2: Single-line navigation links */}
        <nav aria-label="بخش‌های اصلی" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 ${
                  active
                    ? 'bg-slate-800/75 text-emerald-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onQuickToggle}
          disabled={isBusy}
          className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 disabled:cursor-wait disabled:opacity-75 ${
            isConnected
              ? 'border border-rose-500/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/18'
              : 'bg-emerald-500 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.2)] hover:bg-emerald-400'
          }`}
        >
          <Power className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isConnected
              ? 'قطع اتصال'
              : connectionStatus === 'testing'
              ? 'تست واقعی...'
              : connectionStatus === 'connecting'
              ? 'در حال اتصال...'
              : connectionStatus === 'failover'
              ? 'جابجایی سرور...'
              : 'اتصال هوشمند'}
          </span>
        </button>
      </div>

      {/* Compact mobile & tablet navigation row */}
      <nav
        aria-label="منوی موبایل"
        className="grid grid-cols-5 gap-1 border-t border-slate-800/65 px-2 py-1.5 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-md px-0.5 py-1.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-slate-800/80 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
