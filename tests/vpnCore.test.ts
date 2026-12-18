import assert from 'node:assert/strict';
import test from 'node:test';
import { generateCoreConfig } from '../shared/configGenerator.ts';
import { buildSeedNodes } from '../shared/nodeSeed.ts';
import {
  calculateCompositeScore,
  computeStabilityScore,
  getNextFailoverNode,
  isNodeHealthy,
  isResultFresh,
  pruneDeadNodes,
  rotatePort,
  rotateSni,
  runConcurrentPool,
  selectBestNode,
  sortNodesByScore,
} from '../shared/scoring.ts';
import { parseSingleProxyUri, parseSubscriptionPayload } from '../shared/uriParser.ts';
import {
  DEFAULT_ANTI_CENSORSHIP,
  DEFAULT_SECURITY_SETTINGS,
  ProxyProtocol,
} from '../shared/vpnTypes.ts';
import {
  computeHealthBreakdown,
  deduplicateNodeList,
  removePrivateIpNodes,
  runOfflineDiagnostics,
} from '../shared/aiDiagnostics.ts';
import { computeJitterMs, resolvePublicHost } from '../server/realProber.ts';
import { validateSubscriptionUrl } from '../server/ssrf.ts';

test('URI parser decodes all 6 supported protocols accurately', () => {
  const vless = parseSingleProxyUri(
    'vless://11111111-2222-3333-4444-555555555555@de.example.com:443?security=reality&sni=www.cloudflare.com&pbk=abc123&sid=01ef&fp=firefox&flow=xtls-rprx-vision#DE-Frankfurt'
  );
  assert.ok(vless);
  assert.equal(vless.protocol, ProxyProtocol.VLESS_REALITY);
  assert.equal(vless.countryCode, 'DE');
  assert.equal(vless.tls.publicKey, 'abc123');
  assert.equal(vless.tls.fingerprint, 'firefox');

  const vmessJson = Buffer.from(
    JSON.stringify({
      v: '2',
      ps: 'NL-Amsterdam',
      add: 'nl.example.com',
      port: '8443',
      id: 'aaaa-bbbb-cccc',
      net: 'ws',
      host: 'cdn.example.com',
      path: '/ws',
      tls: 'tls',
      sni: 'cdn.example.com',
    })
  ).toString('base64');
  const vmess = parseSingleProxyUri(`vmess://${vmessJson}`);
  assert.ok(vmess);
  assert.equal(vmess.protocol, ProxyProtocol.VMESS_WS_TLS);
  assert.equal(vmess.port, 8443);
  assert.equal(vmess.countryCode, 'NL');

  const trojan = parseSingleProxyUri(
    'trojan://secretPass@tr.example.com:443?sni=aws.amazon.com&fp=chrome#TR-Istanbul'
  );
  assert.ok(trojan);
  assert.equal(trojan.protocol, ProxyProtocol.TROJAN);
  assert.equal(trojan.credential, 'secretPass');

  const ssCreds = Buffer.from('aes-256-gcm:my-ss-key').toString('base64');
  const ss = parseSingleProxyUri(`ss://${ssCreds}@gb.example.com:8388#GB-London`);
  assert.ok(ss);
  assert.equal(ss.protocol, ProxyProtocol.SHADOWSOCKS);
  assert.equal(ss.method, 'aes-256-gcm');
  assert.equal(ss.credential, 'my-ss-key');

  const hy2 = parseSingleProxyUri(
    'hysteria2://hyPass@fi.example.com:443?sni=www.microsoft.com&obfs=salamander&obfs-password=salkey#FI-Helsinki'
  );
  assert.ok(hy2);
  assert.equal(hy2.protocol, ProxyProtocol.HYSTERIA2);
  assert.equal(hy2.tls.obfs, 'salamander');

  const tuic = parseSingleProxyUri(
    'tuic://uuid-1:pass-1@se.example.com:443?sni=www.samsung.com&congestion_control=bbr#SE-Stockholm'
  );
  assert.ok(tuic);
  assert.equal(tuic.protocol, ProxyProtocol.TUIC);
  assert.equal(tuic.tls.congestionControl, 'bbr');
});

test('Base64 subscription parser handles valid lines and reports malformed ones', () => {
  const raw = [
    'trojan://pw1@de.example.com:443#DE-1',
    'invalid-line-without-scheme',
    'vless://u-1@nl.example.com:443?security=reality#NL-1',
  ].join('\n');
  const encoded = Buffer.from(raw, 'utf8').toString('base64');
  const result = parseSubscriptionPayload(encoded);
  assert.equal(result.decodedFromBase64, true);
  assert.equal(result.nodes.length, 2);
  assert.equal(result.errors.length, 1);
  assert.equal(result.totalLines, 3);
});

