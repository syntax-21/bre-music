package com.bremusic.app

import android.annotation.SuppressLint
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.provider.Settings
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import kotlin.concurrent.thread

object DeviceRegistrar {

    @Volatile private var busy = false

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) sb.append(String.format(Locale.US, "%02x", b))
        return sb.toString()
    }

    /**
     * Deterministic per-device ID derived from Settings.Secure.ANDROID_ID (SHA-256 hashed).
     * Survives Clear Cache, Clear Storage/Data, and Reinstall (with the same signing key)
     * without requiring any sensitive runtime permissions.
     */
    @SuppressLint("HardwareIds")
    private fun resolveDeviceIds(context: Context, prefs: SharedPreferences): Pair<String, String> {
        val savedId = prefs.getString("install_id", null).orEmpty()
        var legacyId = prefs.getString("legacy_install_id", null).orEmpty()

        val rawAndroidId = try {
            Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID).orEmpty().trim()
        } catch (_: Exception) {
            ""
        }
        val validAndroidId = rawAndroidId.length >= 8 && !rawAndroidId.equals("9774d56d682e549c", ignoreCase = true)

        if (validAndroidId) {
            val persistentId = "aid_" + sha256Hex("bre-music-v1:$rawAndroidId".toByteArray(Charsets.UTF_8)).take(32)
            if (savedId.isNotBlank() && savedId != persistentId && legacyId.isBlank()) {
                legacyId = savedId
                prefs.edit()
                    .putString("install_id", persistentId)
                    .putString("legacy_install_id", legacyId)
                    .apply()
            } else if (savedId != persistentId) {
                prefs.edit().putString("install_id", persistentId).apply()
            }
            return Pair(persistentId, legacyId)
        }

        if (savedId.isNotBlank()) return Pair(savedId, legacyId)
        val fallbackUuid = UUID.randomUUID().toString()
        prefs.edit().putString("install_id", fallbackUuid).apply()
        return Pair(fallbackUuid, "")
    }

    fun registerAsync(context: Context) {
        if (busy) return
        val base = BuildConfig.BASE_URL.trim().trimEnd('/')
        if (base.isBlank()) return

        val app = context.applicationContext
        val prefs = app.getSharedPreferences("bre_device_prefs", Context.MODE_PRIVATE)
        val (installId, legacyInstallId) = resolveDeviceIds(app, prefs)

        val currentVer = "${BuildConfig.VERSION_NAME}#${BuildConfig.VERSION_CODE}"
        val registeredVer = prefs.getString("registered_version", "").orEmpty()
        val lastHeartbeat = prefs.getLong("last_heartbeat_ms", 0L)
        val now = System.currentTimeMillis()
        val dayMs = 24L * 60L * 60L * 1000L

        val event = when {
            registeredVer.isBlank() -> "install"
            registeredVer != currentVer -> "update"
            legacyInstallId.isNotBlank() -> "update"
            now - lastHeartbeat >= dayMs -> "heartbeat"
            else -> return
        }

        val dm = app.resources.displayMetrics
        val payload = JSONObject().apply {
            put("installId", installId)
            if (legacyInstallId.isNotBlank()) put("legacyInstallId", legacyInstallId)
            put("event", event)
            put("manufacturer", Build.MANUFACTURER.orEmpty())
            put("brand", Build.BRAND.orEmpty())
            put("model", Build.MODEL.orEmpty())
            put("device", Build.DEVICE.orEmpty())
            put("androidVersion", Build.VERSION.RELEASE.orEmpty())
            put("sdkInt", Build.VERSION.SDK_INT)
            put("appVersion", BuildConfig.VERSION_NAME)
            put("versionCode", BuildConfig.VERSION_CODE)
            put("locale", Locale.getDefault().toLanguageTag())
            put("screen", "${dm.widthPixels}x${dm.heightPixels}")
        }.toString()

        busy = true
        thread {
            var conn: HttpURLConnection? = null
            try {
                conn = (URL("$base/api/device-register").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 7000
                    readTimeout = 7000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                    setRequestProperty("User-Agent", "BreMusic/${BuildConfig.VERSION_NAME}")
                }
                conn.outputStream.use { os ->
                    os.write(payload.toByteArray(Charsets.UTF_8))
                }
                val code = conn.responseCode
                if (code in 200..299) {
                    prefs.edit()
                        .putString("registered_version", currentVer)
                        .putLong("last_heartbeat_ms", System.currentTimeMillis())
                        .remove("legacy_install_id")
                        .apply()
                }
            } catch (_: Exception) {
                // Offline or transient error: keep flags untouched so it retries next launch
            } finally {
                try { conn?.disconnect() } catch (_: Exception) {}
                busy = false
            }
        }
    }
}
