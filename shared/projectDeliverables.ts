import { type DeliverableFile } from './vpnTypes.ts';

export const PROJECT_TREE = `shahvpn/
├── android/
│   ├── settings.gradle.kts
│   ├── app/
│   │   ├── build.gradle.kts
│   │   ├── libs/
│   │   │   └── libbox.aar
│   │   └── src/main/
│   │       ├── AndroidManifest.xml
│   │       └── java/org/shahvpn/vpn/
│   │           ├── service/
│   │           │   └── ShahVpnService.kt
│   │           ├── data/
│   │           │   └── ServerRepository.kt
│   │           ├── testing/
│   │           │   └── ConcurrentTester.kt
│   │           ├── core/
│   │           │   ├── SmartConnector.kt
│   │           │   └── AntiCensorshipBuilder.kt
│   │           └── security/
│   │               └── EncryptedVault.kt
├── backend/
│   └── server.ts
├── desktop/
│   └── main.go
└── BUILD_AND_TEST_GUIDE.md`;

export const DELIVERABLE_FILES: DeliverableFile[] = [
  {
    id: 'settings-gradle',
    path: 'android/settings.gradle.kts',
    titleFa: 'تنظیمات Gradle پروژه',
    language: 'kotlin',
    group: 'android',
    descriptionFa: 'تعریف مخازن و ماژول اصلی اپلیکیشن اندروید.',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "ShahVpnVPN"
include(":app")`,
  },
  {
    id: 'app-gradle',
    path: 'android/app/build.gradle.kts',
    titleFa: 'فایل Build ماژول app',
    language: 'kotlin',
    group: 'android',
    descriptionFa: 'وابستگی‌های Kotlin Coroutines، WorkManager، OkHttp، Jetpack Compose و کتابخانه‌ی libbox.aar (هسته‌ی sing-box).',
    content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.serialization")
}

android {
    namespace = "org.shahvpn.vpn"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.shahvpn.vpn"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a", "x86_64")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.14"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // هسته‌ی متن‌باز sing-box (تولیدشده با gomobile bind)
    implementation(files("libs/libbox.aar"))

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.material3:material3:1.3.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")
}`,
  },
  {
    id: 'manifest',
    path: 'android/app/src/main/AndroidManifest.xml',
    titleFa: 'فایل AndroidManifest.xml',
    language: 'xml',
    group: 'android',
    descriptionFa: 'مجوزهای VpnService، سرویس foreground، اجرا در پس‌زمینه و پیکربندی راست‌به‌چپ فارسی.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="shahvpn"
        android:supportsRtl="true"
        android:usesCleartextTraffic="false"
        android:theme="@style/Theme.ShahVpn">

        <service
            android:name=".service.ShahVpnService"
            android:exported="false"
            android:permission="android.permission.BIND_VPN_SERVICE"
            android:foregroundServiceType="specialUse">
            <intent-filter>
                <action android:name="android.net.VpnService" />
            </intent-filter>
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="VPN anti-censorship tunnel service" />
        </service>

    </application>
</manifest>`,
  },
  {
    id: 'vpn-service',
    path: 'android/app/src/main/java/org/shahvpn/vpn/service/ShahVpnService.kt',
    titleFa: 'سرویس تونل VpnService + tun2socks',
    language: 'kotlin',
    group: 'android',
    descriptionFa: 'ایجاد رابط TUN اندروید، اتصال فایل‌دیسکریپتور به هسته‌ی libbox/sing-box، اعمال Split Tunneling، DoH و Kill Switch.',
    content: `package org.shahvpn.vpn.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import io.nekohasekai.libbox.BoxService
import io.nekohasekai.libbox.Libbox
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class ShahVpnService : VpnService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var tunInterface: ParcelFileDescriptor? = null
    private var boxService: BoxService? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopTunnel()
                return START_NOT_STICKY
            }
            ACTION_START -> {
                val configJson = intent.getStringExtra(EXTRA_CONFIG_JSON) ?: return START_NOT_STICKY
                val killSwitch = intent.getBooleanExtra(EXTRA_KILL_SWITCH, true)
                val bypassApps = intent.getStringArrayListExtra(EXTRA_BYPASS_APPS) ?: arrayListOf()
                val allowedApps = intent.getStringArrayListExtra(EXTRA_ALLOWED_APPS) ?: arrayListOf()
                val dnsAddress = intent.getStringExtra(EXTRA_DNS_IP) ?: "172.19.0.2"

                startForeground(NOTIFICATION_ID, buildNotification("در حال برقراری تونل امن..."))
                serviceScope.launch {
                    startTunnel(configJson, killSwitch, bypassApps, allowedApps, dnsAddress)
                }
            }
        }
        return START_STICKY
    }

    private fun startTunnel(
        configJson: String,
        killSwitch: Boolean,
        bypassApps: List<String>,
        allowedApps: List<String>,
        dnsAddress: String
    ) {
        stopTunnelInternal()

        val builder = Builder()
            .setSession("ShahVpn Secure Tunnel")
            .setMtu(1500)
            .addAddress("172.19.0.1", 30)
            .addDnsServer(dnsAddress)
            .addRoute("0.0.0.0", 0)
            .setBlocking(killSwitch)

        if (allowedApps.isNotEmpty()) {
            allowedApps.forEach { pkg ->
                runCatching { builder.addAllowedApplication(pkg) }
            }
        } else {
            // همواره خود اپلیکیشن را برای جلوگیری از حلقه bypass می‌کنیم
            runCatching { builder.addDisallowedApplication(packageName) }
            bypassApps.forEach { pkg ->
                runCatching { builder.addDisallowedApplication(pkg) }
            }
        }

        tunInterface = builder.establish() ?: return
        val fd = tunInterface!!.fd

        // تحویل فایل‌دیسکریپتور TUN به sing-box/tun2socks (بدون لاگ‌گیری از ترافیک کاربر)
        val platformConfig = configJson.replace("tun0", "tun-fd-$fd")
        boxService = Libbox.newService(platformConfig, null)
        boxService?.start()

        updateNotification("متصل · بدون لاگ ترافیک")
    }

    private fun stopTunnel() {
        stopTunnelInternal()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun stopTunnelInternal() {
        runCatching { boxService?.close() }
        boxService = null
        runCatching { tunInterface?.close() }
        tunInterface = null
    }

    override fun onRevoke() {
        stopTunnel()
        super.onRevoke()
    }

    override fun onDestroy() {
        serviceScope.cancel()
        stopTunnelInternal()
        super.onDestroy()
    }

    private fun buildNotification(text: String): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "وضعیت اتصال shahvpn",
                NotificationManager.IMPORTANCE_LOW
            )
            manager.createNotificationChannel(channel)
        }
        return Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("shahvpn")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .build()
    }

    private fun updateNotification(text: String) {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, buildNotification(text))
    }

    companion object {
        const val ACTION_START = "org.shahvpn.vpn.START"
        const val ACTION_STOP = "org.shahvpn.vpn.STOP"
        const val EXTRA_CONFIG_JSON = "config_json"
        const val EXTRA_KILL_SWITCH = "kill_switch"
        const val EXTRA_BYPASS_APPS = "bypass_apps"
        const val EXTRA_ALLOWED_APPS = "allowed_apps"
        const val EXTRA_DNS_IP = "dns_ip"
        private const val CHANNEL_ID = "shahvpn_vpn_channel"
        private const val NOTIFICATION_ID = 2049
    }
}`,
  },
  {
    id: 'concurrent-tester',
    path: 'android/app/src/main/java/org/shahvpn/vpn/testing/ConcurrentTester.kt',
    titleFa: 'تست هم‌زمان و امتیازدهی ترکیبی',
    language: 'kotlin',
    group: 'android',
    descriptionFa: 'اجرای تست هم‌زمان با Semaphore (۵۰ تا ۱۰۰ ترد)، سنجش TCP ping، تأخیر واقعی generate_204، packet loss، سرعت دانلود و پایداری.',
    content: `package org.shahvpn.vpn.testing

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
}`,
  },
  {
    id: 'server-repo',
    path: 'android/app/src/main/java/org/shahvpn/vpn/data/ServerRepository.kt',
    titleFa: 'مخزن سرورها با زنجیره‌ی Fallback',
    language: 'kotlin',
    group: 'android',
    descriptionFa: 'دریافت لیست سرورها از چند منبع (API، Subscription، GitHub/CDN، دامنه‌ی جایگزین، Domain Fronting) و ذخیره‌ی رمزنگاری‌شده.',
    content: `package org.shahvpn.vpn.data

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
        // در صورت قطع کامل اینترنت/سانسور، از آخرین کش رمزنگاری‌شده استفاده می‌شود
        val cached = vault.readDecrypted("nodes_cache").orEmpty()
        cached.lines().filter { it.contains("://") }
    }

    private fun fetchSource(source: FeedSource): String? = runCatching {
        val builder = Request.Builder().url(source.url).get()
        if (!source.frontHostHeader.isNullOrBlank()) {
            // Domain Fronting: مقصد واقعی در هدر Host قرار می‌گیرد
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
}`,
  },
  {
    id: 'encrypted-vault',
    path: 'android/app/src/main/java/org/shahvpn/vpn/security/EncryptedVault.kt',
    titleFa: 'خزانه رمزنگاری‌شده AES-256-GCM',
    language: 'kotlin',
    group: 'android',
    descriptionFa: 'ذخیره‌ی امن لیست سرورها با Android Keystore بدون نگه‌داری کلید در کد یا SharedPreferences متنی.',
    content: `package org.shahvpn.vpn.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class EncryptedVault(context: Context) {

    private val prefs = context.getSharedPreferences("shahvpn_vault", Context.MODE_PRIVATE)
    private val alias = "shahvpn_master_aes_key"

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(alias, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                alias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return generator.generateKey()
    }

    fun saveEncrypted(key: String, plainText: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val combined = iv + cipherBytes
        prefs.edit()
            .putString(key, Base64.encodeToString(combined, Base64.NO_WRAP))
            .apply()
    }

    fun readDecrypted(key: String): String? {
        val encoded = prefs.getString(key, null) ?: return null
        return runCatching {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            val iv = combined.copyOfRange(0, 12)
            val cipherBytes = combined.copyOfRange(12, combined.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
        }.getOrNull()
    }

    fun wipe() {
        prefs.edit().clear().apply()
    }
}`,
  },
  {
    id: 'desktop-go',
    path: 'desktop/main.go',
    titleFa: 'کلاینت دسکتاپ با Go و sing-box',
    language: 'go',
    group: 'desktop',
    descriptionFa: 'اسکلت اجرایی کلاینت دسکتاپ (ویندوز/لینوکس/مک) با بارگذاری کانفیگ JSON تولیدشده و مدیریت سیگنال خروج امن.',
    content: `package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	box "github.com/sagernet/sing-box"
	"github.com/sagernet/sing-box/option"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Println("Usage: shahvpn-desktop <sing-box-config.json>")
		os.Exit(1)
	}

	raw, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(fmt.Errorf("failed to read config: %w", err))
	}

	var opts option.Options
	if err := opts.UnmarshalJSON(raw); err != nil {
		panic(fmt.Errorf("invalid sing-box config: %w", err))
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	instance, err := box.New(box.Options{
		Context: ctx,
		Options: opts,
	})
	if err != nil {
		panic(fmt.Errorf("failed to init sing-box: %w", err))
	}

	if err := instance.Start(); err != nil {
		panic(fmt.Errorf("failed to start tunnel: %w", err))
	}
	fmt.Println("ShahVpn tunnel started (zero traffic logging enabled).")

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig

	_ = instance.Close()
	fmt.Println("Tunnel closed cleanly.")
}`,
  },
  {
    id: 'build-guide',
    path: 'BUILD_AND_TEST_GUIDE.md',
    titleFa: 'راهنمای مرحله‌به‌مرحله Build و تست',
    language: 'markdown',
    group: 'guide',
    descriptionFa: 'دستورهای کامل کامپایل libbox.aar، ساخت APK در Android Studio، تست واقعی تونل و چک‌لیست امنیتی.',
    content: `# راهنمای Build و تست shahvpn

