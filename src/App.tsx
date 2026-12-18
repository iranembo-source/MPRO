import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeHealthBreakdown,
  deduplicateNodeList,
  findDuplicateNodeKeys,
  NETWORK_PROFILES,
  normalizeUtls,
  removePrivateIpNodes,
  runOfflineDiagnostics,
  type AiFixAction,
  type AiModeId,
  type DiagnosticFinding,
  type DiagnosticReport,
  type NetworkProfileId,
} from '../shared/aiDiagnostics.ts';
import { isPrivateOrLocalHostname } from '../shared/ipSafety.ts';
import { buildSeedNodes, REPOSITORY_SOURCES } from '../shared/nodeSeed.ts';
import { DELIVERABLE_FILES, PROJECT_TREE } from '../shared/projectDeliverables.ts';
import {
  calculateCompositeScore,
  getNextFailoverNode,
  pruneDeadNodes,
  selectBestNode,
} from '../shared/scoring.ts';
import {
  DEFAULT_ANTI_CENSORSHIP,
  DEFAULT_SCORING_WEIGHTS,
  DEFAULT_SECURITY_SETTINGS,
  type AntiCensorshipSettings,
  type DeliverableFile,
  type NodeMetrics,
  type ParsedSubscriptionResult,
  type RepositorySource,
  type ScoringWeights,
  type SecuritySettings,
  type ServerNode,
} from '../shared/vpnTypes.ts';
import { AiDoctorView } from './components/AiDoctorView.tsx';
import { ConnectView } from './components/ConnectView.tsx';
import { DeliverablesView } from './components/DeliverablesView.tsx';
import { SecurityView } from './components/SecurityView.tsx';
import { ServersView } from './components/ServersView.tsx';
import { type AppTab, type ConnectionStatus, TopNav } from './components/TopNav.tsx';
import {
  getVaultMetadata,
  loadEncryptedVault,
  loadPreferences,
  saveEncryptedVault,
  savePreferences,
  wipeEncryptedVault,
} from './utils/cryptoVault.ts';

interface VaultPayload {
  nodes: ServerNode[];
  antiCensorship: AntiCensorshipSettings;
  security: SecuritySettings;
  weights: ScoringWeights;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('connect');
  const [nodes, setNodes] = useState<ServerNode[]>(() => buildSeedNodes(48));
  const [sources, setSources] = useState<RepositorySource[]>(REPOSITORY_SOURCES);
  const [deliverables, setDeliverables] = useState<{ tree: string; files: DeliverableFile[] }>({
    tree: PROJECT_TREE,
    files: DELIVERABLE_FILES,
  });

  const [selectedCountry, setSelectedCountry] = useState<string>('AUTO');
  const [networkProfile, setNetworkProfile] = useState<NetworkProfileId>('balanced');
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [livePingMs, setLivePingMs] = useState<number>(0);
  const [liveJitterMs, setLiveJitterMs] = useState<number>(0);
  const [liveDownMbps, setLiveDownMbps] = useState<number>(0);
  const [liveUpMbps, setLiveUpMbps] = useState<number>(0);
  const [connectedSeconds, setConnectedSeconds] = useState<number>(0);
  const [failoverEvents, setFailoverEvents] = useState<string[]>([]);
  const [triedIds, setTriedIds] = useState<string[]>([]);

  const [weights, setWeights] = useState<ScoringWeights>(() =>
    loadPreferences(DEFAULT_SCORING_WEIGHTS)
  );
  const [antiCensorship, setAntiCensorship] = useState<AntiCensorshipSettings>(
    DEFAULT_ANTI_CENSORSHIP
  );
  const [security, setSecurity] = useState<SecuritySettings>(DEFAULT_SECURITY_SETTINGS);
  const [rotationStep, setRotationStep] = useState<number>(0);

  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [lastTestSummary, setLastTestSummary] = useState<{
    peakConcurrency: number;
    elapsedMs: number;
    testedAt: number;
    baseline204Ms: number | null;
    baseline204Endpoint: string | null;
    measuredDownloadMbps: number | null;
    aliveCount: number;
    deadCount: number;
  } | null>(null);
  const [prunedTotal, setPrunedTotal] = useState<number>(0);
  const [vaultMeta, setVaultMeta] = useState(() => getVaultMetadata());

