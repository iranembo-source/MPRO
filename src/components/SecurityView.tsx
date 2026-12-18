import { useState } from 'react';
import { Lock, RotateCw, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import {
  SAMPLE_ANDROID_APPS,
  type AntiCensorshipSettings,
  type SecuritySettings,
  type UtlsFingerprint,
} from '../../shared/vpnTypes.ts';

interface SecurityViewProps {
  antiCensorship: AntiCensorshipSettings;
  security: SecuritySettings;
  rotationStep: number;
  vaultMeta: { exists: boolean; updatedAt: number | null; nodeCount: number };
  onAntiCensorshipChange: (next: AntiCensorshipSettings) => void;
  onSecurityChange: (next: SecuritySettings) => void;
  onRotateNow: () => void;
  onSaveVault: (passphrase: string) => Promise<{ ok: boolean; message: string }>;
  onLoadVault: (passphrase: string) => Promise<{ ok: boolean; message: string }>;
  onWipeVault: () => void;
}

const UTLS_OPTIONS: UtlsFingerprint[] = [
  'chrome',
  'firefox',
  'safari',
  'ios',
  'android',
  'edge',
  'random',
];

export function SecurityView({
  antiCensorship,
  security,
  rotationStep,
  vaultMeta,
  onAntiCensorshipChange,
  onSecurityChange,
  onRotateNow,
  onSaveVault,
  onLoadVault,
  onWipeVault,
}: SecurityViewProps) {
  const [passphrase, setPassphrase] = useState('');
  const [vaultNotice, setVaultNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [vaultBusy, setVaultBusy] = useState(false);

  const toggleApp = (pkg: string) => {
    const exists = security.splitTunnelPackages.includes(pkg);
    const nextPackages = exists
      ? security.splitTunnelPackages.filter((p) => p !== pkg)
      : [...security.splitTunnelPackages, pkg];
    onSecurityChange({ ...security, splitTunnelPackages: nextPackages });
  };

  const handleSave = async () => {
    setVaultBusy(true);
    setVaultNotice(null);
    const res = await onSaveVault(passphrase);
    setVaultNotice(res);
    setVaultBusy(false);
  };

  const handleLoad = async () => {
    setVaultBusy(true);
    setVaultNotice(null);
    const res = await onLoadVault(passphrase);
    setVaultNotice(res);
    setVaultBusy(false);
  };

  const activeSni =
    antiCensorship.sniPool.length > 0
      ? antiCensorship.sniPool[rotationStep % antiCensorship.sniPool.length]
      : '—';
  const activePort =
    antiCensorship.portPool.length > 0
      ? antiCensorship.portPool[rotationStep % antiCensorship.portPool.length]
      : 443;

  return (
    <div className="space-y-6">
      {/* Anti-censorship engine */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">تنظیمات ضدفیلترینگ و مخفی‌سازی</h1>
            <p className="mt-1 text-sm text-slate-400">
              تمام تغییرات زیر به‌طور مستقیم روی خروجی کانفیگ <span className="ltr-mono">sing-box</span> و <span className="ltr-mono">Xray-core</span> اعمال می‌شوند.
            </p>
          </div>
          <button
            type="button"
            onClick={onRotateNow}
            className="flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-emerald-500/60 hover:text-emerald-200"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            <span>چرخش فوری SNI و پورت</span>
          </button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {/* uTLS & Reality & Fragment */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="utls-select" className="block text-sm font-medium text-slate-200">
                جعل اثر انگشت TLS (uTLS Fingerprint)
              </label>
              <div className="relative">
                <select
                  id="utls-select"
                  value={antiCensorship.utlsFingerprint}
                  onChange={(e) =>
                    onAntiCensorshipChange({
                      ...antiCensorship,
                      utlsFingerprint: e.target.value as UtlsFingerprint,
                    })
                  }
                  className="ltr-block w-full appearance-none rounded-lg border border-slate-700 bg-[#090d14] py-2 pr-8 pl-3 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {UTLS_OPTIONS.map((fp) => (
                    <option key={fp} value={fp}>
                      {fp}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  ▾
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-[#090d14] p-3.5">
                <input
                  type="checkbox"
                  checked={antiCensorship.realityEnabled}
                  onChange={(e) =>
                    onAntiCensorshipChange({ ...antiCensorship, realityEnabled: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-100">Reality</span>
                  <span className="block text-xs text-slate-400">پنهان‌سازی گواهی سرور پشت دامنه‌ی واقعی</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-[#090d14] p-3.5">
                <input
                  type="checkbox"
                  checked={antiCensorship.obfuscationEnabled}
                  onChange={(e) =>
                    onAntiCensorshipChange({ ...antiCensorship, obfuscationEnabled: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-100">مخفی‌سازی ترافیک</span>
                  <span className="block text-xs text-slate-400">Salamander / Padding برای عبور از DPI</span>
                </span>
              </label>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#090d14] p-4 space-y-3">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={antiCensorship.fragmentationEnabled}
                  onChange={(e) =>
                    onAntiCensorshipChange({
                      ...antiCensorship,
                      fragmentationEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                <span className="text-sm font-medium text-slate-100">
                  تکه‌تکه کردن بسته‌ی TLS (Fragmentation)
                </span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="frag-len" className="block text-xs text-slate-400">
                    طول قطعه (بایت)
                  </label>
                  <input
                    id="frag-len"
                    type="text"
                    dir="ltr"
                    value={antiCensorship.fragmentLength}
                    onChange={(e) =>
                      onAntiCensorshipChange({ ...antiCensorship, fragmentLength: e.target.value })
                    }
                    className="ltr-block mt-1 w-full rounded-lg border border-slate-700 bg-[#0d131f] px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="frag-int" className="block text-xs text-slate-400">
                    فاصله (میلی‌ثانیه)
                  </label>
                  <input
                    id="frag-int"
                    type="text"
                    dir="ltr"
                    value={antiCensorship.fragmentInterval}
                    onChange={(e) =>
                      onAntiCensorshipChange({ ...antiCensorship, fragmentInterval: e.target.value })
                    }
                    className="ltr-block mt-1 w-full rounded-lg border border-slate-700 bg-[#0d131f] px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* CDN Fronting & Rotation */}
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#090d14] p-4 space-y-3">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={antiCensorship.cdnFrontingEnabled}
                  onChange={(e) =>
                    onAntiCensorshipChange({
                      ...antiCensorship,
                      cdnFrontingEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
                <span className="text-sm font-medium text-slate-100">CDN Fronting / Host Header</span>
              </label>
              <div>
                <label htmlFor="cdn-host" className="block text-xs text-slate-400">
                  دامنه‌ی میانی CDN
                </label>
                <input
                  id="cdn-host"
                  type="text"
                  dir="ltr"
                  value={antiCensorship.cdnFrontHost}
                  onChange={(e) =>
                    onAntiCensorshipChange({ ...antiCensorship, cdnFrontHost: e.target.value })
                  }
                  className="ltr-block mt-1 w-full rounded-lg border border-slate-700 bg-[#0d131f] px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#090d14] p-4 space-y-3">
              <div className="flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={antiCensorship.sniRotationEnabled}
                    onChange={(e) =>
                      onAntiCensorshipChange({
                        ...antiCensorship,
                        sniRotationEnabled: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span>چرخش تصادفی SNI</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={antiCensorship.portRotationEnabled}
                    onChange={(e) =>
                      onAntiCensorshipChange({
                        ...antiCensorship,
                        portRotationEnabled: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span>چرخش پورت</span>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                <span>
                  SNI نوبت فعلی: <span className="ltr-mono text-emerald-300">{activeSni}</span>
                </span>
                <span>
                  پورت نوبت فعلی: <span className="ltr-mono text-sky-300">{activePort}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secure DNS & Split Tunneling */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-100">DNS امن (DoH / DoT) و حریم خصوصی</h2>
          <div className="flex gap-2">
            {(['doh', 'dot'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onSecurityChange({ ...security, dnsProtocol: mode })}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  security.dnsProtocol === mode
                    ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-300'
                    : 'border-slate-700 bg-[#090d14] text-slate-300 hover:border-slate-500'
                }`}
              >
                <span className="ltr-mono">{mode === 'doh' ? 'DNS over HTTPS (DoH)' : 'DNS over TLS (DoT)'}</span>
              </button>
            ))}
          </div>
          <div className="space-y-3">
            <div>
              <label htmlFor="dns-endpoint" className="block text-xs text-slate-400">
                آدرس سرور DNS امن
              </label>
              <input
                id="dns-endpoint"
                type="text"
                dir="ltr"
                value={security.dnsServer}
                onChange={(e) => onSecurityChange({ ...security, dnsServer: e.target.value })}
                className="ltr-block mt-1 w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bootstrap-dns" className="block text-xs text-slate-400">
                Bootstrap DNS
              </label>
              <input
                id="bootstrap-dns"
                type="text"
                dir="ltr"
                value={security.bootstrapDns}
                onChange={(e) => onSecurityChange({ ...security, bootstrapDns: e.target.value })}
                className="ltr-block mt-1 w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 border-t border-slate-800/80 pt-4">
            <input
              type="checkbox"
              checked={security.zeroTrafficLogging}
              onChange={(e) =>
                onSecurityChange({ ...security, zeroTrafficLogging: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 accent-emerald-500"
            />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-medium text-slate-100">
                <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>بدون لاگ‌گیری از ترافیک کاربر (Zero-Log)</span>
              </span>
              <span className="mt-0.5 block text-xs leading-6 text-slate-400">
                غیرفعال‌سازی کامل log.access و log.error در هسته‌ی VPN و هدر no-store در سرور.
              </span>
            </span>
          </label>
        </div>

        {/* Split Tunneling */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-slate-100">Split Tunneling (انتخاب برنامه‌ها)</h2>
            <div className="relative">
              <select
                aria-label="حالت تونل‌سازی تفکیکی"
                value={security.splitTunnelMode}
                onChange={(e) =>
                  onSecurityChange({
                    ...security,
                    splitTunnelMode: e.target.value as SecuritySettings['splitTunnelMode'],
                  })
                }
                className="appearance-none rounded-lg border border-slate-700 bg-[#090d14] py-1.5 pr-3 pl-7 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="bypass_selected">عبور مستقیم برنامه‌های انتخابی</option>
                <option value="proxy_only_selected">فقط برنامه‌های انتخابی از VPN</option>
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                ▾
              </span>
            </div>
          </div>

          <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#090d14]">
            {SAMPLE_ANDROID_APPS.map((app) => {
              const checked = security.splitTunnelPackages.includes(app.packageName);
              return (
                <label
                  key={app.packageName}
                  className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-800/35"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleApp(app.packageName)}
                      className="h-4 w-4 accent-emerald-500"
                    />
                    <div>
                      <div className="text-sm text-slate-100">{app.labelFa}</div>
                      <div className="ltr-mono text-[11px] text-slate-500">{app.packageName}</div>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400">{app.category}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* Real Web Crypto AES-256-GCM Encrypted Vault */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d131f] p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">خزانه‌ی رمزنگاری‌شده‌ی سرورها (AES-256-GCM)</h2>
            <p className="mt-1 text-sm text-slate-400">
              لیست سرورها و تنظیمات با کلید مشتق‌شده از <span className="ltr-mono">PBKDF2 (120,000 rounds)</span> به‌صورت واقعی رمزنگاری و در مرورگر ذخیره می‌شوند.
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {vaultMeta.exists
              ? `ذخیره‌شده: ${vaultMeta.nodeCount} سرور`
              : 'هنوز ذخیره‌ای انجام نشده'}
          </span>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="vault-pass" className="block text-xs font-medium text-slate-300">
              رمز عبور خزانه (حداقل ۴ کاراکتر، هرگز ارسال یا لاگ نمی‌شود)
            </label>
            <input
              id="vault-pass"
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="رمز عبور دلخواه..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={vaultBusy || passphrase.length < 4}
              onClick={handleSave}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>رمزنگاری و ذخیره</span>
            </button>
            <button
              type="button"
              disabled={vaultBusy || !vaultMeta.exists || passphrase.length < 4}
              onClick={handleLoad}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Unlock className="h-4 w-4" aria-hidden="true" />
              <span>رمزگشایی</span>
            </button>
            <button
              type="button"
              disabled={!vaultMeta.exists}
              onClick={() => {
                onWipeVault();
                setVaultNotice({ ok: true, message: 'خزانه‌ی رمزنگاری‌شده با موفقیت پاک شد.' });
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-rose-300 hover:border-rose-500/50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>پاک‌سازی</span>
            </button>
          </div>
        </div>

        {vaultNotice && (
          <p className={`mt-3 text-sm ${vaultNotice.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {vaultNotice.message}
          </p>
        )}
      </section>
    </div>
  );
}
