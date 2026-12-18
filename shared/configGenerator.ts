import { rotatePort, rotateSni } from './scoring.ts';
import {
  type AntiCensorshipSettings,
  type CoreTarget,
  ProxyProtocol,
  type SecuritySettings,
  type ServerNode,
} from './vpnTypes.ts';

function resolveEffectiveNodeParams(
  node: ServerNode,
  antiCensorship: AntiCensorshipSettings,
  rotationStep: number
): { host: string; port: number; sni: string; hostHeader: string } {
  const port = antiCensorship.portRotationEnabled
    ? rotatePort(node.port, antiCensorship.portPool, rotationStep)
    : node.port;
  const baseSni = node.tls.sni || node.host;
  const sni = antiCensorship.sniRotationEnabled
    ? rotateSni(baseSni, antiCensorship.sniPool, rotationStep)
    : baseSni;
  const hostHeader = antiCensorship.cdnFrontingEnabled
    ? antiCensorship.cdnFrontHost || sni
    : node.tls.wsHost || sni;
  return {
    host: node.host,
    port,
    sni,
    hostHeader,
  };
}

export function generateSingBoxConfig(
  node: ServerNode,
  antiCensorship: AntiCensorshipSettings,
  security: SecuritySettings,
  rotationStep = 0
): Record<string, unknown> {
  const eff = resolveEffectiveNodeParams(node, antiCensorship, rotationStep);
  const useReality = antiCensorship.realityEnabled && node.protocol === ProxyProtocol.VLESS_REALITY;

  let outbound: Record<string, unknown>;

  if (node.protocol === ProxyProtocol.VLESS_REALITY) {
    outbound = {
      type: 'vless',
      tag: 'proxy',
      server: eff.host,
      server_port: eff.port,
      uuid: node.credential,
      flow: node.flow || (useReality ? 'xtls-rprx-vision' : undefined),
      tls: {
        enabled: true,
        server_name: eff.sni,
        utls: {
          enabled: true,
          fingerprint: antiCensorship.utlsFingerprint,
        },
        ...(antiCensorship.fragmentationEnabled
          ? { record_fragment: true }
          : {}),
        ...(useReality
          ? {
              reality: {
                enabled: true,
                public_key: node.tls.publicKey || 'MISSING_PUBLIC_KEY',
                short_id: node.tls.shortId || '',
              },
            }
          : {}),
      },
      ...(antiCensorship.cdnFrontingEnabled && node.tls.wsPath
        ? {
            transport: {
              type: 'ws',
              path: node.tls.wsPath,
              headers: { Host: eff.hostHeader },
            },
          }
        : {}),
    };
  } else if (node.protocol === ProxyProtocol.VMESS_WS_TLS) {
    outbound = {
      type: 'vmess',
      tag: 'proxy',
      server: eff.host,
      server_port: eff.port,
      uuid: node.credential,
      security: 'auto',
      transport: {
        type: 'ws',
        path: node.tls.wsPath || '/ws',
        headers: { Host: eff.hostHeader },
      },
      tls: {
        enabled: node.tls.enabled,
        server_name: eff.sni,
        alpn: node.tls.alpn ?? ['http/1.1'],
        utls: {
          enabled: true,
          fingerprint: antiCensorship.utlsFingerprint,
        },
        ...(antiCensorship.fragmentationEnabled ? { record_fragment: true } : {}),
      },
    };
  } else if (node.protocol === ProxyProtocol.TROJAN) {
    outbound = {
      type: 'trojan',
      tag: 'proxy',
      server: eff.host,
      server_port: eff.port,
      password: node.credential,
      tls: {
        enabled: true,
        server_name: eff.sni,
        alpn: node.tls.alpn ?? ['h2', 'http/1.1'],
        utls: {
          enabled: true,
          fingerprint: antiCensorship.utlsFingerprint,
        },
        ...(antiCensorship.fragmentationEnabled ? { record_fragment: true } : {}),
      },
      ...(node.tls.wsPath || antiCensorship.cdnFrontingEnabled
        ? {
            transport: {
              type: 'ws',
              path: node.tls.wsPath || '/trojan',
              headers: { Host: eff.hostHeader },
            },
          }
        : {}),
    };
  } else if (node.protocol === ProxyProtocol.HYSTERIA2) {
    outbound = {
      type: 'hysteria2',
      tag: 'proxy',
      server: eff.host,
      server_port: eff.port,
      password: node.credential,
      ...(antiCensorship.obfuscationEnabled && node.tls.obfs === 'salamander'
        ? {
            obfs: {
              type: 'salamander',
              password: node.tls.obfsPassword || 'salamander-key',
            },
          }
        : {}),
      tls: {
        enabled: true,
        server_name: eff.sni,
        alpn: ['h3'],
      },
    };
  } else if (node.protocol === ProxyProtocol.TUIC) {
    const [uuid, password = ''] = node.credential.split(':');
    outbound = {
      type: 'tuic',
      tag: 'proxy',
      server: eff.host,
      server_port: eff.port,
      uuid,
      password,
      congestion_control: node.tls.congestionControl || 'bbr',
      udp_relay_mode: 'native',
      tls: {
        enabled: true,
        server_name: eff.sni,
        alpn: ['h3'],
      },
    };
  } else {
    outbound = {
      type: 'shadowsocks',
      tag: 'proxy',
      server: eff.host,
      server_port: eff.port,
      method: node.method || '2022-blake3-aes-256-gcm',
      password: node.credential,
      ...(antiCensorship.obfuscationEnabled
        ? {
            multiplex: {
              enabled: true,
              protocol: 'h2mux',
              padding: true,
            },
          }
        : {}),
    };
  }

  const splitRule =
    security.splitTunnelPackages.length > 0
      ? security.splitTunnelMode === 'bypass_selected'
        ? {
            package_name: security.splitTunnelPackages,
            outbound: 'direct',
          }
        : {
            package_name: security.splitTunnelPackages,
            outbound: 'proxy',
          }
      : null;

  return {
    log: {
      disabled: security.zeroTrafficLogging,
      level: security.zeroTrafficLogging ? 'panic' : 'warn',
      timestamp: false,
    },
    dns: {
      servers: [
        {
          tag: 'secure-dns',
          address:
            security.dnsProtocol === 'dot'
              ? security.dnsServer.replace(/^https:\/\//, 'tls://').replace(/\/dns-query$/, '')
              : security.dnsServer,
          address_resolver: 'bootstrap-dns',
          detour: 'proxy',
        },
        {
          tag: 'bootstrap-dns',
          address: security.bootstrapDns,
          detour: 'direct',
        },
      ],
      strategy: 'ipv4_only',
      independent_cache: true,
    },
    inbounds: [
      {
        type: 'tun',
        tag: 'tun-in',
        interface_name: 'tun0',
        address: ['172.19.0.1/30'],
        mtu: 1500,
        auto_route: true,
        strict_route: security.killSwitch,
        stack: 'gvisor',
        sniff: true,
      },
    ],
    outbounds: [
      outbound,
      { type: 'direct', tag: 'direct' },
      { type: 'block', tag: 'block' },
      { type: 'dns', tag: 'dns-out' },
    ],
    route: {
      auto_detect_interface: true,
      final: security.splitTunnelMode === 'proxy_only_selected' ? 'direct' : 'proxy',
      rules: [
        { protocol: 'dns', outbound: 'dns-out' },
        { ip_is_private: true, outbound: 'direct' },
        ...(splitRule ? [splitRule] : []),
      ],
    },
  };
}

export function generateXrayConfig(
  node: ServerNode,
  antiCensorship: AntiCensorshipSettings,
  security: SecuritySettings,
  rotationStep = 0
): Record<string, unknown> {
  const eff = resolveEffectiveNodeParams(node, antiCensorship, rotationStep);
  const useReality = antiCensorship.realityEnabled && node.protocol === ProxyProtocol.VLESS_REALITY;

  let protocol = 'vless';
  let settings: Record<string, unknown> = {};
  let streamSettings: Record<string, unknown> = {
    network: 'tcp',
    security: useReality ? 'reality' : node.tls.enabled ? 'tls' : 'none',
  };

  if (node.protocol === ProxyProtocol.VLESS_REALITY) {
    protocol = 'vless';
    settings = {
      vnext: [
        {
          address: eff.host,
          port: eff.port,
          users: [
            {
              id: node.credential,
              encryption: 'none',
              flow: node.flow || (useReality ? 'xtls-rprx-vision' : undefined),
            },
          ],
        },
      ],
    };
    if (useReality) {
      streamSettings.realitySettings = {
        show: false,
        fingerprint: antiCensorship.utlsFingerprint,
        serverName: eff.sni,
        publicKey: node.tls.publicKey || 'MISSING_PUBLIC_KEY',
        shortId: node.tls.shortId || '',
        spiderX: node.tls.spiderX || '/',
      };
    } else if (node.tls.enabled) {
      streamSettings.tlsSettings = {
        serverName: eff.sni,
        fingerprint: antiCensorship.utlsFingerprint,
        alpn: node.tls.alpn ?? ['h2', 'http/1.1'],
      };
    }
  } else if (node.protocol === ProxyProtocol.VMESS_WS_TLS) {
    protocol = 'vmess';
    settings = {
      vnext: [
        {
          address: eff.host,
          port: eff.port,
          users: [{ id: node.credential, alterId: 0, security: 'auto' }],
        },
      ],
    };
    streamSettings = {
      network: 'ws',
      security: node.tls.enabled ? 'tls' : 'none',
      wsSettings: {
        path: node.tls.wsPath || '/ws',
        headers: { Host: eff.hostHeader },
      },
      tlsSettings: {
        serverName: eff.sni,
        fingerprint: antiCensorship.utlsFingerprint,
      },
    };
  } else if (node.protocol === ProxyProtocol.TROJAN) {
    protocol = 'trojan';
    settings = {
      servers: [{ address: eff.host, port: eff.port, password: node.credential }],
    };
    streamSettings = {
      network: node.tls.wsPath ? 'ws' : 'tcp',
      security: 'tls',
      tlsSettings: {
        serverName: eff.sni,
        fingerprint: antiCensorship.utlsFingerprint,
        alpn: node.tls.alpn ?? ['h2', 'http/1.1'],
      },
    };
  } else {
    protocol = 'shadowsocks';
    settings = {
      servers: [
        {
          address: eff.host,
          port: eff.port,
          method: node.method || 'aes-256-gcm',
          password: node.credential,
        },
      ],
    };
    streamSettings = { network: 'tcp', security: 'none' };
  }

  if (antiCensorship.fragmentationEnabled) {
    streamSettings.sockopt = {
      dialerProxy: 'fragment',
    };
  }

  const outbounds: Record<string, unknown>[] = [
    {
      tag: 'proxy',
      protocol,
      settings,
      streamSettings,
    },
    ...(antiCensorship.fragmentationEnabled
      ? [
          {
            tag: 'fragment',
            protocol: 'freedom',
            settings: {
              fragment: {
                packets: 'tlshello',
                length: antiCensorship.fragmentLength,
                interval: antiCensorship.fragmentInterval,
              },
            },
          },
        ]
      : []),
    { tag: 'direct', protocol: 'freedom', settings: {} },
    { tag: 'block', protocol: 'blackhole', settings: {} },
  ];

  return {
    log: {
      loglevel: security.zeroTrafficLogging ? 'none' : 'warning',
      access: '',
      error: '',
    },
    dns: {
      servers: [
        security.dnsProtocol === 'doh'
          ? security.dnsServer
          : security.dnsServer.replace(/^https:\/\//, 'tcp://'),
        security.bootstrapDns,
      ],
      queryStrategy: 'UseIPv4',
    },
    inbounds: [
      {
        tag: 'socks-in',
        port: 10808,
        listen: '127.0.0.1',
        protocol: 'socks',
        settings: { udp: true, auth: 'noauth' },
        sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] },
      },
    ],
    outbounds,
    routing: {
      domainStrategy: 'AsIs',
      rules: [
        { type: 'field', ip: ['geoip:private'], outboundTag: 'direct' },
        ...(security.splitTunnelPackages.length > 0
          ? [
              {
                type: 'field',
                app: security.splitTunnelPackages,
                outboundTag:
                  security.splitTunnelMode === 'bypass_selected' ? 'direct' : 'proxy',
              },
            ]
          : []),
      ],
    },
  };
}

export function generateCoreConfig(
  target: CoreTarget,
  node: ServerNode,
  antiCensorship: AntiCensorshipSettings,
  security: SecuritySettings,
  rotationStep = 0
): string {
  const payload =
    target === 'sing-box'
      ? generateSingBoxConfig(node, antiCensorship, security, rotationStep)
      : generateXrayConfig(node, antiCensorship, security, rotationStep);
  return JSON.stringify(payload, null, 2);
}
