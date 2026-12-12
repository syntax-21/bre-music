package com.bremusic.app

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class AppUpdater(
    private val activity: Activity,
    private val requestInstallPermission: (Intent) -> Unit,
    private val openExternal: (Uri) -> Unit
) {

    private var pendingInstallApk: File? = null
    @Volatile private var updateBusy = false
    @Volatile private var updateCancelled = false

    fun onInstallPermissionResult() {
        val apk = pendingInstallApk
        pendingInstallApk = null
        if (apk != null && apk.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.packageManager.canRequestPackageInstalls()) {
                installApkFile(apk)
            } else {
                Toast.makeText(activity, "Izin pemasangan aplikasi belum diaktifkan", Toast.LENGTH_LONG).show()
            }
        }
    }

    fun checkForUpdates(manual: Boolean) {
        val url = BuildConfig.UPDATE_CHECK_URL
        if (url.isBlank()) {
            if (manual) {
                activity.runOnUiThread {
                    Toast.makeText(activity, "Build APK via GitHub Actions untuk mengaktifkan Update otomatis", Toast.LENGTH_LONG).show()
                }
            }
            return
        }
        if (updateBusy) {
            if (manual) activity.runOnUiThread { Toast.makeText(activity, "Sedang mengecek pembaruan…", Toast.LENGTH_SHORT).show() }
            return
        }
        updateBusy = true
        if (manual) activity.runOnUiThread { Toast.makeText(activity, "Mengecek pembaruan…", Toast.LENGTH_SHORT).show() }

        thread {
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 7000
                    readTimeout = 7000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "BreMusic/${BuildConfig.VERSION_NAME}")
                }
                val code = conn.responseCode
                if (code != 200) {
                    if (manual) {
                        activity.runOnUiThread {
                            val msg = if (code == 404) "Belum ada rilis di GitHub Releases (v${BuildConfig.VERSION_NAME})" else "Gagal mengecek pembaruan (HTTP $code)"
                            Toast.makeText(activity, msg, Toast.LENGTH_LONG).show()
                        }
                    }
                    return@thread
                }

                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val latestTag = json.optString("tag_name", "").removePrefix("v").removePrefix("V").trim()
                val htmlUrl = json.optString("html_url", "")
                val releaseNotes = json.optString("body", "").trim().take(420)

                var apkUrl = ""
                var apkName = "BreMusic-v$latestTag.apk"
                val assets = json.optJSONArray("assets")
                if (assets != null) {
                    var fallbackUrl = ""
                    var fallbackName = apkName
                    for (i in 0 until assets.length()) {
                        val a = assets.optJSONObject(i) ?: continue
                        val name = a.optString("name", "")
                        val dl = a.optString("browser_download_url", "")
                        if (!name.endsWith(".apk", ignoreCase = true) || !dl.startsWith("https://")) continue
                        if (name.contains("release", ignoreCase = true)) {
                            apkUrl = dl
                            apkName = name
                            break
                        } else if (fallbackUrl.isEmpty()) {
                            fallbackUrl = dl
                            fallbackName = name
                        }
                    }
                    if (apkUrl.isEmpty() && fallbackUrl.isNotEmpty()) {
                        apkUrl = fallbackUrl
                        apkName = fallbackName
                    }
                }

                if (latestTag.isNotEmpty() && UpdateNotifier.isNewerVersion(latestTag, BuildConfig.VERSION_NAME)) {
                    UpdateNotifier.notifyUpdate(activity, latestTag, releaseNotes)
                    activity.runOnUiThread {
                        if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                        val msg = buildString {
                            append("Versi terbaru v$latestTag tersedia (versi saat ini: v${BuildConfig.VERSION_NAME}).")
                            if (releaseNotes.isNotEmpty()) {
                                append("\n\nCatatan rilis:\n")
                                append(releaseNotes)
                            }
                        }
                        AlertDialog.Builder(activity)
                            .setTitle("Pembaruan Bre Music v$latestTag")
                            .setMessage(msg)
                            .setPositiveButton(if (apkUrl.isNotEmpty()) "Unduh & Pasang" else "Buka GitHub") { _, _ ->
                                if (apkUrl.isNotEmpty()) {
                                    downloadAndInstallApk(apkUrl, apkName)
                                } else if (htmlUrl.startsWith("https://")) {
                                    openExternal(Uri.parse(htmlUrl))
                                }
                            }
                            .setNegativeButton("Nanti", null)
                            .show()
                    }
                } else if (manual) {
                    UpdateNotifier.clearIfCurrent(activity, latestTag)
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Bre Music sudah versi terbaru (v${BuildConfig.VERSION_NAME})", Toast.LENGTH_SHORT).show()
                    }
                }
            } catch (_: Exception) {
                if (manual) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Gagal mengecek pembaruan. Cek koneksi internet.", Toast.LENGTH_SHORT).show()
                    }
                }
            } finally {
                updateBusy = false
            }
        }
    }

    private fun openWithRedirects(startUrl: String): HttpURLConnection {
        var current = startUrl
        for (hop in 0 until 6) {
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10000
                readTimeout = 20000
                instanceFollowRedirects = false
                setRequestProperty("User-Agent", "BreMusic/${BuildConfig.VERSION_NAME}")
            }
            val code = conn.responseCode
            if (code in 301..303 || code == 307 || code == 308) {
                val loc = conn.getHeaderField("Location").orEmpty()
                conn.disconnect()
                if (loc.isBlank()) throw IllegalStateException("Redirect kosong")
                current = URL(URL(current), loc).toString()
                continue
            }
            return conn
        }
        throw IllegalStateException("Terlalu banyak redirect")
    }

    private fun downloadAndInstallApk(apkUrl: String, fileName: String) {
        updateCancelled = false
        val pad = (20 * activity.resources.displayMetrics.density).toInt()
        val container = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, pad / 2)
        }
        val statusText = TextView(activity).apply {
            text = "Menghubungkan ke GitHub…"
            textSize = 14f
        }
        val progressBar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            max = 100
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = pad / 2 }
        }
        container.addView(statusText)
        container.addView(progressBar)

        val dlg = AlertDialog.Builder(activity)
            .setTitle("Mengunduh Pembaruan")
            .setView(container)
            .setCancelable(false)
            .setNegativeButton("Batal") { d, _ ->
                updateCancelled = true
                d.dismiss()
            }
            .show()

        thread {
            var targetFile: File? = null
            try {
                val dir = File(activity.cacheDir, "updates").apply { if (!exists()) mkdirs() }
                dir.listFiles()?.forEach { old -> if (old.name.endsWith(".apk")) old.delete() }
                val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_")
                val outFile = File(dir, safeName)
                targetFile = outFile

                val conn = openWithRedirects(apkUrl)
                if (conn.responseCode != 200) throw IllegalStateException("HTTP ${conn.responseCode}")
                val total = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    conn.contentLengthLong
                } else {
                    conn.getHeaderField("Content-Length")?.toLongOrNull() ?: conn.contentLength.toLong()
                }
                var downloaded = 0L
                val buf = ByteArray(16 * 1024)
                var lastUi = 0L

                conn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        while (true) {
                            if (updateCancelled) {
                                outFile.delete()
                                return@thread
                            }
                            val n = input.read(buf)
                            if (n <= 0) break
                            output.write(buf, 0, n)
                            downloaded += n
                            val now = System.currentTimeMillis()
                            if (now - lastUi >= 150) {
                                lastUi = now
                                val dlMb = downloaded / (1024.0 * 1024.0)
                                activity.runOnUiThread {
                                    if (total > 0) {
                                        val pct = ((downloaded * 100) / total).toInt().coerceIn(0, 100)
                                        val totMb = total / (1024.0 * 1024.0)
                                        progressBar.isIndeterminate = false
                                        progressBar.progress = pct
                                        statusText.text = String.format("Mengunduh… %d%% (%.1f / %.1f MB)", pct, dlMb, totMb)
                                    } else {
                                        statusText.text = String.format("Mengunduh… %.1f MB", dlMb)
                                    }
                                }
                            }
                        }
                    }
                }
                conn.disconnect()

                activity.runOnUiThread {
                    if (dlg.isShowing) dlg.dismiss()
                    if (!updateCancelled && outFile.exists() && outFile.length() > 0) {
                        installApkFile(outFile)
                    }
                }
            } catch (_: Exception) {
                targetFile?.delete()
                activity.runOnUiThread {
                    if (dlg.isShowing) dlg.dismiss()
                    if (!updateCancelled) {
                        Toast.makeText(activity, "Gagal mengunduh APK pembaruan", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    private fun extractSignatureDigests(pkgInfo: PackageInfo?): Set<String> {
        if (pkgInfo == null) return emptySet()
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val si = pkgInfo.signingInfo ?: return emptySet()
            val arr = if (si.hasMultipleSigners()) si.apkContentsSigners else si.signingCertificateHistory
            arr?.map { DeviceRegistrar.sha256Hex(it.toByteArray()) }?.toSet().orEmpty()
        } else {
            @Suppress("DEPRECATION")
            pkgInfo.signatures?.map { DeviceRegistrar.sha256Hex(it.toByteArray()) }?.toSet().orEmpty()
        }
    }

    private fun hasMatchingApkSignature(apkFile: File): Boolean? {
        return try {
            val pm = activity.packageManager
            val installedInfo: PackageInfo?
            val archiveInfo: PackageInfo?
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val flags = PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
                installedInfo = pm.getPackageInfo(activity.packageName, flags)
                archiveInfo = pm.getPackageArchiveInfo(apkFile.absolutePath, flags)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                @Suppress("DEPRECATION")
                installedInfo = pm.getPackageInfo(activity.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
                @Suppress("DEPRECATION")
                archiveInfo = pm.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES)
            } else {
                @Suppress("DEPRECATION")
                installedInfo = pm.getPackageInfo(activity.packageName, PackageManager.GET_SIGNATURES)
                @Suppress("DEPRECATION")
                archiveInfo = pm.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNATURES)
            }
            val curSigs = extractSignatureDigests(installedInfo)
            val newSigs = extractSignatureDigests(archiveInfo)
            if (curSigs.isEmpty() || newSigs.isEmpty()) null
            else curSigs.intersect(newSigs).isNotEmpty()
        } catch (_: Exception) {
            null
        }
    }

    private fun installApkFile(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = apkFile
            AlertDialog.Builder(activity)
                .setTitle("Izinkan Pemasangan")
                .setMessage("Aktifkan izin \"Izinkan dari sumber ini\" untuk Bre Music agar pembaruan APK dapat langsung dipasang.")
                .setPositiveButton("Buka Pengaturan") { _, _ ->
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}")
                    )
                    requestInstallPermission(intent)
                }
                .setNegativeButton("Batal") { _, _ -> pendingInstallApk = null }
                .show()
            return
        }
        if (hasMatchingApkSignature(apkFile) == false) {
            AlertDialog.Builder(activity)
                .setTitle("Tanda Tangan APK Berbeda")
                .setMessage(
                    "Versi lama yang terpasang memiliki sertifikat tanda tangan berbeda (misalnya dari build Debug lama), sehingga Android tidak dapat menimpanya langsung.\n\n" +
                    "Silakan hapus versi lama 1 kali ini saja, lalu pasang APK baru dari GitHub Releases. Update berikutnya dengan sertifikat yang sama akan langsung menimpa otomatis tanpa perlu hapus aplikasi."
                )
                .setPositiveButton("Buka Info Aplikasi") { _, _ ->
                    try {
                        val intent = Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:${activity.packageName}")
                        )
                        activity.startActivity(intent)
                    } catch (_: Exception) {}
                }
                .setNeutralButton("Tetap Coba Pasang") { _, _ ->
                    launchApkInstaller(apkFile)
                }
                .setNegativeButton("Tutup", null)
                .show()
            return
        }
        launchApkInstaller(apkFile)
    }

    private fun launchApkInstaller(apkFile: File) {
        try {
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(activity, "Tidak bisa membuka installer APK", Toast.LENGTH_LONG).show()
        }
    }
}
