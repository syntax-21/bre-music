package com.bremusic.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import kotlin.concurrent.thread

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: BackgroundWebView
    private lateinit var fullscreenContainer: FrameLayout
    private lateinit var loadingBar: ProgressBar
    private lateinit var offlineView: LinearLayout
    private lateinit var retryButton: Button

    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var playbackServiceStarted = false

    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var pendingInstallApk: File? = null
    @Volatile private var updateBusy = false
    @Volatile private var updateCancelled = false
    @Volatile private var deviceRegBusy = false

    private val allowedHost: String by lazy {
        Uri.parse(BuildConfig.BASE_URL).host.orEmpty().lowercase()
    }

    private val installPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        val apk = pendingInstallApk
        pendingInstallApk = null
        if (apk != null && apk.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
                installApkFile(apk)
            } else {
                Toast.makeText(this, "Izin pemasangan aplikasi belum diaktifkan", Toast.LENGTH_LONG).show()
            }
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ ->
        startPlaybackServiceIfAllowed()
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback == null) return@registerForActivityResult

        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }

        val data = result.data!!
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            val uris = Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
            callback.onReceiveValue(uris)
        } else {
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
            callback.onReceiveValue(uris)
        }
    }

    private val serviceReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                MusicPlaybackService.ACTION_APP_EXIT -> finishAndRemoveTask()
                MusicPlaybackService.ACTION_MEDIA_CMD -> {
                    val cmd = intent.getStringExtra(MusicPlaybackService.EXTRA_CMD).orEmpty()
                    if (cmd.isNotEmpty()) {
                        val js = "window.__breMediaCmd && window.__breMediaCmd(${JSONObject.quote(cmd)});"
                        webView.evaluateJavascript(js, null)
                    }
                }
            }
        }
    }

    /** Tells the web player the screen toggled so it can resume instantly if the stream hiccuped. */
    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val state = when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> "off"
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> "on"
                else -> return
            }
            if (!::webView.isInitialized) return
            webView.evaluateJavascript(
                "window.__breScreenChange && window.__breScreenChange(${JSONObject.quote(state)});",
                null
            )
        }
    }

    private fun registerScreenReceiver() {
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(screenReceiver, filter)
        }
    }

    private fun handleUpdateIntent(intent: Intent?) {
        if (intent?.getBooleanExtra(UpdateNotifier.EXTRA_OPEN_UPDATE, false) == true) {
            intent.removeExtra(UpdateNotifier.EXTRA_OPEN_UPDATE)
            checkForUpdates(manual = true)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleUpdateIntent(intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        rootContainer = findViewById(R.id.rootContainer)
        webView = findViewById(R.id.webView)
        fullscreenContainer = findViewById(R.id.fullscreenContainer)
        loadingBar = findViewById(R.id.loadingBar)
        offlineView = findViewById(R.id.offlineView)
        retryButton = findViewById(R.id.retryButton)

        setupEdgeToEdge()
        registerServiceReceiver()
        registerScreenReceiver()
        initAudioEffects()
        setupWebView()
        setupBackNavigation()
        requestNotificationPermissionIfNeeded()
        UpdateNotifier.schedule(this)
        if (intent?.getBooleanExtra(UpdateNotifier.EXTRA_OPEN_UPDATE, false) == true) {
            handleUpdateIntent(intent)
        } else {
            checkForUpdates(manual = false)
        }
        registerAndroidDevice()

        retryButton.setOnClickListener {
            offlineView.visibility = View.GONE
            registerAndroidDevice()
            if (webView.url.isNullOrBlank() || webView.url == "about:blank") {
                webView.loadUrl(BuildConfig.BASE_URL)
            } else {
                webView.reload()
            }
        }

        if (savedInstanceState == null) {
            webView.loadUrl(BuildConfig.BASE_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    private fun initAudioEffects() {
        try {
            equalizer = Equalizer(0, 0).apply { enabled = false }
        } catch (_: Exception) {
            equalizer = null
        }
        try {
            bassBoost = BassBoost(0, 0).apply { enabled = false }
        } catch (_: Exception) {
            bassBoost = null
        }
    }

    private fun releaseAudioEffects() {
        try { equalizer?.release() } catch (_: Exception) {}
        try { bassBoost?.release() } catch (_: Exception) {}
        equalizer = null
        bassBoost = null
    }

    private fun setupEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.BLACK
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.BLACK

        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
    }

    private fun registerServiceReceiver() {
        val filter = IntentFilter().apply {
            addAction(MusicPlaybackService.ACTION_APP_EXIT)
            addAction(MusicPlaybackService.ACTION_MEDIA_CMD)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(serviceReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(serviceReceiver, filter)
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (granted) {
                startPlaybackServiceIfAllowed()
            } else {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        } else {
            startPlaybackServiceIfAllowed()
        }
    }

    private fun startPlaybackServiceIfAllowed() {
        if (playbackServiceStarted) return
        try {
            MusicPlaybackService.start(this)
            playbackServiceStarted = true
        } catch (_: Exception) {
        }
    }

    private fun sha256Hex(bytes: ByteArray): String {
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
    private fun resolveDeviceIds(prefs: SharedPreferences): Pair<String, String> {
        val savedId = prefs.getString("install_id", null).orEmpty()
        var legacyId = prefs.getString("legacy_install_id", null).orEmpty()

        val rawAndroidId = try {
            Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID).orEmpty().trim()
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

    private fun registerAndroidDevice() {
        if (deviceRegBusy) return
        val base = BuildConfig.BASE_URL.trim().trimEnd('/')
        if (base.isBlank()) return

        val prefs = getSharedPreferences("bre_device_prefs", Context.MODE_PRIVATE)
        val (installId, legacyInstallId) = resolveDeviceIds(prefs)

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

        val dm = resources.displayMetrics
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

        deviceRegBusy = true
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
                deviceRegBusy = false
            }
        }
    }

    private fun isNewerVersion(latestRaw: String, currentRaw: String): Boolean {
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

    private fun checkForUpdates(manual: Boolean) {
        val url = BuildConfig.UPDATE_CHECK_URL
        if (url.isBlank()) {
            if (manual) {
                runOnUiThread {
                    Toast.makeText(this, "Build APK via GitHub Actions untuk mengaktifkan Update otomatis", Toast.LENGTH_LONG).show()
                }
            }
            return
        }
        if (updateBusy) {
            if (manual) runOnUiThread { Toast.makeText(this, "Sedang mengecek pembaruan…", Toast.LENGTH_SHORT).show() }
            return
        }
        updateBusy = true
        if (manual) runOnUiThread { Toast.makeText(this, "Mengecek pembaruan…", Toast.LENGTH_SHORT).show() }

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
                        runOnUiThread {
                            val msg = if (code == 404) "Belum ada rilis di GitHub Releases (v${BuildConfig.VERSION_NAME})" else "Gagal mengecek pembaruan (HTTP $code)"
                            Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                        }
                    }
                    return@thread
                }

                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val latestTag = json.optString("tag_name", "").removePrefix("v").removePrefix("V").trim()
                val htmlUrl = json.optString("html_url", "")
                val releaseNotes = json.optString("body", "").trim().take(420)

                // Find best .apk asset (prefer release APK over debug APK)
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

                if (latestTag.isNotEmpty() && isNewerVersion(latestTag, BuildConfig.VERSION_NAME)) {
                    // Also leave a system notification so the update is not missed if the dialog is dismissed.
                    UpdateNotifier.notifyUpdate(this@MainActivity, latestTag, releaseNotes)
                    runOnUiThread {
                        if (isFinishing || isDestroyed) return@runOnUiThread
                        val msg = buildString {
                            append("Versi terbaru v$latestTag tersedia (versi saat ini: v${BuildConfig.VERSION_NAME}).")
                            if (releaseNotes.isNotEmpty()) {
                                append("\n\nCatatan rilis:\n")
                                append(releaseNotes)
                            }
                        }
                        AlertDialog.Builder(this)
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
                    UpdateNotifier.clearIfCurrent(this@MainActivity, latestTag)
                    runOnUiThread {
                        Toast.makeText(this, "Bre Music sudah versi terbaru (v${BuildConfig.VERSION_NAME})", Toast.LENGTH_SHORT).show()
                    }
                }
            } catch (_: Exception) {
                if (manual) {
                    runOnUiThread {
                        Toast.makeText(this, "Gagal mengecek pembaruan. Cek koneksi internet.", Toast.LENGTH_SHORT).show()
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
        val pad = (20 * resources.displayMetrics.density).toInt()
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, pad / 2)
        }
        val statusText = TextView(this).apply {
            text = "Menghubungkan ke GitHub…"
            textSize = 14f
        }
        val progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            max = 100
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = pad / 2 }
        }
        container.addView(statusText)
        container.addView(progressBar)

        val dlg = AlertDialog.Builder(this)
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
                val dir = File(cacheDir, "updates").apply { if (!exists()) mkdirs() }
                // Clean old cached APKs
                dir.listFiles()?.forEach { old -> if (old.name.endsWith(".apk")) old.delete() }
                val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_")
                val outFile = File(dir, safeName)
                targetFile = outFile

                val conn = openWithRedirects(apkUrl)
                if (conn.responseCode != 200) throw IllegalStateException("HTTP ${conn.responseCode}")
                val total = conn.contentLengthLong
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
                                runOnUiThread {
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

                runOnUiThread {
                    if (dlg.isShowing) dlg.dismiss()
                    if (!updateCancelled && outFile.exists() && outFile.length() > 0) {
                        installApkFile(outFile)
                    }
                }
            } catch (_: Exception) {
                targetFile?.delete()
                runOnUiThread {
                    if (dlg.isShowing) dlg.dismiss()
                    if (!updateCancelled) {
                        Toast.makeText(this, "Gagal mengunduh APK pembaruan", Toast.LENGTH_LONG).show()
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
            arr?.map { sha256Hex(it.toByteArray()) }?.toSet().orEmpty()
        } else {
            @Suppress("DEPRECATION")
            pkgInfo.signatures?.map { sha256Hex(it.toByteArray()) }?.toSet().orEmpty()
        }
    }

    private fun hasMatchingApkSignature(apkFile: File): Boolean? {
        return try {
            val installedInfo: PackageInfo?
            val archiveInfo: PackageInfo?
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val flags = PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
                installedInfo = packageManager.getPackageInfo(packageName, flags)
                archiveInfo = packageManager.getPackageArchiveInfo(apkFile.absolutePath, flags)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                @Suppress("DEPRECATION")
                installedInfo = packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES)
                @Suppress("DEPRECATION")
                archiveInfo = packageManager.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES)
            } else {
                @Suppress("DEPRECATION")
                installedInfo = packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNATURES)
                @Suppress("DEPRECATION")
                archiveInfo = packageManager.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNATURES)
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = apkFile
            AlertDialog.Builder(this)
                .setTitle("Izinkan Pemasangan")
                .setMessage("Aktifkan izin \"Izinkan dari sumber ini\" untuk Bre Music agar pembaruan APK dapat langsung dipasang.")
                .setPositiveButton("Buka Pengaturan") { _, _ ->
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:$packageName")
                    )
                    installPermissionLauncher.launch(intent)
                }
                .setNegativeButton("Batal") { _, _ -> pendingInstallApk = null }
                .show()
            return
        }
        if (hasMatchingApkSignature(apkFile) == false) {
            AlertDialog.Builder(this)
                .setTitle("Tanda Tangan APK Berbeda")
                .setMessage(
                    "Versi lama yang terpasang memiliki sertifikat tanda tangan berbeda (misalnya dari build Debug lama), sehingga Android tidak dapat menimpanya langsung.\n\n" +
                    "Silakan hapus versi lama 1 kali ini saja, lalu pasang APK baru dari GitHub Releases. Update berikutnya dengan sertifikat yang sama akan langsung menimpa otomatis tanpa perlu hapus aplikasi."
                )
                .setPositiveButton("Buka Info Aplikasi") { _, _ ->
                    try {
                        val intent = Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:$packageName")
                        )
                        startActivity(intent)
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
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (_: Exception) {
            Toast.makeText(this, "Tidak bisa membuka installer APK", Toast.LENGTH_LONG).show()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView.setBackgroundColor(Color.BLACK)
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.requestFocus(View.FOCUS_DOWN)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            allowContentAccess = true
            loadWithOverviewMode = true
            useWideViewPort = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = userAgentString.replace("; wv)", ")").replace("Version/4.0 ", "")
        }

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.addJavascriptInterface(BreAndroidBridge(), "BreAndroid")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                if (scheme != "http" && scheme != "https") {
                    openExternal(uri)
                    return true
                }
                val host = uri.host?.lowercase().orEmpty()
                val stayInApp = host == allowedHost ||
                    host.endsWith(".$allowedHost") ||
                    host.endsWith("youtube.com") ||
                    host.endsWith("youtube-nocookie.com") ||
                    host.endsWith("youtu.be") ||
                    host.endsWith("googlevideo.com") ||
                    host.endsWith("gstatic.com") ||
                    host.endsWith("google.com")

                return if (stayInApp) {
                    false
                } else {
                    openExternal(uri)
                    true
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                offlineView.visibility = View.GONE
                loadingBar.visibility = View.GONE
                injectBlobDownloadBridge(view)
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    offlineView.visibility = View.VISIBLE
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    loadingBar.visibility = View.VISIBLE
                    loadingBar.progress = newProgress
                } else {
                    loadingBar.visibility = View.GONE
                }
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                super.onReceivedTitle(view, title)
                val clean = title.orEmpty().replace(" • Bre Music", "").trim()
                if (clean.isNotEmpty() && !clean.equals("Bre Music", ignoreCase = true)) {
                    MusicPlaybackService.updateTitle(this@MainActivity, clean)
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                fullscreenContainer.addView(view)
                fullscreenContainer.visibility = View.VISIBLE
                webView.visibility = View.GONE
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }

            override fun onHideCustomView() {
                exitFullscreen()
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            val safeUrl = url.orEmpty()
            val safeUa = userAgent.orEmpty()
            val safeDisp = contentDisposition.orEmpty()
            val safeMime = mimeType.orEmpty().ifBlank { "application/octet-stream" }
            if (safeUrl.startsWith("blob:", ignoreCase = true)) {
                val safeName = URLUtil.guessFileName(safeUrl, safeDisp, safeMime)
                fetchBlobAndSave(safeUrl, safeName, safeMime)
            } else if (safeUrl.isNotBlank()) {
                enqueueHttpDownload(safeUrl, safeUa, safeDisp, safeMime)
            }
        }
    }

    private fun injectBlobDownloadBridge(view: WebView?) {
        val js = """
            (function() {
              if (window.__breAndroidBlobHooked) return;
              window.__breAndroidBlobHooked = true;
              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function() {
                try {
                  if (this.href && this.href.startsWith('blob:') && window.BreAndroid) {
                    const filename = this.download || ('bre-music-' + Date.now());
                    fetch(this.href)
                      .then(r => r.blob())
                      .then(blob => new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve({ data: reader.result, mime: blob.type || 'application/octet-stream' });
                        reader.onerror = reject;
                        reader.readAsDataURL(blob);
                      }))
                      .then(({ data, mime }) => {
                        const base64 = String(data || '').split(',')[1] || '';
                        if (base64) window.BreAndroid.saveBase64File(base64, filename, mime);
                      })
                      .catch(() => {});
                    return;
                  }
                } catch (e) {}
                return origClick.apply(this, arguments);
              };
            })();
        """.trimIndent()
        view?.evaluateJavascript(js, null)
    }

    private fun fetchBlobAndSave(blobUrl: String, fileName: String, mimeType: String) {
        val urlJson = JSONObject.quote(blobUrl)
        val nameJson = JSONObject.quote(fileName)
        val mimeJson = JSONObject.quote(mimeType)
        val js = """
            (function() {
              fetch($urlJson)
                .then(r => r.blob())
                .then(blob => new Promise((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onloadend = () => resolve(reader.result);
                  reader.onerror = reject;
                  reader.readAsDataURL(blob);
                }))
                .then(dataUrl => {
                  const base64 = String(dataUrl || '').split(',')[1] || '';
                  if (base64 && window.BreAndroid) {
                    window.BreAndroid.saveBase64File(base64, $nameJson, $mimeJson);
                  }
                })
                .catch(() => {});
            })();
        """.trimIndent()
        webView.evaluateJavascript(js, null)
    }

    private fun enqueueHttpDownload(
        url: String,
        userAgent: String,
        contentDisposition: String,
        mimeType: String
    ) {
        try {
            val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
            val request = DownloadManager.Request(Uri.parse(url)).apply {
                setMimeType(mimeType)
                addRequestHeader("User-Agent", userAgent)
                val cookies = CookieManager.getInstance().getCookie(url)
                if (!cookies.isNullOrEmpty()) {
                    addRequestHeader("Cookie", cookies)
                }
                setTitle(fileName)
                setDescription("Bre Music")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
            }
            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(request)
            Toast.makeText(this, "Mengunduh $fileName…", Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Gagal mengunduh file", Toast.LENGTH_SHORT).show()
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (customView != null) {
                    exitFullscreen()
                    return
                }
                val closeOverlayJs = """
                    (function() {
                      var dm = document.getElementById('driving-mode');
                      if (dm && !dm.classList.contains('hidden')) {
                        var dmc = document.getElementById('dm-close');
                        if (dmc) dmc.click();
                        return 'closed';
                      }
                      var m = document.getElementById('modal');
                      if (m && !m.classList.contains('hidden')) {
                        var mc = document.getElementById('modal-cancel');
                        if (mc) mc.click();
                        return 'closed';
                      }
                      var np = document.getElementById('nowplaying');
                      if (np && !np.classList.contains('hidden')) {
                        var npc = document.getElementById('np-close');
                        if (npc) npc.click();
                        return 'closed';
                      }
                      return 'none';
                    })();
                """.trimIndent()

                webView.evaluateJavascript(closeOverlayJs) { result ->
                    if (result != null && result.contains("closed")) {
                        return@evaluateJavascript
                    }
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        moveTaskToBack(true)
                    }
                }
            }
        })
    }

    private fun exitFullscreen() {
        customView?.let { fullscreenContainer.removeView(it) }
        customView = null
        fullscreenContainer.visibility = View.GONE
        webView.visibility = View.VISIBLE
        customViewCallback?.onCustomViewHidden()
        customViewCallback = null
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
        }
    }

    private fun applyNativeEqPreset(presetName: String) {
        val eq = equalizer ?: return
        try {
            val bands = eq.numberOfBands.toInt().coerceAtLeast(1)
            val range = eq.bandLevelRange
            val minLv = range[0].toInt()
            val maxLv = range[1].toInt()
            val span = (maxLv - minLv).coerceAtLeast(1)

            // Normalized band curves (-1.0..1.0) mapped across available device bands
            val curve: DoubleArray = when (presetName.lowercase()) {
                "bass" -> doubleArrayOf(0.85, 0.55, 0.10, -0.05, 0.05)
                "pop" -> doubleArrayOf(-0.10, 0.30, 0.45, 0.25, -0.10)
                "rock" -> doubleArrayOf(0.55, 0.25, -0.15, 0.35, 0.60)
                "jazz" -> doubleArrayOf(0.30, 0.15, -0.10, 0.25, 0.35)
                "vocal" -> doubleArrayOf(-0.30, 0.10, 0.65, 0.50, 0.10)
                "electronic" -> doubleArrayOf(0.75, 0.30, -0.10, 0.35, 0.70)
                else -> doubleArrayOf(0.0, 0.0, 0.0, 0.0, 0.0)
            }

            if (presetName.lowercase() == "flat") {
                for (i in 0 until bands) eq.setBandLevel(i.toShort(), 0.toShort())
                eq.enabled = false
                return
            }

            eq.enabled = true
            for (i in 0 until bands) {
                val pos = if (bands == 1) 0.0 else i.toDouble() / (bands - 1) * (curve.size - 1)
                val lo = pos.toInt().coerceIn(0, curve.size - 1)
                val hi = (lo + 1).coerceIn(0, curve.size - 1)
                val frac = pos - lo
                val norm = curve[lo] + (curve[hi] - curve[lo]) * frac
                val level = (norm * (span * 0.45)).toInt().coerceIn(minLv, maxLv).toShort()
                eq.setBandLevel(i.toShort(), level)
            }
        } catch (_: Exception) {
        }
    }

    private fun applySystemBarTheme(isLight: Boolean) {
        val bgColor = if (isLight) Color.parseColor("#EBEBEB") else Color.BLACK
        @Suppress("DEPRECATION")
        window.statusBarColor = bgColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = bgColor
        webView.setBackgroundColor(bgColor)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = isLight
        controller.isAppearanceLightNavigationBars = isLight
    }

    inner class BreAndroidBridge {
        @JavascriptInterface
        fun setTheme(theme: String) {
            val isLight = theme.equals("light", ignoreCase = true)
            runOnUiThread { applySystemBarTheme(isLight) }
        }

        @JavascriptInterface
        fun getAppVersion(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun checkForUpdate() {
            runOnUiThread { checkForUpdates(manual = true) }
        }

        @JavascriptInterface
        fun getEqCapabilities(): String {
            return JSONObject().apply {
                put("supported", equalizer != null || bassBoost != null)
                put("equalizer", equalizer != null)
                put("bassBoost", bassBoost != null)
            }.toString()
        }

        @JavascriptInterface
        fun setEqPreset(presetName: String) {
            runOnUiThread { applyNativeEqPreset(presetName) }
        }

        @JavascriptInterface
        fun setBassBoost(strength: Int) {
            runOnUiThread {
                try {
                    val bb = bassBoost ?: return@runOnUiThread
                    val clamped = strength.coerceIn(0, 1000).toShort()
                    bb.enabled = clamped > 0
                    if (clamped > 0) bb.setStrength(clamped)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun updateMediaState(title: String, artist: String, artUrl: String, isPlaying: Boolean) {
            runOnUiThread {
                startPlaybackServiceIfAllowed()
                MusicPlaybackService.updateMedia(this@MainActivity, title, artist, artUrl, isPlaying)
            }
        }

        @JavascriptInterface
        fun showKeyboard() {
            runOnUiThread {
                webView.requestFocus()
                val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
                imm?.showSoftInput(webView, InputMethodManager.SHOW_IMPLICIT)
            }
        }

        @JavascriptInterface
        fun saveBase64File(base64Data: String, fileName: String, mimeType: String) {
            try {
                val bytes = Base64.decode(base64Data, Base64.DEFAULT)
                val cleanName = fileName.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank {
                    "bre-music-${System.currentTimeMillis()}"
                }
                val safeMime = mimeType.ifBlank { "application/octet-stream" }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                        put(MediaStore.Downloads.MIME_TYPE, safeMime)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("Cannot create download entry")
                    contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                } else {
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    FileOutputStream(File(dir, cleanName)).use { it.write(bytes) }
                }

                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Tersimpan di Downloads: $cleanName", Toast.LENGTH_SHORT).show()
                }
            } catch (_: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Gagal menyimpan file", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onDestroy() {
        try { unregisterReceiver(serviceReceiver) } catch (_: Exception) {}
        try { unregisterReceiver(screenReceiver) } catch (_: Exception) {}
        releaseAudioEffects()
        if (isFinishing) {
            MusicPlaybackService.stop(this)
            webView.destroy()
        }
        super.onDestroy()
    }
}
