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
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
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
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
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

    private val allowedHost: String by lazy {
        Uri.parse(BuildConfig.BASE_URL).host.orEmpty().lowercase()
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
        initAudioEffects()
        setupWebView()
        setupBackNavigation()
        requestNotificationPermissionIfNeeded()
        checkForUpdatesIfConfigured()

        retryButton.setOnClickListener {
            offlineView.visibility = View.GONE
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

    private fun checkForUpdatesIfConfigured() {
        val url = BuildConfig.UPDATE_CHECK_URL
        if (url.isBlank()) return
        thread {
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "BreMusic/${BuildConfig.VERSION_NAME}")
                }
                if (conn.responseCode != 200) return@thread
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val latestTag = json.optString("tag_name", "").removePrefix("v").trim()
                val htmlUrl = json.optString("html_url", "")
                if (latestTag.isNotEmpty() && latestTag != BuildConfig.VERSION_NAME && htmlUrl.startsWith("https://")) {
                    runOnUiThread {
                        if (!isFinishing && !isDestroyed) {
                            AlertDialog.Builder(this)
                                .setTitle("Update Bre Music v$latestTag")
                                .setMessage("Versi baru Bre Music tersedia (versi saat ini: ${BuildConfig.VERSION_NAME}). Unduh pembaruan sekarang?")
                                .setPositiveButton("Unduh") { _, _ -> openExternal(Uri.parse(htmlUrl)) }
                                .setNegativeButton("Nanti", null)
                                .show()
                        }
                    }
                }
            } catch (_: Exception) {
            }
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

    inner class BreAndroidBridge {
        @JavascriptInterface
        fun getAppVersion(): String = BuildConfig.VERSION_NAME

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
        releaseAudioEffects()
        if (isFinishing) {
            MusicPlaybackService.stop(this)
            webView.destroy()
        }
        super.onDestroy()
    }
}
