import { isPrivateOrLocalHostname } from './ipSafety.ts';
import { isResultFresh, sortNodesByScore } from './scoring.ts';
import {
  type AntiCensorshipSettings,
  ProxyProtocol,
  type SecuritySettings,
  type ServerNode,
  type UtlsFingerprint,
} from './vpnTypes.ts';

export type NetworkProfileId = 'balanced' | 'restricted' | 'mobile' | 'unstable';

export interface NetworkProfileSpec {
  id: NetworkProfileId;
  labelFa: string;
  shortFa: string;
  descriptionFa: string;
  antiCensorshipPatch: Partial<AntiCensorshipSettings>;
  securityPatch: Partial<SecuritySettings>;
}

export const NETWORK_PROFILES: NetworkProfileSpec[] = [
  {
    id: 'balanced',
    labelFa: 'متعادل (وای‌فای / ثابت)',
    shortFa: 'متعادل',
    descriptionFa: 'تعادل بین سرعت بالا و پنهان‌سازی استاندارد TLS.',
    antiCensorshipPatch: {
      utlsFingerprint: 'chrome',
      fragmentationEnabled: false,
      sniRotationEnabled: true,
      portRotationEnabled: false,
      obfuscationEnabled: true,
    },
    securityPatch: {
      dnsProtocol: 'doh',
      concurrencyLimit: 64,
      autoFailover: true,
      autoReconnect: true,
      killSwitch: true,
    },
  },
  {
    id: 'restricted',
    labelFa: 'فیلترینگ شدید / DPI سنگین',
    shortFa: 'فیلتر شدید',
    descriptionFa: 'فعال‌سازی Fragmentation، Reality، چرخش SNI و پورت با uTLS فایرفاکس.',
    antiCensorshipPatch: {
      utlsFingerprint: 'firefox',
      fragmentationEnabled: true,
      fragmentLength: '40-80',
      fragmentInterval: '10-25',
      realityEnabled: true,
      sniRotationEnabled: true,
      portRotationEnabled: true,
      obfuscationEnabled: true,
    },
    securityPatch: {
      dnsProtocol: 'doh',
      concurrencyLimit: 48,
      autoFailover: true,
      autoReconnect: true,
      killSwitch: true,
    },
  },
  {
    id: 'mobile',
    labelFa: 'دیتای همراه (4G / 5G)',
    shortFa: 'دیتای همراه',
    descriptionFa: 'کاهش مصرف و پایداری در تغییر دکل با uTLS اندروید و DoT.',
    antiCensorshipPatch: {
      utlsFingerprint: 'android',
      fragmentationEnabled: true,
      fragmentLength: '80-160',
      fragmentInterval: '10-20',
      sniRotationEnabled: true,
      obfuscationEnabled: true,
    },
    securityPatch: {
      dnsProtocol: 'dot',
      concurrencyLimit: 40,
      autoFailover: true,
      autoReconnect: true,
      killSwitch: true,
    },
  },
  {
    id: 'unstable',
    labelFa: 'اینترنت ناپایدار / پکت‌لاس بالا',
    shortFa: 'ناپایدار',
    descriptionFa: 'تنظیم استخر تست محافظه‌کارانه، failover حساس و تکه‌بندی ملایم.',
    antiCensorshipPatch: {
      utlsFingerprint: 'safari',
      fragmentationEnabled: true,
      fragmentLength: '100-200',
      fragmentInterval: '5-15',
      sniRotationEnabled: true,
      portRotationEnabled: true,
      obfuscationEnabled: true,
    },
    securityPatch: {
      dnsProtocol: 'doh',
      concurrencyLimit: 32,
      autoFailover: true,
      autoReconnect: true,
      killSwitch: true,
    },
  },
];

export type AiModeId =
  | 'offline_ip_doctor'
  | 'offline_config_auditor'
  | 'offline_anomaly_guard'
  | 'online_fast_triage'
  | 'online_deep_doctor'
  | 'online_architect';

export type AiModeKind = 'offline' | 'online';

export interface AiModeDefinition {
  id: AiModeId;
  kind: AiModeKind;
  titleFa: string;
  subtitleFa: string;
  bestForFa: string;
  modelId?: 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen';
}

