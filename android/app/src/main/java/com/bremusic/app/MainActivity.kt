package com.bremusic.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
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
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.util.concurrent.Executors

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

    private val audioEffects = AudioEffectsController()
    private lateinit var appUpdater: AppUpdater
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var webPageLoaded = false
    private var triedOfflineCacheFallback = false
    private var pendingExternalUrl: String? = null
    private var pendingShortcutHash: String? = null

    private val audioDeviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            notifyAudioOutputChanged()
        }
        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            notifyAudioOutputChanged()
        }
    }

    private val audioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            runLocalAudioScanAsync()
        } else if (::webView.isInitialized && isTrustedOrigin()) {
            webView.evaluateJavascript("window.__breLocalAudioList && window.__breLocalAudioList('[]');", null)
        }
    }

    private val allowedHost: String by lazy {
        Uri.parse(BuildConfig.BASE_URL).host.orEmpty().lowercase()
    }

    @Volatile
    private var currentMainHost: String = ""

    private fun isHostAllowed(host: String, domain: String): Boolean {
        if (host.isBlank() || domain.isBlank()) return false
        return host == domain || host.endsWith(".$domain")
    }

    private fun isTrustedOrigin(): Boolean = isHostAllowed(currentMainHost, allowedHost)

    private val installPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        appUpdater.onInstallPermissionResult()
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
            appUpdater.checkForUpdates(manual = true)
        }
    }

    private fun isNetworkAvailable(): Boolean {
        return try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
            val net = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(net) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Exception) {
            true
        }
    }

    private fun isWifiConnected(): Boolean {
        return try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
            val net = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(net) ?: return false
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
        } catch (_: Exception) {
            false
        }
    }

    private fun notifyAudioOutputChanged() {
        if (!::webView.isInitialized || !webPageLoaded || !isTrustedOrigin()) return
        val ext = audioEffects.isExternalAudioConnected(this)
        mainHandler.post {
            if (::webView.isInitialized && isTrustedOrigin()) {
                webView.evaluateJavascript("window.__breAudioOutputChange && window.__breAudioOutputChange($ext);", null)
            }
        }
    }

    private fun extractAllowedShareUrl(raw: String?): String? {
        val txt = raw.orEmpty().trim()
        if (txt.isEmpty()) return null
        val match = Regex("https?://[^\\s]+", RegexOption.IGNORE_CASE).find(txt)?.value ?: return null
        val cleaned = match.trimEnd('.', ',', ')', ']', '"', '\'')
        val host = Uri.parse(cleaned).host.orEmpty().lowercase()
        val ok = isHostAllowed(host, allowedHost) ||
            isHostAllowed(host, "spotify.com") ||
            isHostAllowed(host, "youtube.com") ||
            isHostAllowed(host, "youtu.be")
        return if (ok) cleaned else null
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent == null) return
        handleUpdateIntent(intent)
        val scHash = intent.getStringExtra("extra_shortcut_hash")?.trim().orEmpty()
        if (scHash.startsWith("#/")) {
            intent.removeExtra("extra_shortcut_hash")
            pendingShortcutHash = scHash
            flushPendingIntentActions()
            return
        }
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val shared = intent.getStringExtra(Intent.EXTRA_TEXT)
                val safeUrl = extractAllowedShareUrl(shared)
                if (safeUrl != null) {
                    pendingExternalUrl = safeUrl
                    flushPendingIntentActions()
                }
            }
            Intent.ACTION_VIEW -> {
                val safeUrl = extractAllowedShareUrl(intent.dataString)
                if (safeUrl != null) {
                    pendingExternalUrl = safeUrl
                    flushPendingIntentActions()
                }
            }
        }
    }

    private fun flushPendingIntentActions() {
        if (!::webView.isInitialized || !webPageLoaded || !isTrustedOrigin()) return
        pendingShortcutHash?.let { hash ->
            pendingShortcutHash = null
            webView.evaluateJavascript("window.__breShortcut && window.__breShortcut(${JSONObject.quote(hash)});", null)
        }
        pendingExternalUrl?.let { url ->
            pendingExternalUrl = null
            webView.evaluateJavascript("window.__breExternalLink && window.__breExternalLink(${JSONObject.quote(url)});", null)
        }
    }

    private fun runLocalAudioScanAsync() {
        ioExecutor.execute {
            val json = LocalAudioScanner.scanJson(this@MainActivity)
            mainHandler.post {
                if (::webView.isInitialized && isTrustedOrigin()) {
                    webView.evaluateJavascript(
                        "window.__breLocalAudioList && window.__breLocalAudioList(${JSONObject.quote(json)});",
                        null
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        volumeControlStream = AudioManager.STREAM_MUSIC
        setContentView(R.layout.activity_main)

        rootContainer = findViewById(R.id.rootContainer)
        webView = findViewById(R.id.webView)
        fullscreenContainer = findViewById(R.id.fullscreenContainer)
        loadingBar = findViewById(R.id.loadingBar)
        offlineView = findViewById(R.id.offlineView)
        retryButton = findViewById(R.id.retryButton)

        appUpdater = AppUpdater(
            activity = this,
            requestInstallPermission = { installPermissionLauncher.launch(it) },
            openExternal = { openExternal(it) }
        )

        setupEdgeToEdge()
        registerServiceReceiver()
        registerScreenReceiver()
        audioEffects.init()
        try {
            val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            am?.registerAudioDeviceCallback(audioDeviceCallback, mainHandler)
        } catch (_: Exception) {}
        setupWebView()
        setupBackNavigation()
        requestNotificationPermissionIfNeeded()
        UpdateNotifier.schedule(this)
        handleIncomingIntent(intent)
        if (intent?.getBooleanExtra(UpdateNotifier.EXTRA_OPEN_UPDATE, false) != true) {
            appUpdater.checkForUpdates(manual = false)
        }
        DeviceRegistrar.registerAsync(this)

        retryButton.setOnClickListener {
            offlineView.visibility = View.GONE
            triedOfflineCacheFallback = false
            webView.settings.cacheMode = if (isNetworkAvailable()) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK
            DeviceRegistrar.registerAsync(this)
            if (webView.url.isNullOrBlank() || webView.url == "about:blank") {
                webView.loadUrl(BuildConfig.BASE_URL)
            } else {
                webView.reload()
            }
        }

        if (savedInstanceState == null) {
            currentMainHost = allowedHost
            if (!isNetworkAvailable()) {
                triedOfflineCacheFallback = true
                webView.settings.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
            }
            webView.loadUrl(BuildConfig.BASE_URL)
        } else {
            webView.restoreState(savedInstanceState)
            currentMainHost = Uri.parse(webView.url.orEmpty()).host.orEmpty().lowercase().ifBlank { allowedHost }
        }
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
            private fun handleUrlNavigation(uri: Uri, isMainFrame: Boolean): Boolean {
                val scheme = uri.scheme?.lowercase().orEmpty()
                if (scheme != "http" && scheme != "https") {
                    openExternal(uri)
                    return true
                }
                val host = uri.host?.lowercase().orEmpty()
                val isAppOrigin = isHostAllowed(host, allowedHost)
                if (isMainFrame) {
                    return if (isAppOrigin) {
                        false
                    } else {
                        openExternal(uri)
                        true
                    }
                }
                val stayInSubframe = isAppOrigin ||
                    isHostAllowed(host, "youtube.com") ||
                    isHostAllowed(host, "youtube-nocookie.com") ||
                    isHostAllowed(host, "youtu.be") ||
                    isHostAllowed(host, "googlevideo.com") ||
                    isHostAllowed(host, "gstatic.com") ||
                    isHostAllowed(host, "google.com")

                return if (stayInSubframe) {
                    false
                } else {
                    openExternal(uri)
                    true
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                return handleUrlNavigation(uri, request.isForMainFrame)
            }

            @Deprecated("API 23 compatibility")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                if (url.isNullOrBlank()) return false
                return handleUrlNavigation(Uri.parse(url), true)
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                currentMainHost = Uri.parse(url.orEmpty()).host.orEmpty().lowercase()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                currentMainHost = Uri.parse(url.orEmpty()).host.orEmpty().lowercase()
                webPageLoaded = true
                if (isNetworkAvailable()) {
                    triedOfflineCacheFallback = false
                    webView.settings.cacheMode = WebSettings.LOAD_DEFAULT
                }
                offlineView.visibility = View.GONE
                loadingBar.visibility = View.GONE
                if (isTrustedOrigin()) {
                    injectBlobDownloadBridge(view)
                    flushPendingIntentActions()
                    notifyAudioOutputChanged()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    if (!triedOfflineCacheFallback && !isNetworkAvailable()) {
                        triedOfflineCacheFallback = true
                        webView.settings.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
                        webView.loadUrl(BuildConfig.BASE_URL)
                        return
                    }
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
                FileSaver.enqueueHttpDownload(this, safeUrl, safeUa, safeDisp, safeMime)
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

    private fun notifyVolumeChanged() {
        if (!::webView.isInitialized || !isTrustedOrigin()) return
        val pct = audioEffects.getMediaVolume(this)
        if (pct in 0..100) {
            webView.evaluateJavascript("window.__breVolumeChange && window.__breVolumeChange($pct);", null)
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (event.action == KeyEvent.ACTION_DOWN && ::webView.isInitialized && isTrustedOrigin()) {
            val mediaCmd = when (code) {
                KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "toggle"
                KeyEvent.KEYCODE_MEDIA_PLAY -> "play"
                KeyEvent.KEYCODE_MEDIA_PAUSE -> "pause"
                KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
                KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "prev"
                else -> null
            }
            if (mediaCmd != null) {
                val js = if (mediaCmd == "toggle") {
                    "typeof togglePlay === 'function' && togglePlay();"
                } else {
                    "window.__breMediaCmd && window.__breMediaCmd(${JSONObject.quote(mediaCmd)});"
                }
                webView.evaluateJavascript(js, null)
                return true
            }
        }
        val isVolKey = code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN
        val handled = super.dispatchKeyEvent(event)
        if (isVolKey && ::webView.isInitialized) {
            webView.postDelayed({ notifyVolumeChanged() }, 60L)
        }
        return handled
    }

    inner class BreAndroidBridge {
        @JavascriptInterface
        fun setTheme(theme: String) {
            if (!isTrustedOrigin()) return
            val isLight = theme.equals("light", ignoreCase = true)
            runOnUiThread { applySystemBarTheme(isLight) }
        }

        @JavascriptInterface
        fun getAppVersion(): String = if (isTrustedOrigin()) BuildConfig.VERSION_NAME else ""

        @JavascriptInterface
        fun checkForUpdate() {
            if (!isTrustedOrigin()) return
            runOnUiThread { appUpdater.checkForUpdates(manual = true) }
        }

        @JavascriptInterface
        fun getEqCapabilities(): String = if (isTrustedOrigin()) audioEffects.capabilitiesJson() else "{}"

        @JavascriptInterface
        fun setEqPreset(presetName: String) {
            if (!isTrustedOrigin()) return
            runOnUiThread { audioEffects.applyPreset(presetName) }
        }

        @JavascriptInterface
        fun setEqBands(gainsCsv: String) {
            if (!isTrustedOrigin()) return
            runOnUiThread { audioEffects.applyCustomBands(gainsCsv) }
        }

        @JavascriptInterface
        fun setBassBoost(strength: Int) {
            if (!isTrustedOrigin()) return
            runOnUiThread { audioEffects.setBassBoost(strength) }
        }

        @JavascriptInterface
        fun setVirtualizer(strength: Int) {
            if (!isTrustedOrigin()) return
            runOnUiThread { audioEffects.setVirtualizer(strength) }
        }

        @JavascriptInterface
        fun setLoudness(gainPercent: Int) {
            if (!isTrustedOrigin()) return
            runOnUiThread { audioEffects.setLoudness(gainPercent) }
        }

        @JavascriptInterface
        fun isWifiConnected(): Boolean = if (isTrustedOrigin()) this@MainActivity.isWifiConnected() else false

        @JavascriptInterface
        fun isExternalAudioConnected(): Boolean = if (isTrustedOrigin()) audioEffects.isExternalAudioConnected(this@MainActivity) else false

        @JavascriptInterface
        fun updateWidgetExtra(liked: Boolean, lyricLine: String) {
            if (!isTrustedOrigin()) return
            runOnUiThread {
                MusicPlaybackService.updateWidgetExtra(this@MainActivity, liked, lyricLine)
            }
        }

        @JavascriptInterface
        fun scanLocalAudio() {
            if (!isTrustedOrigin()) return
            runOnUiThread {
                val perm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    Manifest.permission.READ_MEDIA_AUDIO
                } else {
                    Manifest.permission.READ_EXTERNAL_STORAGE
                }
                if (ContextCompat.checkSelfPermission(this@MainActivity, perm) == PackageManager.PERMISSION_GRANTED) {
                    runLocalAudioScanAsync()
                } else {
                    audioPermissionLauncher.launch(perm)
                }
            }
        }

        @JavascriptInterface
        fun importLocalAudioById(mediaId: Long) {
            if (!isTrustedOrigin()) return
            ioExecutor.execute {
                val pair = LocalAudioScanner.readAudioBase64(this@MainActivity, mediaId)
                mainHandler.post {
                    if (::webView.isInitialized && isTrustedOrigin()) {
                        val mJson = JSONObject.quote(pair?.first ?: "{}")
                        val b64 = JSONObject.quote(pair?.second ?: "")
                        webView.evaluateJavascript(
                            "window.__breLocalAudioImported && window.__breLocalAudioImported($mJson, $b64);",
                            null
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun getMediaVolume(): Int = if (isTrustedOrigin()) audioEffects.getMediaVolume(this@MainActivity) else -1

        @JavascriptInterface
        fun setMediaVolume(percent: Int) {
            if (!isTrustedOrigin()) return
            val clamped = percent.coerceIn(0, 100)
            runOnUiThread { audioEffects.setMediaVolume(this@MainActivity, clamped) }
        }

        @JavascriptInterface
        fun updateMediaState(title: String, artist: String, artUrl: String, isPlaying: Boolean) {
            if (!isTrustedOrigin()) return
            runOnUiThread {
                startPlaybackServiceIfAllowed()
                MusicPlaybackService.updateMedia(this@MainActivity, title, artist, artUrl, isPlaying)
            }
        }

        @JavascriptInterface
        fun updateMediaPlayback(positionMs: Long, durationMs: Long, isPlaying: Boolean, speed: Float) {
            if (!isTrustedOrigin()) return
            runOnUiThread {
                startPlaybackServiceIfAllowed()
                MusicPlaybackService.updatePlayback(this@MainActivity, positionMs, durationMs, isPlaying, speed)
            }
        }

        @JavascriptInterface
        fun showKeyboard() {
            if (!isTrustedOrigin()) return
            runOnUiThread {
                webView.requestFocus()
                val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
                imm?.showSoftInput(webView, InputMethodManager.SHOW_IMPLICIT)
            }
        }

        @JavascriptInterface
        fun saveBase64File(base64Data: String, fileName: String, mimeType: String) {
            if (!isTrustedOrigin()) return
            FileSaver.saveBase64ToDownloads(this@MainActivity, base64Data, fileName, mimeType)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.postDelayed({ notifyVolumeChanged() }, 120L)
    }

    override fun onDestroy() {
        try { unregisterReceiver(serviceReceiver) } catch (_: Exception) {}
        try { unregisterReceiver(screenReceiver) } catch (_: Exception) {}
        try {
            val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            am?.unregisterAudioDeviceCallback(audioDeviceCallback)
        } catch (_: Exception) {}
        ioExecutor.shutdownNow()
        audioEffects.release()
        if (isFinishing) {
            MusicPlaybackService.stop(this)
            webView.destroy()
        }
        super.onDestroy()
    }
}
