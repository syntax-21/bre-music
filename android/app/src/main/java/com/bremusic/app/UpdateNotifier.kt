package com.bremusic.app

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Shows a regular Android notification when a newer Bre Music release exists on GitHub,
 * both while the app is open and in the background (periodic inexact alarm, no extra libraries).
 */
object UpdateNotifier {
    const val CHANNEL_ID = "bre_music_update"
    const val NOTIFICATION_ID = 2001
    const val EXTRA_OPEN_UPDATE = "extra_open_update"
    const val ACTION_CHECK = "com.bremusic.app.ACTION_CHECK_UPDATE"

    private const val PREFS = "bre_update_prefs"
    private const val KEY_NOTIFIED = "notified_version"
    private const val CHECK_INTERVAL_MS = AlarmManager.INTERVAL_HALF_DAY

    fun isNewerVersion(latestRaw: String, currentRaw: String): Boolean {
        val a = latestRaw.removePrefix("v").removePrefix("V").split(".").map { it.takeWhile(Char::isDigit).toIntOrNull() ?: 0 }
        val b = currentRaw.removePrefix("v").removePrefix("V").split(".").map { it.takeWhile(Char::isDigit).toIntOrNull() ?: 0 }
        val len = maxOf(a.size, b.size)
        for (i in 0 until len) {
            val av = a.getOrElse(i) { 0 }
            val bv = b.getOrElse(i) { 0 }
            if (av > bv) return true
            if (av < bv) return false
        }
        return false
    }

    private fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.update_channel_name),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply { description = context.getString(R.string.update_channel_desc) }
        nm.createNotificationChannel(channel)
    }

    private fun canNotify(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return false
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    /** Posts the "update available" notification once per version. */
    fun notifyUpdate(context: Context, latestVersion: String, releaseNotes: String) {
        val app = context.applicationContext
        val prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getString(KEY_NOTIFIED, "") == latestVersion) return
        if (!canNotify(app)) return
        ensureChannel(app)

        val open = Intent(app, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_OPEN_UPDATE, true)
        }
        val pending = PendingIntent.getActivity(
            app, 20, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val text = app.getString(R.string.update_notif_text, latestVersion, BuildConfig.VERSION_NAME)
        val builder = NotificationCompat.Builder(app, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_music)
            .setContentTitle(app.getString(R.string.update_notif_title))
            .setContentText(text)
            .setStyle(
                NotificationCompat.BigTextStyle().bigText(
                    if (releaseNotes.isBlank()) text else "$text\n\n${releaseNotes.take(300)}"
                )
            )
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
        try {
            NotificationManagerCompat.from(app).notify(NOTIFICATION_ID, builder.build())
            prefs.edit().putString(KEY_NOTIFIED, latestVersion).apply()
        } catch (_: SecurityException) {
        }
    }

    /** Removes the notification once the installed version is up to date. */
    fun clearIfCurrent(context: Context, latestVersion: String) {
        if (!isNewerVersion(latestVersion, BuildConfig.VERSION_NAME)) {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
        }
    }

    /** Background check used by the periodic alarm. Must run off the main thread. */
    fun checkAndNotify(context: Context) {
        val url = BuildConfig.UPDATE_CHECK_URL
        if (url.isBlank()) return
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "BreMusic/${BuildConfig.VERSION_NAME}")
            }
            if (conn.responseCode != 200) return
            val json = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val tag = json.optString("tag_name", "").removePrefix("v").removePrefix("V").trim()
            if (tag.isEmpty()) return
            if (isNewerVersion(tag, BuildConfig.VERSION_NAME)) {
                notifyUpdate(context, tag, json.optString("body", "").trim())
            } else {
                clearIfCurrent(context, tag)
            }
        } catch (_: Exception) {
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    /** Schedules an inexact repeating check (battery friendly, survives app being closed). */
    fun schedule(context: Context) {
        if (BuildConfig.UPDATE_CHECK_URL.isBlank()) return
        val app = context.applicationContext
        val am = app.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pending = PendingIntent.getBroadcast(
            app, 21,
            Intent(app, UpdateCheckReceiver::class.java).setAction(ACTION_CHECK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        try {
            am.setInexactRepeating(
                AlarmManager.ELAPSED_REALTIME,
                SystemClock.elapsedRealtime() + CHECK_INTERVAL_MS,
                CHECK_INTERVAL_MS,
                pending
            )
        } catch (_: Exception) {
        }
    }
}

class UpdateCheckReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val app = context.applicationContext
        when (intent?.action) {
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
                UpdateNotifier.schedule(app)
                runCheck(app)
            }
            UpdateNotifier.ACTION_CHECK -> runCheck(app)
        }
    }

    private fun runCheck(app: Context) {
        val pending = goAsync()
        thread {
            try {
                UpdateNotifier.checkAndNotify(app)
            } finally {
                pending.finish()
            }
        }
    }
}
