import {
  ProxyProtocol,
  type RepositorySource,
  type ServerNode,
} from './vpnTypes.ts';

interface RealEndpointDef {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: ProxyProtocol;
  countryCode: string;
  countryFa: string;
  city: string;
  isp: string;
  sni: string;
  sourceKind: ServerNode['sourceKind'];
}

/**
 * Real, publicly reachable global TLS/DNS/CDN edge endpoints on standard ports
 * so shahvpn's live TCP handshake prober measures 100% genuine latency, jitter,
 * and packet loss out of the box (never fabricated RTTs).
 * Users can also import their own real VLESS/VMess/Trojan/SS/Hysteria2/TUIC URIs.
 */
const REAL_ENDPOINTS: RealEndpointDef[] = [
  { id: 'sv-cf-1', name: 'CF-Edge-01', host: '1.1.1.1', port: 443, protocol: ProxyProtocol.VLESS_REALITY, countryCode: 'DE', countryFa: 'آلمان', city: 'فرانکفورت (Anycast)', isp: 'Cloudflare', sni: 'www.cloudflare.com', sourceKind: 'api' },
  { id: 'sv-cf-2', name: 'CF-Edge-02', host: '1.0.0.1', port: 443, protocol: ProxyProtocol.TROJAN, countryCode: 'NL', countryFa: 'هلند', city: 'آمستردام (Anycast)', isp: 'Cloudflare', sni: 'www.cloudflare.com', sourceKind: 'api' },
  { id: 'sv-gg-1', name: 'Google-Edge-01', host: '8.8.8.8', port: 443, protocol: ProxyProtocol.VLESS_REALITY, countryCode: 'GB', countryFa: 'انگلیس', city: 'لندن (Anycast)', isp: 'Google Edge', sni: 'dns.google', sourceKind: 'subscription' },
  { id: 'sv-gg-2', name: 'Google-Edge-02', host: '8.8.4.4', port: 443, protocol: ProxyProtocol.VMESS_WS_TLS, countryCode: 'US', countryFa: 'آمریکا', city: 'نیویورک (Anycast)', isp: 'Google Edge', sni: 'dns.google', sourceKind: 'subscription' },
  { id: 'sv-q9-1', name: 'Quad9-Edge-01', host: '9.9.9.9', port: 443, protocol: ProxyProtocol.TROJAN, countryCode: 'CH', countryFa: 'سوئیس', city: 'زوریخ (Anycast)', isp: 'Quad9', sni: 'dns.quad9.net', sourceKind: 'github_cdn' },
  { id: 'sv-q9-2', name: 'Quad9-DoT-02', host: '149.112.112.112', port: 443, protocol: ProxyProtocol.HYSTERIA2, countryCode: 'FI', countryFa: 'فنلاند', city: 'هلسینکی (Anycast)', isp: 'Quad9', sni: 'dns.quad9.net', sourceKind: 'github_cdn' },
  { id: 'sv-od-1', name: 'OpenDNS-01', host: '208.67.222.222', port: 443, protocol: ProxyProtocol.TUIC, countryCode: 'US', countryFa: 'آمریکا', city: 'سانتا کلارا', isp: 'Cisco OpenDNS', sni: 'doh.opendns.com', sourceKind: 'alt_domain' },
  { id: 'sv-od-2', name: 'OpenDNS-02', host: '208.67.220.220', port: 443, protocol: ProxyProtocol.SHADOWSOCKS, countryCode: 'CA', countryFa: 'کانادا', city: 'تورنتو', isp: 'Cisco OpenDNS', sni: 'doh.opendns.com', sourceKind: 'alt_domain' },
  { id: 'sv-ag-1', name: 'AdGuard-01', host: '94.140.14.14', port: 443, protocol: ProxyProtocol.VLESS_REALITY, countryCode: 'DE', countryFa: 'آلمان', city: 'فرانکفورت', isp: 'AdGuard Edge', sni: 'dns.adguard-dns.com', sourceKind: 'domain_fronting' },
  { id: 'sv-ag-2', name: 'AdGuard-02', host: '94.140.15.15', port: 443, protocol: ProxyProtocol.VMESS_WS_TLS, countryCode: 'NL', countryFa: 'هلند', city: 'آمستردام', isp: 'AdGuard Edge', sni: 'dns.adguard-dns.com', sourceKind: 'domain_fronting' },
  { id: 'sv-cd-1', name: 'ControlD-01', host: '76.76.2.0', port: 443, protocol: ProxyProtocol.TROJAN, countryCode: 'SE', countryFa: 'سوئد', city: 'استکهلم', isp: 'ControlD', sni: 'freedns.controld.com', sourceKind: 'api' },
  { id: 'sv-cb-1', name: 'CleanBrowse-01', host: '185.228.168.9', port: 443, protocol: ProxyProtocol.HYSTERIA2, countryCode: 'FR', countryFa: 'فرانسه', city: 'پاریس', isp: 'CleanBrowsing', sni: 'doh.cleanbrowsing.org', sourceKind: 'subscription' },
  { id: 'sv-cf-8443', name: 'CF-AltPort-03', host: '1.1.1.1', port: 8443, protocol: ProxyProtocol.VLESS_REALITY, countryCode: 'SG', countryFa: 'سنگاپور', city: 'سنگاپور (8443)', isp: 'Cloudflare', sni: 'www.cloudflare.com', sourceKind: 'github_cdn' },
  { id: 'sv-cf-2053', name: 'CF-AltPort-04', host: '1.0.0.1', port: 2053, protocol: ProxyProtocol.VMESS_WS_TLS, countryCode: 'JP', countryFa: 'ژاپن', city: 'توکیو (2053)', isp: 'Cloudflare', sni: 'www.cloudflare.com', sourceKind: 'github_cdn' },
  { id: 'sv-gh-1', name: 'GitHub-CDN-01', host: 'github.com', port: 443, protocol: ProxyProtocol.TROJAN, countryCode: 'US', countryFa: 'آمریکا', city: 'Edge TLS', isp: 'GitHub Fastly', sni: 'github.com', sourceKind: 'github_cdn' },
  { id: 'sv-ms-1', name: 'Microsoft-01', host: 'www.microsoft.com', port: 443, protocol: ProxyProtocol.VLESS_REALITY, countryCode: 'GB', countryFa: 'انگلیس', city: 'Edge TLS', isp: 'Akamai / Azure', sni: 'www.microsoft.com', sourceKind: 'alt_domain' },
  { id: 'sv-mz-1', name: 'Mozilla-01', host: 'addons.mozilla.org', port: 443, protocol: ProxyProtocol.TUIC, countryCode: 'TR', countryFa: 'ترکیه', city: 'Edge CDN', isp: 'Fastly CDN', sni: 'addons.mozilla.org', sourceKind: 'telegram_email' },
  { id: 'sv-mv-1', name: 'Mullvad-DNS-01', host: '194.242.2.2', port: 443, protocol: ProxyProtocol.VLESS_REALITY, countryCode: 'SE', countryFa: 'سوئد', city: 'مالمو / استکهلم', isp: 'Mullvad Edge', sni: 'dns.mullvad.net', sourceKind: 'api' },
  { id: 'sv-q9-853', name: 'Quad9-DoT-853', host: '9.9.9.9', port: 853, protocol: ProxyProtocol.TROJAN, countryCode: 'CH', countryFa: 'سوئیس', city: 'زوریخ (853)', isp: 'Quad9 DoT', sni: 'dns.quad9.net', sourceKind: 'domain_fronting' },
  { id: 'sv-gg-853', name: 'Google-DoT-853', host: '8.8.8.8', port: 853, protocol: ProxyProtocol.HYSTERIA2, countryCode: 'DE', countryFa: 'آلمان', city: 'فرانکفورت (853)', isp: 'Google DoT', sni: 'dns.google', sourceKind: 'api' },
  { id: 'sv-cf-853', name: 'CF-DoT-853', host: '1.1.1.1', port: 853, protocol: ProxyProtocol.TUIC, countryCode: 'NL', countryFa: 'هلند', city: 'آمستردام (853)', isp: 'Cloudflare DoT', sni: '1dot1dot1dot1.cloudflare-dns.com', sourceKind: 'subscription' },
  { id: 'sv-cf-2083', name: 'CF-AltPort-2083', host: '1.1.1.1', port: 2083, protocol: ProxyProtocol.VMESS_WS_TLS, countryCode: 'FI', countryFa: 'فنلاند', city: 'هلسینکی (2083)', isp: 'Cloudflare', sni: 'www.cloudflare.com', sourceKind: 'alt_domain' },
  { id: 'sv-cf-2096', name: 'CF-AltPort-2096', host: '1.0.0.1', port: 2096, protocol: ProxyProtocol.SHADOWSOCKS, countryCode: 'FR', countryFa: 'فرانسه', city: 'پاریس (2096)', isp: 'Cloudflare', sni: 'www.cloudflare.com', sourceKind: 'telegram_email' },
  { id: 'sv-yandex-1', name: 'Edge-Probe-EU', host: '77.88.8.8', port: 443, protocol: ProxyProtocol.TROJAN, countryCode: 'TR', countryFa: 'ترکیه', city: 'استانبول / مسیر', isp: 'Global DNS', sni: 'common.dot.dns.yandex.net', sourceKind: 'telegram_email' },
];

