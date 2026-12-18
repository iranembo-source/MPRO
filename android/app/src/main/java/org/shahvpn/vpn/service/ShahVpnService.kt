package org.shahvpn.vpn.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Android VpnService scaffold for shahvpn.
 * Drop a compiled sing-box libbox.aar into android/app/libs/ and bind the TUN file descriptor
 * inside startTunnel() to route full device traffic through the encrypted tunnel.
 */
class ShahVpnService : VpnService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var tunInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopTunnel()
                return START_NOT_STICKY
            }
            ACTION_START -> {
                val killSwitch = intent.getBooleanExtra(EXTRA_KILL_SWITCH, true)
                val bypassApps = intent.getStringArrayListExtra(EXTRA_BYPASS_APPS) ?: arrayListOf()
                val allowedApps = intent.getStringArrayListExtra(EXTRA_ALLOWED_APPS) ?: arrayListOf()
                val dnsAddress = intent.getStringExtra(EXTRA_DNS_IP) ?: "172.19.0.2"

                startForeground(NOTIFICATION_ID, buildNotification("در حال برقراری تونل امن..."))
                serviceScope.launch {
                    startTunnel(killSwitch, bypassApps, allowedApps, dnsAddress)
                }
            }
        }
        return START_STICKY
    }

    private fun startTunnel(
        killSwitch: Boolean,
        bypassApps: List<String>,
        allowedApps: List<String>,
        dnsAddress: String
    ) {
        stopTunnelInternal()

        val builder = Builder()
            .setSession("shahvpn Secure Tunnel")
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
            runCatching { builder.addDisallowedApplication(packageName) }
            bypassApps.forEach { pkg ->
                runCatching { builder.addDisallowedApplication(pkg) }
            }
        }

        tunInterface = builder.establish() ?: return
        updateNotification("متصل · بدون لاگ ترافیک")
    }

    private fun stopTunnel() {
        stopTunnelInternal()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun stopTunnelInternal() {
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
        const val EXTRA_KILL_SWITCH = "kill_switch"
        const val EXTRA_BYPASS_APPS = "bypass_apps"
        const val EXTRA_ALLOWED_APPS = "allowed_apps"
        const val EXTRA_DNS_IP = "dns_ip"
        private const val CHANNEL_ID = "shahvpn_vpn_channel"
        private const val NOTIFICATION_ID = 2049
    }
}