test('Composite scoring rewards low ping, low loss, high speed, and stability', () => {
  const fastStable = calculateCompositeScore({
    tcpPingMs: 42,
    tunnelLatencyMs: 65,
    packetLossPct: 0,
    downloadMbps: 95,
    stabilityScore: 96,
    alive: true,
  });
  const slowLossy = calculateCompositeScore({
    tcpPingMs: 320,
    tunnelLatencyMs: 480,
    packetLossPct: 18,
    downloadMbps: 6,
    stabilityScore: 30,
    alive: true,
  });
  const dead = calculateCompositeScore({
    tcpPingMs: 9999,
    tunnelLatencyMs: 9999,
    packetLossPct: 100,
    downloadMbps: 0,
    stabilityScore: 0,
    alive: false,
  });
  assert.ok(fastStable > slowLossy);
  assert.ok(fastStable >= 85);
  assert.equal(dead, 0);
  assert.ok(computeStabilityScore([60, 62, 61]) > computeStabilityScore([40, 220, 75]));
});

test('Dead-node pruning, TTL cache freshness, smart select, and failover work', () => {
  const nodes = buildSeedNodes(6);
  const now = Date.now();
  nodes[0].metrics = {
    tcpPingMs: 50,
    tunnelLatencyMs: 70,
    packetLossPct: 0,
    downloadMbps: 80,
    uploadMbps: 40,
    stabilityScore: 95,
    testedAt: now,
    alive: true,
    compositeScore: 92,
    consecutiveSamples: [50, 51, 49],
  };
  nodes[1].metrics = {
    tcpPingMs: 9999,
    tunnelLatencyMs: 9999,
    packetLossPct: 100,
    downloadMbps: 0,
    uploadMbps: 0,
    stabilityScore: 0,
    testedAt: now - 30 * 60_000,
    alive: false,
    compositeScore: 0,
    consecutiveSamples: [],
  };
  nodes[2].metrics = {
    tcpPingMs: 80,
    tunnelLatencyMs: 110,
    packetLossPct: 1,
    downloadMbps: 55,
    uploadMbps: 22,
    stabilityScore: 88,
    testedAt: now,
    alive: true,
    compositeScore: 78,
    consecutiveSamples: [78, 82, 80],
  };

  assert.equal(isNodeHealthy(nodes[0]), true);
  assert.equal(isNodeHealthy(nodes[1]), false);
  assert.equal(isResultFresh(nodes[0].metrics, 15, now), true);
  assert.equal(isResultFresh(nodes[1].metrics, 15, now), false);

  const pruned = pruneDeadNodes(nodes);
  assert.equal(pruned.prunedCount, 1);
  assert.equal(pruned.kept.length, 5);

  const sorted = sortNodesByScore(nodes);
  assert.equal(sorted[0].id, nodes[0].id);

  const best = selectBestNode(nodes, 'AUTO');
  assert.equal(best?.id, nodes[0].id);

  const next = getNextFailoverNode(nodes, nodes[0].id, 'AUTO');
  assert.equal(next?.id, nodes[2].id);
});

test('Concurrent pool never exceeds configured concurrency limit', async () => {
  let active = 0;
  let peak = 0;
  const items = Array.from({ length: 40 }, (_, i) => i);
  const results = await runConcurrentPool(items, 8, async (item) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 8));
    active -= 1;
    return item * 2;
  });
  assert.equal(results.length, 40);
  assert.equal(results[39], 78);
  assert.ok(peak <= 8, `Expected peak <= 8, got ${peak}`);
  assert.ok(peak >= 2, 'Expected parallel execution');
});

test('Config generators emit valid sing-box and Xray-core JSON with anti-censorship & zero-log', () => {
  const [node] = buildSeedNodes(1);
  const anti = {
    ...DEFAULT_ANTI_CENSORSHIP,
    utlsFingerprint: 'firefox' as const,
    fragmentationEnabled: true,
    cdnFrontingEnabled: true,
    cdnFrontHost: 'front.example.net',
    portRotationEnabled: true,
    sniRotationEnabled: true,
  };
  const sec = {
    ...DEFAULT_SECURITY_SETTINGS,
    killSwitch: true,
    zeroTrafficLogging: true,
    dnsProtocol: 'doh' as const,
  };

  const singBoxRaw = generateCoreConfig('sing-box', node, anti, sec, 2);
  const singBox = JSON.parse(singBoxRaw);
  assert.equal(singBox.log.disabled, true);
  assert.equal(singBox.inbounds[0].strict_route, true);
  assert.equal(singBox.outbounds[0].tls.utls.fingerprint, 'firefox');
  assert.equal(singBox.outbounds[0].tls.record_fragment, true);
  assert.equal(singBox.outbounds[0].server_port, rotatePort(node.port, anti.portPool, 2));
  assert.equal(singBox.outbounds[0].tls.server_name, rotateSni(node.tls.sni, anti.sniPool, 2));

  const xrayRaw = generateCoreConfig('xray', node, anti, sec, 1);
  const xray = JSON.parse(xrayRaw);
  assert.equal(xray.log.loglevel, 'none');
  assert.equal(xray.outbounds[0].streamSettings.sockopt.dialerProxy, 'fragment');
  assert.equal(xray.outbounds[1].tag, 'fragment');
});