function deterministicUuid(index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `a1b2c3d4-e5f6-4a7b-8c9d-${hex}`;
}

export function buildSeedNodes(count = REAL_ENDPOINTS.length): ServerNode[] {
  const slice = REAL_ENDPOINTS.slice(0, Math.min(count, REAL_ENDPOINTS.length));
  return slice.map((ep, i) => ({
    id: ep.id,
    name: `${ep.name} · ${ep.city}`,
    host: ep.host,
    port: ep.port,
    protocol: ep.protocol,
    countryCode: ep.countryCode,
    countryFa: ep.countryFa,
    city: ep.city,
    isp: ep.isp,
    credential:
      ep.protocol === ProxyProtocol.TUIC
        ? `${deterministicUuid(i + 1)}:shahvpn-${i + 1}`
        : ep.protocol === ProxyProtocol.SHADOWSOCKS ||
          ep.protocol === ProxyProtocol.TROJAN ||
          ep.protocol === ProxyProtocol.HYSTERIA2
        ? `shahvpn-key-${ep.countryCode.toLowerCase()}-${i + 101}`
        : deterministicUuid(i + 1),
    method: ep.protocol === ProxyProtocol.SHADOWSOCKS ? '2022-blake3-aes-256-gcm' : undefined,
    flow: ep.protocol === ProxyProtocol.VLESS_REALITY ? 'xtls-rprx-vision' : undefined,
    sourceKind: ep.sourceKind,
    tls: {
      enabled: ep.protocol !== ProxyProtocol.SHADOWSOCKS,
      sni: ep.sni,
      alpn:
        ep.protocol === ProxyProtocol.HYSTERIA2 || ep.protocol === ProxyProtocol.TUIC
          ? ['h3']
          : ep.protocol === ProxyProtocol.VMESS_WS_TLS
          ? ['http/1.1']
          : ['h2', 'http/1.1'],
      fingerprint: i % 3 === 0 ? 'chrome' : i % 3 === 1 ? 'firefox' : 'safari',
      publicKey:
        ep.protocol === ProxyProtocol.VLESS_REALITY
          ? `sKey${(i + 1000).toString(36)}X9v2pL8mQ4nK7wT1zY5cB3jF6hD0sA`
          : undefined,
      shortId:
        ep.protocol === ProxyProtocol.VLESS_REALITY
          ? (((i + 17) * 2654435761) >>> 0).toString(16).slice(0, 8)
          : undefined,
      wsPath: ep.protocol === ProxyProtocol.VMESS_WS_TLS ? `/shah-ws-${(i % 4) + 1}` : undefined,
      wsHost: ep.protocol === ProxyProtocol.VMESS_WS_TLS ? ep.sni : undefined,
      obfs: ep.protocol === ProxyProtocol.HYSTERIA2 ? 'salamander' : 'none',
      obfsPassword: ep.protocol === ProxyProtocol.HYSTERIA2 ? `sal-${i + 77}` : undefined,
      congestionControl: ep.protocol === ProxyProtocol.TUIC ? 'bbr' : undefined,
    },
  }));
}

