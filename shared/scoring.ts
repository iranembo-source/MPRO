import {
  DEFAULT_SCORING_WEIGHTS,
  type NodeMetrics,
  type ScoringWeights,
  type ServerNode,
} from './vpnTypes.ts';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeWeights(weights: ScoringWeights): ScoringWeights {
  const safePing = Math.max(0, weights.ping);
  const safeLoss = Math.max(0, weights.loss);
  const safeSpeed = Math.max(0, weights.speed);
  const safeStability = Math.max(0, weights.stability);
  const total = safePing + safeLoss + safeSpeed + safeStability;
  if (total <= 0) {
    return DEFAULT_SCORING_WEIGHTS;
  }
  return {
    ping: safePing / total,
    loss: safeLoss / total,
    speed: safeSpeed / total,
    stability: safeStability / total,
  };
}

/**
 * Computes stability (0..100) from consecutive latency samples using coefficient of variation.
 * Low variance = high stability.
 */
export function computeStabilityScore(samples: number[]): number {
  if (samples.length === 0) return 0;
  if (samples.length === 1) return 85;
  const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
  if (mean <= 0) return 0;
  const variance = samples.reduce((sum, v) => sum + (v - mean) ** 2, 0) / samples.length;
  const stdDev = Math.sqrt(variance);
  const jitterRatio = stdDev / mean; // 0 = rock solid, 0.5+ = unstable
  return clamp(Math.round((1 - jitterRatio * 2) * 100), 0, 100);
}

/**
 * Composite Score = wPing*pingScore + wLoss*lossScore + wSpeed*speedScore + wStability*stabilityScore
 * Output range: 0..100 (0 for dead nodes).
 */
export function calculateCompositeScore(
  metrics: Pick<
    NodeMetrics,
    'tcpPingMs' | 'tunnelLatencyMs' | 'packetLossPct' | 'downloadMbps' | 'stabilityScore' | 'alive'
  >,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): number {
  if (!metrics.alive || metrics.packetLossPct >= 95) {
    return 0;
  }

  const w = normalizeWeights(weights);
  // Effective latency favors real tunnel HTTP latency (generate_204) over raw TCP ping
  const effectivePing = metrics.tunnelLatencyMs * 0.7 + metrics.tcpPingMs * 0.3;
  // 20ms => ~100, 600ms => ~0
  const pingScore = clamp(((600 - effectivePing) / 580) * 100, 0, 100);
  // 0% loss => 100, 25%+ loss => 0
  const lossScore = clamp(((25 - metrics.packetLossPct) / 25) * 100, 0, 100);
  // 100+ Mbps => 100, 0 Mbps => 0
  const speedScore = clamp((metrics.downloadMbps / 100) * 100, 0, 100);
  const stabilityScore = clamp(metrics.stabilityScore, 0, 100);

  const score =
    w.ping * pingScore +
    w.loss * lossScore +
    w.speed * speedScore +
    w.stability * stabilityScore;

  return Math.round(clamp(score, 0, 100) * 10) / 10;
}

export function isNodeHealthy(
  node: ServerNode,
  maxLatencyMs = 950,
  maxLossPct = 20,
  minSpeedMbps = 1.5
): boolean {
  if (!node.metrics) return true; // Untested nodes remain eligible until probed
  if (!node.metrics.alive) return false;
  if (node.metrics.tunnelLatencyMs > maxLatencyMs) return false;
  if (node.metrics.packetLossPct > maxLossPct) return false;
  if (node.metrics.downloadMbps < minSpeedMbps) return false;
  return true;
}

export function isResultFresh(metrics: NodeMetrics | undefined, ttlMinutes: number, now = Date.now()): boolean {
  if (!metrics) return false;
  const ttlMs = Math.max(1, ttlMinutes) * 60_000;
  return now - metrics.testedAt <= ttlMs;
}

