export enum ProxyProtocol {
  VLESS_REALITY = 'vless_reality',
  VMESS_WS_TLS = 'vmess_ws_tls',
  TROJAN = 'trojan',
  SHADOWSOCKS = 'shadowsocks',
  HYSTERIA2 = 'hysteria2',
  TUIC = 'tuic',
}

export const PROTOCOL_LABELS: Record<ProxyProtocol, string> = {
  [ProxyProtocol.VLESS_REALITY]: 'VLESS + Reality',
  [ProxyProtocol.VMESS_WS_TLS]: 'VMess + WS + TLS',
  [ProxyProtocol.TROJAN]: 'Trojan TLS',
  [ProxyProtocol.SHADOWSOCKS]: 'Shadowsocks',
  [ProxyProtocol.HYSTERIA2]: 'Hysteria2',
  [ProxyProtocol.TUIC]: 'TUIC v5',
};

export type UtlsFingerprint =
  | 'chrome'
  | 'firefox'
  | 'safari'
  | 'ios'
  | 'android'
  | 'edge'
  | 'random';

export type DnsProtocol = 'doh' | 'dot';

export type CoreTarget = 'sing-box' | 'xray';

export type SourceKind =
  | 'api'
  | 'subscription'
  | 'github_cdn'
  | 'alt_domain'
  | 'domain_fronting'
  | 'telegram_email';

export type NodeSourceHealth = 'online' | 'degraded' | 'fallback';

export interface NodeTlsParams {
  enabled: boolean;
  sni: string;
  alpn?: string[];
  fingerprint?: UtlsFingerprint;
  publicKey?: string;
  shortId?: string;
  spiderX?: string;
  wsPath?: string;
  wsHost?: string;
  cdnFrontHost?: string;
  obfs?: 'salamander' | 'none';
  obfsPassword?: string;
  congestionControl?: 'bbr' | 'cubic' | 'new_reno';
}

export interface NodeMetrics {
  tcpPingMs: number;
  tunnelLatencyMs: number;
  packetLossPct: number;
  downloadMbps: number;
  uploadMbps: number;
  stabilityScore: number; // 0..100 across consecutive probes
  jitterMs?: number;
  testedAt: number; // unix ms
  alive: boolean;
  compositeScore: number; // 0..100
  consecutiveSamples: number[];
  probeSource?: 'real_tcp';
  failureReason?: string;
  resolvedIp?: string;
  baseline204Ms?: number;
}

export interface ServerNode {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: ProxyProtocol;
  countryCode: string;
  countryFa: string;
  city: string;
  isp: string;
  credential: string; // UUID or password
  method?: string; // Shadowsocks cipher
  flow?: string; // e.g., xtls-rprx-vision
  sourceKind: SourceKind;
  tls: NodeTlsParams;
  metrics?: NodeMetrics;
}

export interface ScoringWeights {
  ping: number;
  loss: number;
  speed: number;
  stability: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  ping: 0.35,
  loss: 0.25,
  speed: 0.25,
  stability: 0.15,
};

export interface AntiCensorshipSettings {
  utlsFingerprint: UtlsFingerprint;
  fragmentationEnabled: boolean;
  fragmentLength: string; // e.g. "100-200"
  fragmentInterval: string; // e.g. "10-20"
  realityEnabled: boolean;
  cdnFrontingEnabled: boolean;
  cdnFrontHost: string;
  obfuscationEnabled: boolean;
  portRotationEnabled: boolean;
  sniRotationEnabled: boolean;
  sniPool: string[];
  portPool: number[];
}

export interface SecuritySettings {
  autoFailover: boolean;
  autoReconnect: boolean;
  killSwitch: boolean;
  dnsProtocol: DnsProtocol;
  dnsServer: string;
  bootstrapDns: string;
  splitTunnelMode: 'bypass_selected' | 'proxy_only_selected';
  splitTunnelPackages: string[];
  zeroTrafficLogging: boolean;
  autoPruneDead: boolean;
  cacheTtlMinutes: number;
  concurrencyLimit: number;
}

export interface SplitTunnelApp {
  packageName: string;
  labelFa: string;
  category: string;
}

export interface RepositorySource {
  id: string;
  nameFa: string;
  kind: SourceKind;
  endpoint: string;
  priority: number;
  status: NodeSourceHealth;
  lastSyncLabel: string;
  descriptionFa: string;
  nodeCount: number;
}

export interface ParsedSubscriptionResult {
  nodes: ServerNode[];
  errors: string[];
  totalLines: number;
  decodedFromBase64: boolean;
}

export interface DeliverableFile {
  id: string;
  path: string;
  titleFa: string;
  language: 'kotlin' | 'xml' | 'typescript' | 'go' | 'markdown' | 'json';
  group: 'android' | 'backend' | 'desktop' | 'guide';
  descriptionFa: string;
  content: string;
}

export const DEFAULT_ANTI_CENSORSHIP: AntiCensorshipSettings = {
  utlsFingerprint: 'chrome',
  fragmentationEnabled: true,
  fragmentLength: '100-200',
  fragmentInterval: '10-20',
  realityEnabled: true,
  cdnFrontingEnabled: false,
  cdnFrontHost: 'cdn.example-front.net',
  obfuscationEnabled: true,
  portRotationEnabled: false,
  sniRotationEnabled: true,
  sniPool: [
    'www.cloudflare.com',
    'www.microsoft.com',
    'aws.amazon.com',
    'addons.mozilla.org',
    'www.samsung.com',
  ],
  portPool: [443, 8443, 2053, 2083, 2096],
};

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  autoFailover: true,
  autoReconnect: true,
  killSwitch: true,
  dnsProtocol: 'doh',
  dnsServer: 'https://1.1.1.1/dns-query',
  bootstrapDns: '9.9.9.9',
  splitTunnelMode: 'bypass_selected',
  splitTunnelPackages: ['ir.nasim.app', 'com.snapp.passenger', 'ir.shaparak.bank'],
  zeroTrafficLogging: true,
  autoPruneDead: true,
  cacheTtlMinutes: 15,
  concurrencyLimit: 64,
};

export const SAMPLE_ANDROID_APPS: SplitTunnelApp[] = [
  { packageName: 'ir.shaparak.bank', labelFa: 'اپلیکیشن بانکی (شتاب)', category: 'مالی' },
  { packageName: 'com.snapp.passenger', labelFa: 'اسنپ', category: 'حمل‌ونقل' },
  { packageName: 'com.digikala', labelFa: 'دیجی‌کالا', category: 'خرید' },
  { packageName: 'ir.nasim.app', labelFa: 'پیام‌رسان داخلی', category: 'ارتباطی' },
  { packageName: 'org.telegram.messenger', labelFa: 'تلگرام', category: 'ارتباطی' },
  { packageName: 'com.google.android.youtube', labelFa: 'یوتیوب', category: 'رسانه' },
  { packageName: 'com.android.chrome', labelFa: 'مرورگر کروم', category: 'مرورگر' },
  { packageName: 'com.whatsapp', labelFa: 'واتساپ', category: 'ارتباطی' },
];
