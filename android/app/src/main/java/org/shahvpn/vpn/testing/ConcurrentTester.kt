package org.shahvpn.vpn.testing

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

data class ServerNode(
    val id: String,
    val host: String,
    val port: Int,
    val countryCode: String,
    val protocol: String,
    val uri: String
)

data class ProbeMetrics(
    val nodeId: String,
    val tcpPingMs: Int,
    val tunnelLatencyMs: Int,
    val packetLossPct: Double,
    val downloadMbps: Double,
    val stabilityScore: Double,
    val compositeScore: Double,
    val alive: Boolean,
    val testedAtMs: Long
)

data class ScoringWeights(
    val ping: Double = 0.35,
    val loss: Double = 0.25,
    val speed: Double = 0.25,
    val stability: Double = 0.15
)

class ConcurrentTester(
    private val concurrencyLimit: Int = 64,
    private val cacheTtlMs: Long = TimeUnit.MINUTES.toMillis(15),
    private val weights: ScoringWeights = ScoringWeights()
) {
    private val cache = mutableMapOf<String, ProbeMetrics>()
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(4, TimeUnit.SECONDS)
        .readTimeout(6, TimeUnit.SECONDS)
        .build()

    suspend fun testBatch(nodes: List<ServerNode>, forceRefresh: Boolean = false): List<ProbeMetrics> =
        coroutineScope {
            val semaphore = Semaphore(concurrencyLimit.coerceIn(1, 100))
            val now = System.currentTimeMillis()

            nodes.map { node ->
                async(Dispatchers.IO) {
                    val cached = cache[node.id]
                    if (!forceRefresh && cached != null && now - cached.testedAtMs <= cacheTtlMs) {
                        return@async cached
                    }
                    semaphore.withPermit {
                        val measured = probeNode(node, now)
                        cache[node.id] = measured
                        measured
                    }
                }
            }.awaitAll()
                .filter { it.alive }
                .sortedByDescending { it.compositeScore }
        }

    private suspend fun probeNode(node: ServerNode, now: Long): ProbeMetrics =
        withContext(Dispatchers.IO) {
            val samples = mutableListOf<Int>()
            var failures = 0
            val rounds = 3

            repeat(rounds) {
                val rtt = measureTcpPing(node.host, node.port, timeoutMs = 1500)
                if (rtt != null) samples.add(rtt) else failures += 1
            }

            if (samples.isEmpty()) {
                return@withContext ProbeMetrics(
                    nodeId = node.id,
                    tcpPingMs = 9999,
                    tunnelLatencyMs = 9999,
                    packetLossPct = 100.0,
                    downloadMbps = 0.0,
                    stabilityScore = 0.0,
                    compositeScore = 0.0,
                    alive = false,
                    testedAtMs = now
                )
            }

            val tcpPing = samples.average().toInt()
            val lossPct = (failures.toDouble() / rounds) * 100.0
            val tunnelMs = measureHttp204("https://www.gstatic.com/generate_204") ?: (tcpPing + 40)
            val speedMbps = measureSmallDownload("https://speed.cloudflare.com/__down?bytes=262144")
            val stability = computeStability(samples)
            val score = calculateScore(tcpPing, tunnelMs, lossPct, speedMbps, stability)

            ProbeMetrics(
                nodeId = node.id,
                tcpPingMs = tcpPing,
                tunnelLatencyMs = tunnelMs,
                packetLossPct = lossPct,
                downloadMbps = speedMbps,
                stabilityScore = stability,
                compositeScore = score,
                alive = lossPct < 50.0 && tunnelMs < 1500,
                testedAtMs = now
            )
        }

    private fun measureTcpPing(host: String, port: Int, timeoutMs: Int): Int? {
        return runCatching {
            val start = System.nanoTime()
            Socket().use { socket ->
                socket.connect(InetSocketAddress(host, port), timeoutMs)
            }
            ((System.nanoTime() - start) / 1_000_000L).toInt()
        }.getOrNull()
    }

    private fun measureHttp204(url: String): Int? {
        return runCatching {
            val start = System.nanoTime()
            val req = Request.Builder().url(url).get().build()
            httpClient.newCall(req).execute().use { resp ->
                if (resp.code in 200..299) {
                    ((System.nanoTime() - start) / 1_000_000L).toInt()
                } else null
            }
        }.getOrNull()
    }

    private fun measureSmallDownload(url: String): Double {
        return runCatching {
            val start = System.nanoTime()
            val req = Request.Builder().url(url).get().build()
            httpClient.newCall(req).execute().use { resp ->
                val bytes = resp.body?.bytes()?.size ?: return 0.0
                val seconds = max(0.05, (System.nanoTime() - start) / 1_000_000_000.0)
                (bytes * 8.0) / (seconds * 1_000_000.0)
            }
        }.getOrDefault(0.0)
    }

    private fun computeStability(samples: List<Int>): Double {
        if (samples.size <= 1) return 85.0
        val mean = samples.average()
        if (mean <= 0.0) return 0.0
        val variance = samples.map { (it - mean) * (it - mean) }.average()
        val jitterRatio = sqrt(variance) / mean
        return ((1.0 - jitterRatio * 2.0) * 100.0).coerceIn(0.0, 100.0)
    }

    private fun calculateScore(
        tcpPing: Int,
        tunnelMs: Int,
        lossPct: Double,
        speedMbps: Double,
        stability: Double
    ): Double {
        val effectivePing = tunnelMs * 0.7 + tcpPing * 0.3
        val pingScore = (((600.0 - effectivePing) / 580.0) * 100.0).coerceIn(0.0, 100.0)
        val lossScore = (((25.0 - lossPct) / 25.0) * 100.0).coerceIn(0.0, 100.0)
        val speedScore = ((speedMbps / 100.0) * 100.0).coerceIn(0.0, 100.0)
        val total = weights.ping + weights.loss + weights.speed + weights.stability
        return min(
            100.0,
            max(
                0.0,
                (weights.ping * pingScore +
                    weights.loss * lossScore +
                    weights.speed * speedScore +
                    weights.stability * stability) / total
            )
        )
    }
}