export const AI_MODES: AiModeDefinition[] = [
  {
    id: 'offline_ip_doctor',
    kind: 'offline',
    titleFa: 'پزشک آفلاین IP',
    subtitleFa: 'تحلیل محلی IPهای خراب، تکراری و خصوصی',
    bestForFa: 'هر شبکه‌ای / حتی بدون اینترنت',
  },
  {
    id: 'offline_config_auditor',
    kind: 'offline',
    titleFa: 'ممیز آفلاین کانفیگ',
    subtitleFa: 'بررسی نشت DNS، Kill Switch و پارامترهای Reality',
    bestForFa: 'ممیزی سریع و قطعی امنیت',
  },
  {
    id: 'offline_anomaly_guard',
    kind: 'offline',
    titleFa: 'نگهبان آفلاین پایداری',
    subtitleFa: 'تشخیص جیتر، پکت‌لاس و پیشنهاد پروفایل شبکه',
    bestForFa: 'نت‌های ضعیف و ناپایدار',
  },
  {
    id: 'online_fast_triage',
    kind: 'online',
    titleFa: 'تریاژ سریع آنلاین',
    subtitleFa: 'بررسی سبک با مصرف بسیار پایین',
    bestForFa: 'دیتای همراه و پینگ بالا',
    modelId: 'gemini-3.5-flash-lite',
  },
  {
    id: 'online_deep_doctor',
    kind: 'online',
    titleFa: 'پزشک هوشمند آنلاین',
    subtitleFa: 'ریشه‌یابی دقیق مسدودسازی IP و خطاها',
    bestForFa: 'تشخیص جامع اختلال و فیلتر',
    modelId: 'gemini-helium',
  },
  {
    id: 'online_architect',
    kind: 'online',
    titleFa: 'مهندس عمیق آنلاین',
    subtitleFa: 'تحلیل عمیق لاگ، URI و معماری هسته',
    bestForFa: 'رفع باگ‌های پیچیده و کانفیگ',
    modelId: 'gemini-4-hydrogen',
  },
];

export type DiagnosticSeverity = 'critical' | 'warning' | 'info';

export type DiagnosticCategory = 'ip_health' | 'security' | 'stability' | 'config' | 'app';

export type AiFixActionType =
  | 'prune_dead_nodes'
  | 'deduplicate_nodes'
  | 'remove_private_ips'
  | 'select_best_node'
  | 'enable_fragmentation'
  | 'enable_reality'
  | 'enable_kill_switch'
  | 'enable_zero_log'
  | 'enable_auto_failover'
  | 'enable_auto_reconnect'
  | 'enable_sni_rotation'
  | 'enable_port_rotation'
  | 'rotate_now'
  | 'set_utls'
  | 'switch_dns_doh'
  | 'switch_dns_dot'
  | 'apply_profile_restricted'
  | 'apply_profile_unstable'
  | 'apply_profile_mobile';

export interface AiFixAction {
  type: AiFixActionType;
  labelFa: string;
  value?: string;
}

export interface DiagnosticFinding {
  id: string;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  titleFa: string;
  detailFa: string;
  affectedCount?: number;
  fix?: AiFixAction;
  applied?: boolean;
}

export interface DiagnosticReport {
  modeId: AiModeId;
  modeKind: AiModeKind;
  modelLabel: string;
  generatedAt: number;
  summaryFa: string;
  healthScore: number; // 0..100
  ipHealthScore: number; // 0..100
  securityScore: number; // 0..100
  stabilityScore: number; // 0..100
  findings: DiagnosticFinding[];
  technicalNotes?: string;
}