export function pruneDeadNodes(
  nodes: ServerNode[],
  options?: { maxLatencyMs?: number; maxLossPct?: number; minSpeedMbps?: number }
): { kept: ServerNode[]; prunedCount: number } {
  const kept: ServerNode[] = [];
  let prunedCount = 0;
  for (const node of nodes) {
    if (
      isNodeHealthy(
        node,
        options?.maxLatencyMs ?? 950,
        options?.maxLossPct ?? 20,
        options?.minSpeedMbps ?? 1.5
      )
    ) {
      kept.push(node);
    } else {
      prunedCount += 1;
    }
  }
  return { kept, prunedCount };
}

export function sortNodesByScore(nodes: ServerNode[]): ServerNode[] {
  return [...nodes].sort((a, b) => {
    const aAlive = a.metrics?.alive ? 1 : a.metrics ? 0 : -1;
    const bAlive = b.metrics?.alive ? 1 : b.metrics ? 0 : -1;
    if (aAlive !== bAlive) return bAlive - aAlive;
    const aScore = a.metrics?.compositeScore ?? -1;
    const bScore = b.metrics?.compositeScore ?? -1;
    if (bScore !== aScore) return bScore - aScore;
    const aPing = a.metrics?.tunnelLatencyMs ?? Number.MAX_SAFE_INTEGER;
    const bPing = b.metrics?.tunnelLatencyMs ?? Number.MAX_SAFE_INTEGER;
    return aPing - bPing;
  });
}

export function selectBestNode(
  nodes: ServerNode[],
  countryCode: string = 'AUTO',
  excludeIds: string[] = []
): ServerNode | null {
  const excluded = new Set(excludeIds);
  const filtered = nodes.filter((node) => {
    if (excluded.has(node.id)) return false;
    if (countryCode !== 'AUTO' && node.countryCode !== countryCode) return false;
    if (node.metrics && !node.metrics.alive) return false;
    return true;
  });
  const sorted = sortNodesByScore(filtered);
  return sorted[0] ?? null;
}

export function getNextFailoverNode(
  nodes: ServerNode[],
  currentNodeId: string,
  countryCode: string = 'AUTO',
  alreadyTried: string[] = []
): ServerNode | null {
  const exclude = Array.from(new Set([currentNodeId, ...alreadyTried]));
  return (
    selectBestNode(nodes, countryCode, exclude) ??
    selectBestNode(nodes, 'AUTO', exclude)
  );
}

/**
 * Bounded concurrency worker pool (e.g., 50 to 100 concurrent tests).
 * Guarantees active workers never exceed concurrencyLimit.
 */
export async function runConcurrentPool<T, R>(
  items: T[],
  concurrencyLimit: number,
  worker: (item: T, index: number) => Promise<R>,
  onProgress?: (completed: number, total: number, result: R) => void
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = clamp(Math.floor(concurrencyLimit) || 1, 1, 100);
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let completed = 0;

  async function runWorker(): Promise<void> {
    while (true) {
      const current = nextIndex;
      if (current >= items.length) return;
      nextIndex += 1;
      const result = await worker(items[current], current);
      results[current] = result;
      completed += 1;
      if (onProgress) {
        onProgress(completed, items.length, result);
      }
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

/**
 * Deterministic-seedable pseudo-random rotation helpers for SNI and port cycling.
 */
export function rotateSni(currentSni: string, pool: string[], seedIndex = 0): string {
  const cleanPool = pool.map((s) => s.trim()).filter(Boolean);
  if (cleanPool.length === 0) return currentSni;
  const idx = Math.abs(seedIndex) % cleanPool.length;
  return cleanPool[idx];
}

export function rotatePort(currentPort: number, pool: number[], seedIndex = 0): number {
  const cleanPool = pool.filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535);
  if (cleanPool.length === 0) return currentPort;
  const idx = Math.abs(seedIndex) % cleanPool.length;
  return cleanPool[idx];
}