  // Multi-mode AI Doctor state
  const [aiMode, setAiMode] = useState<AiModeId>('offline_ip_doctor');
  const [aiOnlineConfigured, setAiOnlineConfigured] = useState<boolean>(false);
  const [aiRunning, setAiRunning] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<DiagnosticReport | null>(null);
  const [appliedFixIds, setAppliedFixIds] = useState<string[]>([]);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const pushEvent = useCallback((message: string) => {
    const time = new Date().toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setFailoverEvents((prev) => [`${time} — ${message}`, ...prev].slice(0, 6));
  }, []);

  // Hydrate repository data, deliverables, and AI status
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const [nodesRes, srcRes, delRes, aiRes] = await Promise.all([
          fetch('/api/vpn/nodes'),
          fetch('/api/vpn/sources'),
          fetch('/api/vpn/deliverables'),
          fetch('/api/vpn/ai-status'),
        ]);
        if (cancelled) return;
        if (nodesRes.ok) {
          const data = (await nodesRes.json()) as { nodes: ServerNode[] };
          if (data.nodes?.length) {
            setNodes(data.nodes);
            setActiveNodeId((curr) => curr ?? data.nodes[0].id);
          }
        }
        if (srcRes.ok) {
          const data = (await srcRes.json()) as { sources: RepositorySource[] };
          if (data.sources?.length) setSources(data.sources);
        }
        if (delRes.ok) {
          const data = (await delRes.json()) as { tree: string; files: DeliverableFile[] };
          if (data.files?.length) setDeliverables(data);
        }
        if (aiRes.ok) {
          const data = (await aiRes.json()) as { onlineConfigured: boolean };
          setAiOnlineConfigured(Boolean(data.onlineConfigured));
        }
      } catch {
        // Offline-friendly fallback to bundled seed data
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist non-sensitive UI weights preference
  useEffect(() => {
    savePreferences(weights);
  }, [weights]);

  const handleApplyNetworkProfile = useCallback(
    (profileId: NetworkProfileId) => {
      const spec = NETWORK_PROFILES.find((p) => p.id === profileId);
      if (!spec) return;
      setNetworkProfile(profileId);
      setAntiCensorship((prev) => ({ ...prev, ...spec.antiCensorshipPatch }));
      setSecurity((prev) => ({ ...prev, ...spec.securityPatch }));
      pushEvent(`پروفایل تطبیقی «${spec.labelFa}» اعمال شد.`);
    },
    [pushEvent]
  );

  // Recalculate composite scores when weights change
  const handleWeightsChange = useCallback((nextWeights: ScoringWeights) => {
    setWeights(nextWeights);
    setNodes((prev) =>
      prev.map((node) => {
        if (!node.metrics) return node;
        return {
          ...node,
          metrics: {
            ...node.metrics,
            compositeScore: calculateCompositeScore(node.metrics, nextWeights),
          },
        };
      })
    );
  }, []);

  const activeNode = useMemo(
    () => nodes.find((n) => n.id === activeNodeId) ?? nodes[0] ?? null,
    [nodes, activeNodeId]
  );

  const healthyNodesCount = useMemo(
    () => nodes.filter((n) => !n.metrics || n.metrics.alive).length,
    [nodes]
  );

  const healthScores = useMemo(
    () =>
      computeHealthBreakdown({
        nodes,
        activeNodeId,
        antiCensorship,
        security,
        networkProfile,
      }),
    [nodes, activeNodeId, antiCensorship, security, networkProfile]
  );

  // Real live TCP RTT re-polling while connected (zero Math.random)
  useEffect(() => {
    if (connectionStatus !== 'connected' || !activeNode) return;
    setLivePingMs(activeNode.metrics?.tcpPingMs ?? 0);
    setLiveJitterMs(activeNode.metrics?.jitterMs ?? 0);
    setLiveDownMbps(activeNode.metrics?.downloadMbps ?? 0);
    setLiveUpMbps(activeNode.metrics?.uploadMbps ?? 0);

    const secTimer = window.setInterval(() => {
      setConnectedSeconds((s) => s + 1);
    }, 1000);

    let cancelled = false;
    const pollRealPing = async () => {
      try {
        const res = await fetch('/api/vpn/ping-one', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host: activeNode.host, port: activeNode.port }),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          ok: boolean;
          tcpPingMs: number;
          jitterMs: number;
          packetLossPct: number;
        };
        if (cancelled) return;
        if (data.ok) {
          setLivePingMs(data.tcpPingMs);
          setLiveJitterMs(data.jitterMs);
        }
      } catch {
        // Keep last real measurement when offline
      }
    };

    const pingTimer = window.setInterval(() => {
      void pollRealPing();
    }, 4500);

    return () => {
      cancelled = true;
      window.clearInterval(secTimer);
      window.clearInterval(pingTimer);
    };
  }, [connectionStatus, activeNode]);

  const runBatchTest = useCallback(
    async (customNodes?: ServerNode[]): Promise<ServerNode[]> => {
      const targetNodes = customNodes ?? nodesRef.current;
      if (targetNodes.length === 0) return [];
      setIsTesting(true);
      try {
        const res = await fetch('/api/vpn/test-nodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nodes: targetNodes.map((n) => ({
              id: n.id,
              host: n.host,
              port: n.port,
              countryCode: n.countryCode,
              protocol: n.protocol,
            })),
            concurrencyLimit: security.concurrencyLimit,
            weights,
          }),
        });
        if (!res.ok) {
          throw new Error('Batch test failed');
        }
        const data = (await res.json()) as {
          results: Array<{ id: string; metrics: NodeMetrics }>;
          peakConcurrency: number;
          elapsedMs: number;
          testedAt: number;
          baseline204Ms: number | null;
          baseline204Endpoint: string | null;
          measuredDownloadMbps: number | null;
        };
        const map = new Map(data.results.map((r) => [r.id, r.metrics]));
        const aliveCount = data.results.filter((r) => r.metrics.alive).length;
        const deadCount = data.results.length - aliveCount;
        let merged: ServerNode[] = targetNodes.map((node) => ({
          ...node,
          metrics: map.get(node.id) ?? node.metrics,
        }));

        if (security.autoPruneDead) {
          const pruned = pruneDeadNodes(merged);
          merged = pruned.kept;
          if (pruned.prunedCount > 0) {
            setPrunedTotal((t) => t + pruned.prunedCount);
          }
        }

        setNodes(merged);
        setLastTestSummary({
          peakConcurrency: data.peakConcurrency,
          elapsedMs: data.elapsedMs,
          testedAt: data.testedAt,
          baseline204Ms: data.baseline204Ms,
          baseline204Endpoint: data.baseline204Endpoint,
          measuredDownloadMbps: data.measuredDownloadMbps,
          aliveCount,
          deadCount,
        });
        pushEvent(
          `تست واقعی ${targetNodes.length} سرور انجام شد (${aliveCount} سالم، ${deadCount} ناموفق · generate_204: ${data.baseline204Ms ?? '—'} ms).`
        );
        return merged;
      } catch {
        pushEvent('تست سرورها با خطای ارتباطی مواجه شد.');
        return targetNodes;
      } finally {
        setIsTesting(false);
      }
    },
    [security.concurrencyLimit, security.autoPruneDead, weights, pushEvent]
  );

  const handleRunDiagnostic = useCallback(
    async (modeId: AiModeId, userNote: string) => {
      setAiMode(modeId);
      setAiError(null);
      setAppliedFixIds([]);

      const snapshot = {
        nodes: nodesRef.current,
        activeNodeId,
        antiCensorship,
        security,
        networkProfile,
        userNote,
      };

      // Instant offline modes
      if (
        modeId === 'offline_ip_doctor' ||
        modeId === 'offline_config_auditor' ||
        modeId === 'offline_anomaly_guard'
      ) {
        const offlineReport = runOfflineDiagnostics(modeId, snapshot);
        setAiReport(offlineReport);
        pushEvent(`اسکن آفلاین (${offlineReport.findings.length} مورد) اجرا شد.`);
        return;
      }

      // Server-side online Gemini modes
      setAiRunning(true);
      try {
        const tested = nodesRef.current.filter((n) => Boolean(n.metrics));
        const aliveTested = tested.filter((n) => n.metrics?.alive);
        const deadNodes = tested.filter((n) => n.metrics && !n.metrics.alive).length;
        const highLossNodes = aliveTested.filter(
          (n) => (n.metrics?.packetLossPct ?? 0) > 10
        ).length;
        const avgTunnelPingMs =
          aliveTested.length > 0
            ? Math.round(
                aliveTested.reduce((acc, n) => acc + (n.metrics?.tunnelLatencyMs ?? 0), 0) /
                  aliveTested.length
              )
            : 0;
        const avgDownloadMbps =
          aliveTested.length > 0
            ? Math.round(
                (aliveTested.reduce((acc, n) => acc + (n.metrics?.downloadMbps ?? 0), 0) /
                  aliveTested.length) *
                  10
              ) / 10
            : 0;

        const res = await fetch('/api/vpn/ai-doctor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modeId,
            telemetrySummary: {
              totalNodes: nodesRef.current.length,
              testedNodes: tested.length,
              deadNodes,
              duplicateNodes: findDuplicateNodeKeys(nodesRef.current).size,
              privateIpNodes: nodesRef.current.filter((n) => isPrivateOrLocalHostname(n.host))
                .length,
              highLossNodes,
              avgTunnelPingMs,
              avgDownloadMbps,
              activeProtocol: activeNode?.protocol ?? 'unknown',
              activeCountry: activeNode?.countryCode ?? 'AUTO',
              networkProfile,
              utlsFingerprint: antiCensorship.utlsFingerprint,
              fragmentationEnabled: antiCensorship.fragmentationEnabled,
              realityEnabled: antiCensorship.realityEnabled,
              sniRotationEnabled: antiCensorship.sniRotationEnabled,
              portRotationEnabled: antiCensorship.portRotationEnabled,
              cdnFrontingEnabled: antiCensorship.cdnFrontingEnabled,
              killSwitch: security.killSwitch,
              zeroTrafficLogging: security.zeroTrafficLogging,
              autoFailover: security.autoFailover,
              autoReconnect: security.autoReconnect,
              dnsProtocol: security.dnsProtocol,
              concurrencyLimit: security.concurrencyLimit,
            },
            scores: healthScores,
            userNote: userNote.trim() || undefined,
          }),
        });

        const data = (await res.json()) as DiagnosticReport & { error?: string };
        if (!res.ok) {
          setAiError(
            data.error ||
              'ارتباط با سرویس هوش مصنوعی آنلاین برقرار نشد. از حالت‌های آفلاین استفاده کنید.'
          );
          return;
        }
        setAiReport(data);
        pushEvent(`گزارش هوش مصنوعی آنلاین (${data.modelLabel}) دریافت شد.`);
      } catch {
        setAiError(
          'دسترسی به اینترنت یا سرور هوش مصنوعی برقرار نشد. حالت‌های آفلاین بدون نیاز به اینترنت آماده اجرا هستند.'
        );
      } finally {
        setAiRunning(false);
      }
    },
    [activeNodeId, activeNode, antiCensorship, security, networkProfile, healthScores, pushEvent]
  );

  const applySingleFixAction = useCallback(
    (fix: AiFixAction) => {
      switch (fix.type) {
        case 'prune_dead_nodes': {
          const { kept, prunedCount } = pruneDeadNodes(nodesRef.current);
          setNodes(kept);
          if (prunedCount > 0) setPrunedTotal((t) => t + prunedCount);
          break;
        }
        case 'deduplicate_nodes': {
          const { kept } = deduplicateNodeList(nodesRef.current);
          setNodes(kept);
          break;
        }
        case 'remove_private_ips': {
          const { kept } = removePrivateIpNodes(nodesRef.current);
          setNodes(kept);
          break;
        }
        case 'select_best_node': {
          const best = selectBestNode(nodesRef.current, 'AUTO');
          if (best) setActiveNodeId(best.id);
          break;
        }
        case 'enable_fragmentation':
          setAntiCensorship((p) => ({ ...p, fragmentationEnabled: true }));
          break;
        case 'enable_reality':
          setAntiCensorship((p) => ({ ...p, realityEnabled: true }));
          break;
        case 'enable_sni_rotation':
          setAntiCensorship((p) => ({ ...p, sniRotationEnabled: true }));
          break;
        case 'enable_port_rotation':
          setAntiCensorship((p) => ({ ...p, portRotationEnabled: true }));
          break;
        case 'rotate_now':
          setRotationStep((s) => s + 1);
          break;
        case 'set_utls':
          setAntiCensorship((p) => ({ ...p, utlsFingerprint: normalizeUtls(fix.value) }));
          break;
        case 'enable_kill_switch':
          setSecurity((p) => ({ ...p, killSwitch: true }));
          break;
        case 'enable_zero_log':
          setSecurity((p) => ({ ...p, zeroTrafficLogging: true }));
          break;
        case 'enable_auto_failover':
          setSecurity((p) => ({ ...p, autoFailover: true }));
          break;
        case 'enable_auto_reconnect':
          setSecurity((p) => ({ ...p, autoReconnect: true }));
          break;
        case 'switch_dns_doh':
          setSecurity((p) => ({
            ...p,
            dnsProtocol: 'doh',
            dnsServer: 'https://1.1.1.1/dns-query',
          }));
          break;
        case 'switch_dns_dot':
          setSecurity((p) => ({
            ...p,
            dnsProtocol: 'dot',
            dnsServer: 'tls://1.1.1.1',
          }));
          break;
        case 'apply_profile_restricted':
          handleApplyNetworkProfile('restricted');
          break;
        case 'apply_profile_unstable':
          handleApplyNetworkProfile('unstable');
          break;
        case 'apply_profile_mobile':
          handleApplyNetworkProfile('mobile');
          break;
      }
      pushEvent(`اصلاح هوشمند اعمال شد: ${fix.labelFa}`);
    },
    [handleApplyNetworkProfile, pushEvent]
  );

  const handleApplyFix = useCallback(
    (findingId: string, fix: AiFixAction) => {
      applySingleFixAction(fix);
      setAppliedFixIds((prev) => (prev.includes(findingId) ? prev : [...prev, findingId]));
    },
    [applySingleFixAction]
  );

  const handleApplyAllFixes = useCallback(
    (findings: DiagnosticFinding[]) => {
      const ids: string[] = [];
      for (const f of findings) {
        if (f.fix) {
          applySingleFixAction(f.fix);
          ids.push(f.id);
        }
      }
      setAppliedFixIds((prev) => Array.from(new Set([...prev, ...ids])));
    },
    [applySingleFixAction]
  );

  const handleConnectToggle = useCallback(async () => {
    if (connectionStatus === 'connected') {
      setConnectionStatus('disconnected');
      setConnectedSeconds(0);
      setLivePingMs(0);
      setLiveDownMbps(0);
      setLiveUpMbps(0);
      pushEvent('تونل امن قطع شد.');
      return;
    }

    if (connectionStatus !== 'disconnected') return;

    setConnectionStatus('testing');
    setTriedIds([]);
    const testedNodes = await runBatchTest();
    const best =
      selectBestNode(testedNodes, selectedCountry) ??
      selectBestNode(testedNodes, 'AUTO');

    if (!best) {
      setConnectionStatus('disconnected');
      pushEvent('هیچ سرور فعالی برای اتصال یافت نشد.');
      return;
    }

    setActiveNodeId(best.id);
    setConnectionStatus('connecting');
    window.setTimeout(() => {
      setConnectedSeconds(0);
      setConnectionStatus('connected');
      pushEvent(
        `اتصال هوشمند به ${best.countryFa} (${best.city}) با امتیاز ${
          best.metrics?.compositeScore.toFixed(1) ?? '—'
        } برقرار شد.`
      );
    }, 520);
  }, [connectionStatus, runBatchTest, selectedCountry, pushEvent]);

  const handleTriggerFailover = useCallback(() => {
    if (connectionStatus !== 'connected' || !activeNode) return;
    setConnectionStatus('failover');
    const nextNode = getNextFailoverNode(nodes, activeNode.id, selectedCountry, triedIds);
    setTriedIds((prev) => [...prev, activeNode.id]);

    if (!nextNode) {
      setConnectionStatus('connected');
      pushEvent('سرور جایگزین دیگری در مخزن یافت نشد.');
      return;
    }

    window.setTimeout(() => {
      setActiveNodeId(nextNode.id);
      setRotationStep((s) => s + 1);
      setConnectedSeconds(0);
      setConnectionStatus('connected');
      pushEvent(
        `Failover خودکار: جابجایی از ${activeNode.countryFa} به ${nextNode.countryFa} (${nextNode.city}).`
      );
    }, 650);
  }, [connectionStatus, activeNode, nodes, selectedCountry, triedIds, pushEvent]);

  const handlePruneNow = useCallback(() => {
    const { kept, prunedCount } = pruneDeadNodes(nodes);
    setNodes(kept);
    if (prunedCount > 0) {
      setPrunedTotal((t) => t + prunedCount);
      pushEvent(`${prunedCount} نود مرده یا کند از لیست حذف شدند.`);
    } else {
      pushEvent('نود مرده‌ای برای حذف وجود نداشت.');
    }
  }, [nodes, pushEvent]);

  const handleImportPayload = useCallback(
    async (payload: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch('/api/vpn/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload }),
        });
        const data = (await res.json()) as ParsedSubscriptionResult & { error?: string };
        if (!res.ok) {
          return { ok: false, message: data.error || 'خطا در تجزیه‌ی لینک‌ها.' };
        }
        if (data.nodes.length === 0) {
          return {
            ok: false,
            message: 'هیچ لینک معتبری یافت نشد. فرمت پروتکل‌ها را بررسی کنید.',
          };
        }
        setNodes((prev) => [...data.nodes, ...prev]);
        setActiveNodeId(data.nodes[0].id);
        pushEvent(`${data.nodes.length} سرور جدید از متن وارد شد.`);
        return {
          ok: true,
          message: `${data.nodes.length} سرور معتبر اضافه شد${
            data.decodedFromBase64 ? ' (رمزگشایی‌شده از Base64)' : ''
          }${data.errors.length > 0 ? ` · ${data.errors.length} خط نامعتبر نادیده گرفته شد.` : '.'}`,
        };
      } catch {
        return { ok: false, message: 'ارتباط با سرور برقرار نشد.' };
      }
    },
    [pushEvent]
  );

  const handleFetchSubscriptionUrl = useCallback(
    async (url: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch('/api/vpn/fetch-subscription', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        });
        const data = (await res.json()) as ParsedSubscriptionResult & { error?: string };
        if (!res.ok) {
          return { ok: false, message: data.error || 'دریافت اشتراک ناموفق بود.' };
        }
        if (data.nodes.length === 0) {
          return { ok: false, message: 'فهرست دریافت‌شده فاقد لینک معتبر بود.' };
        }
        setNodes((prev) => [...data.nodes, ...prev]);
        setActiveNodeId(data.nodes[0].id);
        pushEvent(`${data.nodes.length} سرور از لینک اشتراک دریافت شد.`);
        return {
          ok: true,
          message: `${data.nodes.length} سرور با موفقیت از لینک اشتراک اضافه شد.`,
        };
      } catch {
        return { ok: false, message: 'خطا در اتصال به سرور برای دریافت اشتراک.' };
      }
    },
    [pushEvent]
  );

  const handleSaveVault = useCallback(
    async (passphrase: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const payload: VaultPayload = { nodes, antiCensorship, security, weights };
        await saveEncryptedVault(passphrase, payload, nodes.length);
        setVaultMeta(getVaultMetadata());
        pushEvent(`خزانه با ${nodes.length} سرور به‌صورت AES-256-GCM رمزنگاری شد.`);
        return {
          ok: true,
          message: `${nodes.length} سرور و تنظیمات با موفقیت رمزنگاری و ذخیره شدند.`,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'خطا در رمزنگاری خزانه.',
        };
      }
    },
    [nodes, antiCensorship, security, weights, pushEvent]
  );

  const handleLoadVault = useCallback(
    async (passphrase: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const payload = await loadEncryptedVault<VaultPayload>(passphrase);
        if (Array.isArray(payload.nodes) && payload.nodes.length > 0) {
          setNodes(payload.nodes);
          setActiveNodeId(payload.nodes[0].id);
        }
        if (payload.antiCensorship) setAntiCensorship(payload.antiCensorship);
        if (payload.security) setSecurity(payload.security);
        if (payload.weights) setWeights(payload.weights);
        pushEvent('خزانه‌ی رمزنگاری‌شده با موفقیت بازگشایی شد.');
        return { ok: true, message: 'داده‌های خزانه رمزگشایی و بازیابی شدند.' };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'رمزگشایی ناموفق بود.',
        };
      }
    },
    [pushEvent]
  );

  const handleWipeVault = useCallback(() => {
    wipeEncryptedVault();
    setVaultMeta(getVaultMetadata());
  }, []);

  return (
    <div className="min-h-screen text-slate-100">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        connectionStatus={connectionStatus}
        onQuickToggle={handleConnectToggle}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-7">
        {activeTab === 'connect' && (
          <ConnectView
            connectionStatus={connectionStatus}
            selectedCountry={selectedCountry}
            onCountryChange={setSelectedCountry}
            networkProfile={networkProfile}
            onNetworkProfileChange={handleApplyNetworkProfile}
            activeNode={activeNode}
            livePingMs={livePingMs}
            liveJitterMs={liveJitterMs}
            liveDownMbps={liveDownMbps}
            liveUpMbps={liveUpMbps}
            baseline204Ms={lastTestSummary?.baseline204Ms ?? null}
            connectedSeconds={connectedSeconds}
            failoverEvents={failoverEvents}
            security={security}
            antiCensorship={antiCensorship}
            rotationStep={rotationStep}
            totalNodes={nodes.length}
            healthyNodes={healthyNodesCount}
            overallHealthScore={healthScores.overallScore}
            onConnectToggle={handleConnectToggle}
            onTriggerFailover={handleTriggerFailover}
            onToggleSecurity={(key) =>
              setSecurity((prev) => ({ ...prev, [key]: !prev[key] }))
            }
            onGoToServers={() => setActiveTab('servers')}
            onGoToAiDoctor={() => setActiveTab('ai')}
          />
        )}

        {activeTab === 'servers' && (
          <ServersView
            nodes={nodes}
            sources={sources}
            activeNodeId={activeNode?.id ?? null}
            weights={weights}
            security={security}
            isTesting={isTesting}
            lastTestSummary={lastTestSummary}
            prunedTotal={prunedTotal}
            onWeightsChange={handleWeightsChange}
            onConcurrencyChange={(limit) =>
              setSecurity((prev) => ({ ...prev, concurrencyLimit: limit }))
            }
            onToggleAutoPrune={() =>
              setSecurity((prev) => ({ ...prev, autoPruneDead: !prev.autoPruneDead }))
            }
            onRunBatchTest={() => {
              void runBatchTest();
            }}
            onPruneNow={handlePruneNow}
            onSelectNode={(node) => {
              setActiveNodeId(node.id);
              setActiveTab('connect');
              pushEvent(`سرور ${node.countryFa} (${node.city}) انتخاب شد.`);
            }}
            onImportPayload={handleImportPayload}
            onFetchSubscriptionUrl={handleFetchSubscriptionUrl}
          />
        )}

        {activeTab === 'ai' && (
          <AiDoctorView
            selectedMode={aiMode}
            onSelectMode={setAiMode}
            onlineConfigured={aiOnlineConfigured}
            isRunning={aiRunning}
            errorMessage={aiError}
            report={aiReport}
            scores={healthScores}
            appliedFixIds={appliedFixIds}
            onRunDiagnostic={(mode, note) => {
              void handleRunDiagnostic(mode, note);
            }}
            onApplyFix={handleApplyFix}
            onApplyAllFixes={handleApplyAllFixes}
          />
        )}

        {activeTab === 'security' && (
          <SecurityView
            antiCensorship={antiCensorship}
            security={security}
            rotationStep={rotationStep}
            vaultMeta={vaultMeta}
            onAntiCensorshipChange={setAntiCensorship}
            onSecurityChange={setSecurity}
            onRotateNow={() => {
              setRotationStep((s) => s + 1);
              pushEvent('چرخش دستی SNI و پورت انجام شد.');
            }}
            onSaveVault={handleSaveVault}
            onLoadVault={handleLoadVault}
            onWipeVault={handleWipeVault}
          />
        )}

        {activeTab === 'deliverables' && (
          <DeliverablesView
            tree={deliverables.tree}
            files={deliverables.files}
            selectedNode={activeNode}
            antiCensorship={antiCensorship}
            security={security}
            rotationStep={rotationStep}
          />
        )}
      </main>
    </div>
  );
}