export interface AppDiagnosticSnapshot {
  nodes: ServerNode[];
  activeNodeId: string | null;
  antiCensorship: AntiCensorshipSettings;
  security: SecuritySettings;
  networkProfile: NetworkProfileId;
  userNote?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function findDuplicateNodeKeys(nodes: ServerNode[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const node of nodes) {
    const key = `${node.host.toLowerCase()}:${node.port}:${node.protocol}`;
    if (seen.has(key)) {
      duplicates.add(node.id);
    } else {
      seen.add(key);
    }
  }
  return duplicates;
}

export function deduplicateNodeList(nodes: ServerNode[]): { kept: ServerNode[]; removedCount: number } {
  const seen = new Set<string>();
  const kept: ServerNode[] = [];
  let removedCount = 0;
  for (const node of nodes) {
    const key = `${node.host.toLowerCase()}:${node.port}:${node.protocol}`;
    if (seen.has(key)) {
      removedCount += 1;
    } else {
      seen.add(key);
      kept.push(node);
    }
  }
  return { kept, removedCount };
}

export function removePrivateIpNodes(nodes: ServerNode[]): { kept: ServerNode[]; removedCount: number } {
  const kept: ServerNode[] = [];
  let removedCount = 0;
  for (const node of nodes) {
    if (isPrivateOrLocalHostname(node.host)) {
      removedCount += 1;
    } else {
      kept.push(node);
    }
  }
  return { kept, removedCount };
}

export function computeHealthBreakdown(snapshot: AppDiagnosticSnapshot): {
  ipHealthScore: number;
  securityScore: number;
  stabilityScore: number;
  overallScore: number;
} {
  const { nodes, antiCensorship, security } = snapshot;

  // IP health score
  let ipScore = 100;
  if (nodes.length === 0) {
    ipScore = 0;
  } else {
    const privateCount = nodes.filter((n) => isPrivateOrLocalHostname(n.host)).length;
    const dupCount = findDuplicateNodeKeys(nodes).size;
    const tested = nodes.filter((n) => Boolean(n.metrics));
    const deadCount = tested.filter((n) => n.metrics && !n.metrics.alive).length;
    const lossyCount = tested.filter(
      (n) => n.metrics && n.metrics.alive && n.metrics.packetLossPct > 10
    ).length;
    ipScore -= Math.min(40, privateCount * 15);
    ipScore -= Math.min(20, dupCount * 5);
    if (tested.length > 0) {
      ipScore -= Math.round((deadCount / tested.length) * 35);
      ipScore -= Math.round((lossyCount / tested.length) * 20);
    }
  }

  // Security & anti-censorship score
  let secScore = 100;
  if (!security.zeroTrafficLogging) secScore -= 25;
  if (!security.killSwitch) secScore -= 20;
  if (!security.autoFailover) secScore -= 10;
  if (!security.autoReconnect) secScore -= 8;
  if (!antiCensorship.fragmentationEnabled) secScore -= 12;
  if (!antiCensorship.realityEnabled) secScore -= 10;
  if (!antiCensorship.sniRotationEnabled) secScore -= 8;
  if (!security.dnsServer.startsWith('https://') && security.dnsProtocol === 'doh') {
    secScore -= 12;
  }

  // Stability score
  let stabScore = 88;
  const aliveTested = nodes.filter((n) => n.metrics && n.metrics.alive);
  if (aliveTested.length > 0) {
    const avgStability =
      aliveTested.reduce((acc, n) => acc + (n.metrics?.stabilityScore ?? 80), 0) /
      aliveTested.length;
    const avgLoss =
      aliveTested.reduce((acc, n) => acc + (n.metrics?.packetLossPct ?? 0), 0) /
      aliveTested.length;
    stabScore = Math.round(avgStability * 0.75 + clamp(100 - avgLoss * 4, 0, 100) * 0.25);
  }
  if (security.concurrencyLimit > 80) stabScore -= 6;

  ipScore = clamp(Math.round(ipScore), 0, 100);
  secScore = clamp(Math.round(secScore), 0, 100);
  stabScore = clamp(Math.round(stabScore), 0, 100);
  const overallScore = clamp(
    Math.round(ipScore * 0.35 + secScore * 0.4 + stabScore * 0.25),
    0,
    100
  );

  return {
    ipHealthScore: ipScore,
    securityScore: secScore,
    stabilityScore: stabScore,
    overallScore,
  };
}

/**
 * Pure deterministic offline diagnostic engine.
 * Works instantaneously with zero internet access on any device or network.
 */
export function runOfflineDiagnostics(
  modeId: 'offline_ip_doctor' | 'offline_config_auditor' | 'offline_anomaly_guard',
  snapshot: AppDiagnosticSnapshot
): DiagnosticReport {
  const { nodes, activeNodeId, antiCensorship, security } = snapshot;
  const scores = computeHealthBreakdown(snapshot);
  const findings: DiagnosticFinding[] = [];
  const activeNode = nodes.find((n) => n.id === activeNodeId) ?? null;

  const privateNodes = nodes.filter((n) => isPrivateOrLocalHostname(n.host));
  const duplicateIds = findDuplicateNodeKeys(nodes);
  const testedNodes = nodes.filter((n) => Boolean(n.metrics));
  const deadNodes = testedNodes.filter((n) => n.metrics && !n.metrics.alive);
  const lossyNodes = testedNodes.filter(
    (n) => n.metrics && n.metrics.alive && n.metrics.packetLossPct > 10
  );
  const staleNodes = testedNodes.filter(
    (n) => !isResultFresh(n.metrics, security.cacheTtlMinutes)
  );
  const invalidPortNodes = nodes.filter(
    (n) => !Number.isInteger(n.port) || n.port < 1 || n.port > 65535
  );
  const weakRealityNodes = nodes.filter(
    (n) =>
      n.protocol === ProxyProtocol.VLESS_REALITY &&
      (!n.tls.publicKey || n.tls.publicKey.length < 12)
  );
  const highJitterNodes = testedNodes.filter(
    (n) => n.metrics && n.metrics.alive && n.metrics.stabilityScore < 65
  );

  // Mode-focused findings (still surfacing critical issues everywhere)
  if (modeId === 'offline_ip_doctor' || privateNodes.length > 0 || deadNodes.length > 0) {
    if (privateNodes.length > 0) {
      findings.push({
        id: 'ip-private',
        severity: 'critical',
        category: 'ip_health',
        titleFa: `شناسایی ${privateNodes.length} IP داخلی یا محلی در مخزن`,
        detailFa:
          'آدرس‌های loopback یا خصوصی (RFC1918) در لیست عمومی قرار دارند و باعث خطای اتصال یا ناهنجاری مسیر می‌شوند.',
        affectedCount: privateNodes.length,
        fix: { type: 'remove_private_ips', labelFa: 'پاک‌سازی IPهای داخلی' },
      });
    }

    if (deadNodes.length > 0) {
      findings.push({
        id: 'ip-dead',
        severity: 'critical',
        category: 'ip_health',
        titleFa: `${deadNodes.length} نود بدون پاسخ (Timeout / Dead)`,
        detailFa:
          'این سرورها در تست اخیر پاسخ نداده‌اند و بهتر است برای افزایش سرعت انتخاب خودکار حذف شوند.',
        affectedCount: deadNodes.length,
        fix: { type: 'prune_dead_nodes', labelFa: 'حذف نودهای مرده' },
      });
    }

    if (duplicateIds.size > 0) {
      findings.push({
        id: 'ip-duplicates',
        severity: 'warning',
        category: 'ip_health',
        titleFa: `یافتن ${duplicateIds.size} رکورد تکراری (IP:Port:Protocol)`,
        detailFa:
          'ورودی‌های تکراری باعث هدررفت زمان تست هم‌زمان و کاهش دقت امتیازدهی Failover می‌شوند.',
        affectedCount: duplicateIds.size,
        fix: { type: 'deduplicate_nodes', labelFa: 'حذف رکوردهای تکراری' },
      });
    }

    if (invalidPortNodes.length > 0) {
      findings.push({
        id: 'ip-invalid-port',
        severity: 'critical',
        category: 'ip_health',
        titleFa: `${invalidPortNodes.length} سرور با پورت نامعتبر`,
        detailFa: 'بازه مجاز پورت‌ها ۱ تا ۶۵۵۳۵ است؛ این موارد باید اصلاح یا حذف شوند.',
        affectedCount: invalidPortNodes.length,
      });
    }

    if (testedNodes.length === 0 && modeId === 'offline_ip_doctor') {
      findings.push({
        id: 'ip-untested',
        severity: 'info',
        category: 'ip_health',
        titleFa: 'هنوز هیچ سروری در این نشست تست نشده است',
        detailFa:
          'برای کشف IPهای مسدود یا کند و محاسبه امتیاز واقعی، یک بار تست هم‌زمان را در تب «سرورها و تست» اجرا کنید.',
      });
    } else if (activeNode && testedNodes.length > 0) {
      const sorted = sortNodesByScore(testedNodes.filter((n) => n.metrics?.alive));
      const best = sorted[0];
      if (best && best.id !== activeNode.id && (best.metrics?.compositeScore ?? 0) > (activeNode.metrics?.compositeScore ?? 0) + 5) {
        findings.push({
          id: 'ip-better-node',
          severity: 'info',
          category: 'ip_health',
          titleFa: `سرور سریع‌تر در دسترس است: ${best.countryFa} (${best.city})`,
          detailFa: `امتیاز سرور فعلی ${(activeNode.metrics?.compositeScore ?? 0).toFixed(1)} است اما ${best.name} امتیاز ${(best.metrics?.compositeScore ?? 0).toFixed(1)} دارد.`,
          fix: { type: 'select_best_node', labelFa: 'سوییچ به بهترین سرور' },
        });
      }
    }
  }

  if (modeId === 'offline_config_auditor' || !security.zeroTrafficLogging || !security.killSwitch) {
    if (!security.zeroTrafficLogging) {
      findings.push({
        id: 'cfg-log',
        severity: 'critical',
        category: 'security',
        titleFa: 'ثبت لاگ ترافیک فعال است',
        detailFa:
          'حالت Zero-Log خاموش است؛ برای حفظ حریم خصوصی کاربر، لاگ هسته‌ی VPN باید غیرفعال شود.',
        fix: { type: 'enable_zero_log', labelFa: 'فعال‌سازی Zero-Log' },
      });
    }

    if (!security.killSwitch) {
      findings.push({
        id: 'cfg-killswitch',
        severity: 'critical',
        category: 'security',
        titleFa: 'Kill Switch غیرفعال است',
        detailFa:
          'در صورت قطع ناگهانی تونل، امکان نشت IP واقعی و درخواست‌های DNS خارج از تونل وجود دارد.',
        fix: { type: 'enable_kill_switch', labelFa: 'فعال‌سازی Kill Switch' },
      });
    }

    if (!antiCensorship.fragmentationEnabled) {
      findings.push({
        id: 'cfg-fragment',
        severity: 'warning',
        category: 'config',
        titleFa: 'تکه‌بندی TLS (Fragmentation) خاموش است',
        detailFa:
          'در شبکه‌های دارای فیلترینگ SNI، فعال‌سازی Fragmentation نرخ عبور TLS Handshake را به‌شدت بالا می‌برد.',
        fix: { type: 'enable_fragmentation', labelFa: 'فعال‌سازی Fragmentation' },
      });
    }

    if (!antiCensorship.realityEnabled) {
      findings.push({
        id: 'cfg-reality',
        severity: 'warning',
        category: 'config',
        titleFa: 'حالت Reality خاموش است',
        detailFa:
          'برای نودهای VLESS فعال‌بودن Reality از شناسایی گواهی TLS و مسدودسازی فعال جلوگیری می‌کند.',
        fix: { type: 'enable_reality', labelFa: 'فعال‌سازی Reality' },
      });
    }

    if (!antiCensorship.sniRotationEnabled) {
      findings.push({
        id: 'cfg-sni-rot',
        severity: 'info',
        category: 'config',
        titleFa: 'چرخش خودکار SNI غیرفعال است',
        detailFa:
          'با فعال‌سازی چرخش SNI، در هر Failover دامنه‌ی پوشش تغییر می‌کند تا الگوهای تکراری فیلتر نشوند.',
        fix: { type: 'enable_sni_rotation', labelFa: 'فعال‌سازی چرخش SNI' },
      });
    }

    if (weakRealityNodes.length > 0) {
      findings.push({
        id: 'cfg-weak-reality',
        severity: 'warning',
        category: 'config',
        titleFa: `${weakRealityNodes.length} نود VLESS فاقد کلید عمومی Reality معتبر`,
        detailFa:
          'پارامتر publicKey برای اتصال Reality ضروری است؛ لینک اشتراک این نودها را بررسی کنید.',
        affectedCount: weakRealityNodes.length,
      });
    }

    if (security.dnsProtocol === 'doh' && !security.dnsServer.startsWith('https://')) {
      findings.push({
        id: 'cfg-dns-mismatch',
        severity: 'warning',
        category: 'security',
        titleFa: 'ناسازگاری آدرس DNS با پروتکل DoH',
        detailFa: 'آدرس DNS انتخابی باید با https:// آغاز شود یا پروتکل به DoT تغییر یابد.',
        fix: { type: 'switch_dns_doh', labelFa: 'تنظیم DoH استاندارد (1.1.1.1)' },
      });
    }
  }

  if (modeId === 'offline_anomaly_guard') {
    if (lossyNodes.length > 0) {
      findings.push({
        id: 'stab-loss',
        severity: 'warning',
        category: 'stability',
        titleFa: `${lossyNodes.length} نود دارای پکت‌لاس بالای ۱۰٪`,
        detailFa:
          'این نودها برای تماس صوتی و استریم نامناسب‌اند؛ پیشنهاد می‌شود پروفایل «اینترنت ناپایدار» اعمال شود.',
        affectedCount: lossyNodes.length,
        fix: { type: 'apply_profile_unstable', labelFa: 'اعمال پروفایل ناپایدار' },
      });
    }

    if (highJitterNodes.length > 0) {
      findings.push({
        id: 'stab-jitter',
        severity: 'warning',
        category: 'stability',
        titleFa: `نوسان تأخیر (Jitter) بالا در ${highJitterNodes.length} سرور`,
        detailFa:
          'تفاوت زیاد میان نمونه‌های پینگ نشان‌دهنده‌ی ازدحام مسیر یا محدودسازی لحظه‌ای است.',
        affectedCount: highJitterNodes.length,
        fix: { type: 'rotate_now', labelFa: 'چرخش فوری SNI و پورت' },
      });
    }

    if (!security.autoFailover) {
      findings.push({
        id: 'stab-failover',
        severity: 'warning',
        category: 'stability',
        titleFa: 'Failover خودکار خاموش است',
        detailFa:
          'در صورت قطع ناگهانی سرور، اپ به‌صورت خودکار به سرور سالم بعدی سوییچ نخواهد کرد.',
        fix: { type: 'enable_auto_failover', labelFa: 'فعال‌سازی Failover' },
      });
    }

    if (!security.autoReconnect) {
      findings.push({
        id: 'stab-reconnect',
        severity: 'info',
        category: 'stability',
        titleFa: 'اتصال مجدد خودکار غیرفعال است',
        detailFa: 'برای جابجایی بدون وقفه میان وای‌فای و دیتای همراه آن را روشن کنید.',
        fix: { type: 'enable_auto_reconnect', labelFa: 'فعال‌سازی اتصال مجدد' },
      });
    }

    if (staleNodes.length > 0) {
      findings.push({
        id: 'stab-stale',
        severity: 'info',
        category: 'stability',
        titleFa: `${staleNodes.length} نتیجه‌ی تست منقضی شده است (TTL)`,
        detailFa: 'اجرای دوباره‌ی تست هم‌زمان امتیازدهی را بر اساس وضعیت فعلی شبکه به‌روز می‌کند.',
        affectedCount: staleNodes.length,
      });
    }

    if (antiCensorship.utlsFingerprint !== 'firefox' && antiCensorship.portRotationEnabled === false) {
      findings.push({
        id: 'stab-dpi-profile',
        severity: 'info',
        category: 'config',
        titleFa: 'امکان بهینه‌سازی برای شبکه‌های با فیلترینگ شدید',
        detailFa:
          'اگر با اختلال TLS Handshake یا قطعی لحظه‌ای مواجه هستید، پروفایل «فیلتر شدید» را فعال کنید.',
        fix: { type: 'apply_profile_restricted', labelFa: 'اعمال پروفایل فیلتر شدید' },
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      id: 'all-healthy',
      severity: 'info',
      category: 'app',
      titleFa: 'هیچ اشکال بحرانی در این اسکن آفلاین یافت نشد',
      detailFa:
        'تنظیمات امنیتی، ساختار IPها و مکانیزم‌های ضدفیلترینگ در وضعیت سالم قرار دارند.',
    });
  }

  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;
  const modeMeta = AI_MODES.find((m) => m.id === modeId);

  const summaryFa =
    criticalCount > 0
      ? `${criticalCount} مورد بحرانی و ${warningCount} هشدار توسط موتور آفلاین شناسایی شد؛ می‌توانید با یک کلیک آن‌ها را اصلاح کنید.`
      : warningCount > 0
      ? `${warningCount} هشدار بهینه‌سازی یافت شد؛ وضعیت کلی سیستم قابل قبول است.`
      : 'اسکن آفلاین کامل شد و هیچ ایراد مهمی در IPها یا پیکربندی فعلی مشاهده نشد.';

  return {
    modeId,
    modeKind: 'offline',
    modelLabel: `${modeMeta?.titleFa ?? 'موتور آفلاین'} · بدون نیاز به اینترنت`,
    generatedAt: Date.now(),
    summaryFa,
    healthScore: scores.overallScore,
    ipHealthScore: scores.ipHealthScore,
    securityScore: scores.securityScore,
    stabilityScore: scores.stabilityScore,
    findings,
  };
}

export function normalizeUtls(val?: string): UtlsFingerprint {
  const allowed: UtlsFingerprint[] = [
    'chrome',
    'firefox',
    'safari',
    'ios',
    'android',
    'edge',
    'random',
  ];
  return val && allowed.includes(val as UtlsFingerprint)
    ? (val as UtlsFingerprint)
    : 'firefox';
}
