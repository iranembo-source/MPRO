package org.shahvpn.vpn.data

import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.shahvpn.vpn.security.EncryptedVault
import java.util.concurrent.TimeUnit

data class FeedSource(
    val name: String,
    val url: String,
    val frontHostHeader: String? = null
)

class ServerRepository(
    private val vault: EncryptedVault,
    private val sources: List<FeedSource> = defaultSources()
) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .build()

    suspend fun refreshWithFallback(): List<String> = withContext(Dispatchers.IO) {
        for (source in sources) {
            val payload = fetchSource(source)
            if (!payload.isNullOrBlank()) {
                val decoded = decodeIfBase64(payload)
                val uris = decoded.lines().map { it.trim() }.filter { it.contains("://") }
                if (uris.isNotEmpty()) {
                    vault.saveEncrypted("nodes_cache", uris.joinToString("\n"))
                    return@withContext uris
                }
            }
        }
        val cached = vault.readDecrypted("nodes_cache").orEmpty()
        cached.lines().filter { it.contains("://") }
    }

    private fun fetchSource(source: FeedSource): String? = runCatching {
        val builder = Request.Builder().url(source.url).get()
        if (!source.frontHostHeader.isNullOrBlank()) {
            builder.header("Host", source.frontHostHeader)
        }
        client.newCall(builder.build()).execute().use { response ->
            if (response.isSuccessful) response.body?.string() else null
        }
    }.getOrNull()

    private fun decodeIfBase64(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.contains("://")) return trimmed
        return runCatching {
            String(Base64.decode(trimmed, Base64.DEFAULT), Charsets.UTF_8)
        }.getOrDefault(trimmed)
    }

    companion object {
        fun defaultSources() = listOf(
            FeedSource("API", "https://api.shahvpn.org/v2/nodes"),
            FeedSource("Subscription", "https://sub.shahvpn.org/bundle.b64"),
            FeedSource("GitHub CDN", "https://cdn.jsdelivr.net/gh/shahvpn/pool/nodes.enc"),
            FeedSource("Alt Domain", "https://mirror-edge.fast-assets.net/pool.json"),
            FeedSource("Domain Fronting", "https://edge-cdn.example.net/v2/nodes", frontHostHeader = "api.shahvpn.org")
        )
    }
}
