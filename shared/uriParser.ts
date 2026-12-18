import {
  type ParsedSubscriptionResult,
  ProxyProtocol,
  type ServerNode,
  type UtlsFingerprint,
} from './vpnTypes.ts';

const VALID_UTLS: Set<string> = new Set([
  'chrome',
  'firefox',
  'safari',
  'ios',
  'android',
  'edge',
  'random',
]);

function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidHost(host: string): boolean {
  const trimmed = host.trim();
  if (!trimmed || trimmed.length > 253) return false;
  if (/\s/.test(trimmed)) return false;
  // Reject wildcard/scheme injection
  if (trimmed.includes('/') || trimmed.includes('\\')) return false;
  return true;
}

function sanitizeFingerprint(fp?: string | null): UtlsFingerprint {
  const lower = (fp ?? '').toLowerCase();
  return (VALID_UTLS.has(lower) ? lower : 'chrome') as UtlsFingerprint;
}

function decodeBase64Safe(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function looksLikeBase64Subscription(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    /^(vless|vmess|trojan|ss|hysteria2|hy2|tuic):\/\//im.test(trimmed)
  ) {
    return false;
  }
  const compact = trimmed.replace(/\s+/g, '');
  return compact.length >= 16 && /^[A-Za-z0-9+/=_-]+$/.test(compact);
}

function makeNodeId(protocol: ProxyProtocol, host: string, port: number, index: number): string {
  const cleanHost = host.replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 24);
  return `imp-${protocol}-${cleanHost}-${port}-${index}`;
}

function inferCountryFromRemark(remark: string): { code: string; fa: string; city: string } {
  const upper = remark.toUpperCase();
  if (upper.includes('DE') || upper.includes('FRANKFURT') || upper.includes('آلمان')) {
    return { code: 'DE', fa: 'آلمان', city: 'فرانکفورت' };
  }
  if (upper.includes('NL') || upper.includes('AMSTERDAM') || upper.includes('هلند')) {
    return { code: 'NL', fa: 'هلند', city: 'آمستردام' };
  }
  if (upper.includes('GB') || upper.includes('UK') || upper.includes('LONDON') || upper.includes('انگلیس')) {
    return { code: 'GB', fa: 'انگلیس', city: 'لندن' };
  }
  if (upper.includes('US') || upper.includes('AMERICA') || upper.includes('آمریکا')) {
    return { code: 'US', fa: 'آمریکا', city: 'نیویورک' };
  }
  if (upper.includes('FI') || upper.includes('HELSINKI') || upper.includes('فنلاند')) {
    return { code: 'FI', fa: 'فنلاند', city: 'هلسینکی' };
  }
  if (upper.includes('SE') || upper.includes('STOCKHOLM') || upper.includes('سوئد')) {
    return { code: 'SE', fa: 'سوئد', city: 'استکهلم' };
  }
  if (upper.includes('CH') || upper.includes('ZURICH') || upper.includes('سوئیس')) {
    return { code: 'CH', fa: 'سوئیس', city: 'زوریخ' };
  }
  if (upper.includes('FR') || upper.includes('PARIS') || upper.includes('فرانسه')) {
    return { code: 'FR', fa: 'فرانسه', city: 'پاریس' };
  }
  if (upper.includes('SG') || upper.includes('SINGAPORE') || upper.includes('سنگاپور')) {
    return { code: 'SG', fa: 'سنگاپور', city: 'سنگاپور' };
  }
  if (upper.includes('JP') || upper.includes('TOKYO') || upper.includes('ژاپن')) {
    return { code: 'JP', fa: 'ژاپن', city: 'توکیو' };
  }
  if (upper.includes('TR') || upper.includes('ISTANBUL') || upper.includes('ترکیه')) {
    return { code: 'TR', fa: 'ترکیه', city: 'استانبول' };
  }
  if (upper.includes('CA') || upper.includes('TORONTO') || upper.includes('کانادا')) {
    return { code: 'CA', fa: 'کانادا', city: 'تورنتو' };
  }
  return { code: 'ZZ', fa: 'واردشده', city: 'نامشخص' };
}

function safeDecodeComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseSingleProxyUri(rawLine: string, index = 0): ServerNode | null {
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) return null;

  // VMess JSON-in-base64 format
  if (line.toLowerCase().startsWith('vmess://')) {
    const payload = line.slice('vmess://'.length).trim();
    const decoded = decodeBase64Safe(payload);
    if (!decoded) return null;
    try {
      const json = JSON.parse(decoded) as Record<string, unknown>;
      const host = String(json.add ?? '').trim();
      const port = Number(json.port);
      const id = String(json.id ?? '').trim();
      if (!isValidHost(host) || !isValidPort(port) || !id) return null;
      const remark = String(json.ps ?? `VMess-${host}`).trim();
      const country = inferCountryFromRemark(remark);
      const sni = String(json.sni || json.host || host).trim();
      const tlsEnabled = String(json.tls ?? 'tls').toLowerCase() !== 'none';
      return {
        id: makeNodeId(ProxyProtocol.VMESS_WS_TLS, host, port, index),
        name: remark,
        host,
        port,
        protocol: ProxyProtocol.VMESS_WS_TLS,
        countryCode: country.code,
        countryFa: country.fa,
        city: country.city,
        isp: String(json.host ? 'CDN / WS' : 'Imported').trim(),
        credential: id,
        sourceKind: 'subscription',
        tls: {
          enabled: tlsEnabled,
          sni,
          alpn: json.alpn ? String(json.alpn).split(',').map((s) => s.trim()).filter(Boolean) : ['http/1.1'],
          fingerprint: sanitizeFingerprint(String(json.fp ?? 'chrome')),
          wsPath: String(json.path ?? '/ws'),
          wsHost: String(json.host ?? sni),
        },
      };
    } catch {
      return null;
    }
  }

  // Standard URL-style protocols: vless, trojan, hysteria2, hy2, tuic, ss
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(line);
  } catch {
    return null;
  }

  const scheme = parsedUrl.protocol.replace(':', '').toLowerCase();
  const host = parsedUrl.hostname.replace(/^\[|\]$/g, '');
  const port = Number(parsedUrl.port || '443');
  const remark = safeDecodeComponent(parsedUrl.hash.replace(/^#/, '')).trim();
  const country = inferCountryFromRemark(remark);

  if (!isValidHost(host) || !isValidPort(port)) return null;

  if (scheme === 'vless') {
    const uuid = safeDecodeComponent(parsedUrl.username).trim();
    if (!uuid) return null;
    const params = parsedUrl.searchParams;
    const security = (params.get('security') ?? 'reality').toLowerCase();
    const sni = params.get('sni') ?? params.get('peer') ?? host;
    const pbk = params.get('pbk') ?? undefined;
    const sid = params.get('sid') ?? undefined;
    const spx = params.get('spx') ?? undefined;
    const fp = sanitizeFingerprint(params.get('fp'));
    const flow = params.get('flow') ?? undefined;
    const type = (params.get('type') ?? 'tcp').toLowerCase();

    return {
      id: makeNodeId(ProxyProtocol.VLESS_REALITY, host, port, index),
      name: remark || `VLESS-${host}`,
      host,
      port,
      protocol: ProxyProtocol.VLESS_REALITY,
      countryCode: country.code,
      countryFa: country.fa,
      city: country.city,
      isp: security === 'reality' ? 'Reality Edge' : 'TLS Edge',
      credential: uuid,
      flow,
      sourceKind: 'subscription',
      tls: {
        enabled: security !== 'none',
        sni,
        fingerprint: fp,
        publicKey: pbk,
        shortId: sid,
        spiderX: spx,
        wsPath: type === 'ws' ? (params.get('path') ?? '/') : undefined,
        wsHost: type === 'ws' ? (params.get('host') ?? sni) : undefined,
        alpn: params.get('alpn')?.split(',').filter(Boolean),
      },
    };
  }

  if (scheme === 'trojan') {
    const password = safeDecodeComponent(parsedUrl.username).trim();
    if (!password) return null;
    const params = parsedUrl.searchParams;
    const sni = params.get('sni') ?? params.get('peer') ?? host;
    return {
      id: makeNodeId(ProxyProtocol.TROJAN, host, port, index),
      name: remark || `Trojan-${host}`,
      host,
      port,
      protocol: ProxyProtocol.TROJAN,
      countryCode: country.code,
      countryFa: country.fa,
      city: country.city,
      isp: 'Trojan TLS',
      credential: password,
      sourceKind: 'subscription',
      tls: {
        enabled: true,
        sni,
        fingerprint: sanitizeFingerprint(params.get('fp')),
        alpn: params.get('alpn')?.split(',').filter(Boolean) ?? ['h2', 'http/1.1'],
        wsPath: params.get('type') === 'ws' ? (params.get('path') ?? '/') : undefined,
        wsHost: params.get('host') ?? undefined,
      },
    };
  }

  if (scheme === 'hysteria2' || scheme === 'hy2') {
    const password = safeDecodeComponent(parsedUrl.username).trim();
    if (!password) return null;
    const params = parsedUrl.searchParams;
    const obfs = params.get('obfs') === 'salamander' ? 'salamander' : 'none';
    return {
      id: makeNodeId(ProxyProtocol.HYSTERIA2, host, port, index),
      name: remark || `Hysteria2-${host}`,
      host,
      port,
      protocol: ProxyProtocol.HYSTERIA2,
      countryCode: country.code,
      countryFa: country.fa,
      city: country.city,
      isp: 'QUIC UDP',
      credential: password,
      sourceKind: 'subscription',
      tls: {
        enabled: true,
        sni: params.get('sni') ?? host,
        alpn: ['h3'],
        obfs,
        obfsPassword: params.get('obfs-password') ?? undefined,
      },
    };
  }

  if (scheme === 'tuic') {
    const uuid = safeDecodeComponent(parsedUrl.username).trim();
    if (!uuid) return null;
    const params = parsedUrl.searchParams;
    const cc = params.get('congestion_control');
    const congestionControl =
      cc === 'cubic' || cc === 'new_reno' || cc === 'bbr' ? cc : 'bbr';
    return {
      id: makeNodeId(ProxyProtocol.TUIC, host, port, index),
      name: remark || `TUIC-${host}`,
      host,
      port,
      protocol: ProxyProtocol.TUIC,
      countryCode: country.code,
      countryFa: country.fa,
      city: country.city,
      isp: 'TUIC v5',
      credential: parsedUrl.password ? `${uuid}:${safeDecodeComponent(parsedUrl.password)}` : uuid,
      sourceKind: 'subscription',
      tls: {
        enabled: true,
        sni: params.get('sni') ?? host,
        alpn: params.get('alpn')?.split(',').filter(Boolean) ?? ['h3'],
        congestionControl,
      },
    };
  }

  if (scheme === 'ss') {
    let method = 'aes-256-gcm';
    let password = '';
    const userInfo = safeDecodeComponent(parsedUrl.username);
    if (parsedUrl.password) {
      method = userInfo || method;
      password = safeDecodeComponent(parsedUrl.password);
    } else if (userInfo) {
      const decoded = decodeBase64Safe(userInfo);
      if (decoded && decoded.includes(':')) {
        const splitIdx = decoded.indexOf(':');
        method = decoded.slice(0, splitIdx);
        password = decoded.slice(splitIdx + 1);
      } else {
        return null;
      }
    } else {
      return null;
    }

    if (!password) return null;
    return {
      id: makeNodeId(ProxyProtocol.SHADOWSOCKS, host, port, index),
      name: remark || `SS-${host}`,
      host,
      port,
      protocol: ProxyProtocol.SHADOWSOCKS,
      countryCode: country.code,
      countryFa: country.fa,
      city: country.city,
      isp: 'Shadowsocks',
      credential: password,
      method,
      sourceKind: 'subscription',
      tls: {
        enabled: false,
        sni: host,
      },
    };
  }

  return null;
}

export function parseSubscriptionPayload(rawInput: string): ParsedSubscriptionResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { nodes: [], errors: ['ورودی خالی است.'], totalLines: 0, decodedFromBase64: false };
  }

  let content = trimmed;
  let decodedFromBase64 = false;

  if (looksLikeBase64Subscription(trimmed)) {
    const decoded = decodeBase64Safe(trimmed);
    if (decoded && /^(vless|vmess|trojan|ss|hysteria2|hy2|tuic):\/\//im.test(decoded)) {
      content = decoded;
      decodedFromBase64 = true;
    }
  }

  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const nodes: ServerNode[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    const parsed = parseSingleProxyUri(line, idx + 1);
    if (parsed) {
      nodes.push(parsed);
    } else {
      errors.push(`خط ${idx + 1}: قالب لینک پشتیبانی یا معتبر نیست.`);
    }
  });

  return {
    nodes,
    errors,
    totalLines: lines.length,
    decodedFromBase64,
  };
}