test('SSRF validator blocks local, private, metadata, and invalid schemes', () => {
  assert.equal(validateSubscriptionUrl('https://sub.example.com/list.b64').ok, true);
  assert.equal(validateSubscriptionUrl('http://127.0.0.1:8080/sub').ok, false);
  assert.equal(validateSubscriptionUrl('http://localhost/admin').ok, false);
  assert.equal(validateSubscriptionUrl('http://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateSubscriptionUrl('https://10.0.0.1/internal').ok, false);
  assert.equal(validateSubscriptionUrl('https://192.168.1.10/list').ok, false);
  assert.equal(validateSubscriptionUrl('file:///etc/passwd').ok, false);
  assert.equal(validateSubscriptionUrl('https://user:pass@example.com/list').ok, false);
});

test('Offline AI diagnostics detect private IPs, duplicates, dead nodes, and security gaps', () => {
  const baseNodes = buildSeedNodes(4);
  const privateNode = { ...baseNodes[0], id: 'priv-1', host: '192.168.1.50' };
  const dupNode = { ...baseNodes[1], id: 'dup-1' };
  const deadNode = {
    ...baseNodes[2],
    id: 'dead-1',
    host: '198.51.100.42',
    metrics: {
      tcpPingMs: 9999,
      tunnelLatencyMs: 9999,
      packetLossPct: 100,
      downloadMbps: 0,
      uploadMbps: 0,
      stabilityScore: 0,
      testedAt: Date.now(),
      alive: false,
      compositeScore: 0,
      consecutiveSamples: [],
    },
  };
  const pool = [...baseNodes, privateNode, dupNode, deadNode];

  const deduped = deduplicateNodeList(pool);
  assert.equal(deduped.removedCount, 1);

  const publicOnly = removePrivateIpNodes(pool);
  assert.equal(publicOnly.removedCount, 1);

  const ipReport = runOfflineDiagnostics('offline_ip_doctor', {
    nodes: pool,
    activeNodeId: baseNodes[0].id,
    antiCensorship: DEFAULT_ANTI_CENSORSHIP,
    security: DEFAULT_SECURITY_SETTINGS,
    networkProfile: 'balanced',
  });
  assert.equal(ipReport.modeKind, 'offline');
  assert.ok(ipReport.findings.some((f) => f.id === 'ip-private' && f.fix?.type === 'remove_private_ips'));
  assert.ok(ipReport.findings.some((f) => f.id === 'ip-duplicates' && f.fix?.type === 'deduplicate_nodes'));
  assert.ok(ipReport.findings.some((f) => f.id === 'ip-dead' && f.fix?.type === 'prune_dead_nodes'));

  const cfgReport = runOfflineDiagnostics('offline_config_auditor', {
    nodes: baseNodes,
    activeNodeId: baseNodes[0].id,
    antiCensorship: { ...DEFAULT_ANTI_CENSORSHIP, fragmentationEnabled: false, realityEnabled: false },
    security: { ...DEFAULT_SECURITY_SETTINGS, killSwitch: false, zeroTrafficLogging: false },
    networkProfile: 'balanced',
  });
  assert.ok(cfgReport.findings.some((f) => f.id === 'cfg-log'));
  assert.ok(cfgReport.findings.some((f) => f.id === 'cfg-killswitch'));
  assert.ok(cfgReport.findings.some((f) => f.id === 'cfg-fragment'));
  assert.ok(cfgReport.findings.some((f) => f.id === 'cfg-reality'));

  const scoresInsecure = computeHealthBreakdown({
    nodes: pool,
    activeNodeId: baseNodes[0].id,
    antiCensorship: { ...DEFAULT_ANTI_CENSORSHIP, fragmentationEnabled: false },
    security: { ...DEFAULT_SECURITY_SETTINGS, killSwitch: false, zeroTrafficLogging: false },
    networkProfile: 'balanced',
  });
  const scoresClean = computeHealthBreakdown({
    nodes: baseNodes,
    activeNodeId: baseNodes[0].id,
    antiCensorship: DEFAULT_ANTI_CENSORSHIP,
    security: DEFAULT_SECURITY_SETTINGS,
    networkProfile: 'restricted',
  });
  assert.ok(scoresClean.overallScore > scoresInsecure.overallScore);
});

test('Real prober computes accurate jitter and blocks private/loopback hosts', async () => {
  assert.equal(computeJitterMs([]), 0);
  assert.equal(computeJitterMs([25]), 0);
  assert.equal(computeJitterMs([20, 30, 25]), 7.5);

  const loopback = await resolvePublicHost('127.0.0.1');
  assert.equal(loopback.ok, false);
  if (!loopback.ok) assert.equal(loopback.reason, 'blocked_private');

  const rfc1918 = await resolvePublicHost('192.168.0.1');
  assert.equal(rfc1918.ok, false);

  const publicIp = await resolvePublicHost('1.1.1.1');
  assert.equal(publicIp.ok, true);
  if (publicIp.ok) assert.equal(publicIp.ip, '1.1.1.1');
});