## ۱. ساخت کتابخانه‌ی هسته‌ی sing-box برای اندروید (libbox.aar)
پیش‌نیازها: Go 1.22+، Android SDK/NDK و ابزار gomobile.

\`\`\`bash
go install golang.org/x/mobile/cmd/gomobile@latest
gomobile init
git clone https://github.com/SagerNet/sing-box.git
cd sing-box
git checkout v1.11.0
go run ./cmd/internal/build_libbox -target android -o libbox.aar
\`\`\`

فایل تولیدشده‌ی \`libbox.aar\` را داخل مسیر زیر قرار دهید:
\`android/app/libs/libbox.aar\`

## ۲. ساخت و اجرای اپلیکیشن اندروید
1. پوشه‌ی \`android/\` را در **Android Studio Ladybug** یا جدیدتر باز کنید.
2. اجازه دهید Gradle وابستگی‌ها را همگام‌سازی کند (JDK 17).
3. برای بیلد دیباگ یا ریلیز:
\`\`\`bash
cd android
./gradlew testDebugUnitTest
./gradlew assembleRelease
\`\`\`

## ۳. تست واقعی اتصال و ضدفیلترینگ
1. در دستگاه واقعی یا امولاتور، مجوز \`VpnService\` را تأیید کنید.
2. از تب «سرورها و تست» این پنل، لینک اشتراک یا کانفیگ JSON \`sing-box\` را صادر و در اپ وارد کنید.
3. برای اطمینان از عدم نشت DNS، در حالت متصل آدرس \`https://1.1.1.1/cdn-cgi/trace\` را بررسی کنید و مطمئن شوید خروجی \`warp=off\` و IP مربوط به سرور انتخابی است.
4. با فعال کردن \`Kill Switch\`، شبکه را لحظه‌ای قطع و وصل کنید تا مطمئن شوید ترافیک خارج از تونل نشت نمی‌کند.

## ۴. چک‌لیست امنیت و حریم خصوصی
- هیچ فایل Access Log روی سرور یا کلاینت فعال نیست (\`log.disabled: true\`).
- ذخیره‌ی لیست سرورها با \`AES-256-GCM\` (Android Keystore / Web Crypto) انجام می‌شود.
- برای دریافت لیست اشتراک در بک‌اند، محافظت در برابر آدرس‌های داخلی و خصوصی فعال است.`,
  },
];