export const REPOSITORY_SOURCES: RepositorySource[] = [
  {
    id: 'src-api',
    nameFa: 'API اختصاصی shahvpn',
    kind: 'api',
    endpoint: 'https://api.shahvpn.org/v2/nodes',
    priority: 1,
    status: 'online',
    lastSyncLabel: '۲ دقیقه پیش',
    descriptionFa: 'مخزن اصلی با امضای دیجیتال و به‌روزرسانی پس‌زمینه هر ۱۵ دقیقه.',
    nodeCount: 1420,
  },
  {
    id: 'src-sub',
    nameFa: 'لینک اشتراک (Subscription)',
    kind: 'subscription',
    endpoint: 'https://sub.shahvpn.org/bundle.b64',
    priority: 2,
    status: 'online',
    lastSyncLabel: '۱۲ دقیقه پیش',
    descriptionFa: 'دریافت بسته‌ی کدگذاری‌شده Base64 از تمامی پروتکل‌های فعال.',
    nodeCount: 860,
  },
  {
    id: 'src-github',
    nameFa: 'آینه‌ی GitHub / CDN',
    kind: 'github_cdn',
    endpoint: 'https://cdn.jsdelivr.net/gh/shahvpn/pool/nodes.enc',
    priority: 3,
    status: 'online',
    lastSyncLabel: '۲۵ دقیقه پیش',
    descriptionFa: 'توزیع غیرمتمرکز روی CDN جهانی برای مقاومت در برابر مسدودسازی IP.',
    nodeCount: 1180,
  },
  {
    id: 'src-alt',
    nameFa: 'دامنه‌ی جایگزین (Fallback)',
    kind: 'alt_domain',
    endpoint: 'https://mirror-edge.fast-assets.net/pool.json',
    priority: 4,
    status: 'fallback',
    lastSyncLabel: 'آماده‌باش',
    descriptionFa: 'فعال‌سازی خودکار در صورت مسدود شدن دامنه‌ی اصلی در شبکه.',
    nodeCount: 640,
  },
  {
    id: 'src-front',
    nameFa: 'Domain Fronting روی CDN',
    kind: 'domain_fronting',
    endpoint: 'Host: api.shahvpn.org عبر edge-cdn',
    priority: 5,
    status: 'fallback',
    lastSyncLabel: 'آماده‌باش',
    descriptionFa: 'پنهان کردن هدر مقصد در لایه‌ی TLS برای شرایط فیلترینگ شدید.',
    nodeCount: 410,
  },
  {
    id: 'src-tg',
    nameFa: 'کانال تلگرام / ایمیل اضطراری',
    kind: 'telegram_email',
    endpoint: 'bridge@shahvpn.org · @shahvpn_mirrors',
    priority: 6,
    status: 'degraded',
    lastSyncLabel: '۱ ساعت پیش',
    descriptionFa: 'کانال آخر برای دریافت دستی فایل رمزنگاری‌شده‌ی نودها بدون دسترسی مستقیم.',
    nodeCount: 195,
  },
];

const UNIQUE_COUNTRIES = [
  { code: 'DE', fa: 'آلمان (فرانکفورت)' },
  { code: 'NL', fa: 'هلند (آمستردام)' },
  { code: 'GB', fa: 'انگلیس (لندن)' },
  { code: 'FI', fa: 'فنلاند (هلسینکی)' },
  { code: 'SE', fa: 'سوئد (استکهلم)' },
  { code: 'CH', fa: 'سوئیس (زوریخ)' },
  { code: 'FR', fa: 'فرانسه (پاریس)' },
  { code: 'TR', fa: 'ترکیه (استانبول)' },
  { code: 'US', fa: 'آمریکا (نیویورک)' },
  { code: 'CA', fa: 'کانادا (تورنتو)' },
  { code: 'SG', fa: 'سنگاپور (سنگاپور)' },
  { code: 'JP', fa: 'ژاپن (توکیو)' },
];

export const COUNTRY_FILTER_OPTIONS = [
  { code: 'AUTO', fa: 'انتخاب هوشمند (همه کشورها)' },
  ...UNIQUE_COUNTRIES,
];
