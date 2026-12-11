package com.bremusic.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.media.app.NotificationCompat.MediaStyle
import java.net.URL
import java.util.concurrent.Executors

class MusicPlaybackService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private lateinit var mediaSession: MediaSessionCompat
    private val mainHandler = Handler(Looper.getMainLooper())
    private val artExecutor = Executors.newSingleThreadExecutor()

    private var currentTitle: String = ""
    private var currentArtist: String = ""
    private var currentArtUrl: String = ""
    private var currentArtwork: Bitmap? = null
    private var currentLiked: Boolean = false
    private var currentLyric: String = ""
    private var isPlaying: Boolean = false
    private var currentPositionMs: Long = PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN
    private var currentDurationMs: Long = 0L
    private var playbackSpeed: Float = 1.0f
    private var audioFocusRequest: Any? = null
    private var hasAudioFocus: Boolean = false
    private var pausedByTransientFocus: Boolean = false

    private val audioFocusListener = AudioManager.OnAudioFocusChangeListener { change ->
        when (change) {
            AudioManager.AUDIOFOCUS_LOSS -> {
                hasAudioFocus = false
                pausedByTransientFocus = false
                if (isPlaying) {
                    isPlaying = false
                    updateMediaSessionState()
                    refreshNotification()
                    dispatchMediaCmd("pause")
                }
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                if (isPlaying) {
                    pausedByTransientFocus = true
                    isPlaying = false
                    updateMediaSessionState()
                    refreshNotification()
                    dispatchMediaCmd("pause")
                }
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                if (isPlaying) dispatchMediaCmd("duck:on")
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                hasAudioFocus = true
                dispatchMediaCmd("duck:off")
                if (pausedByTransientFocus) {
                    pausedByTransientFocus = false
                    dispatchMediaCmd("play")
                }
            }
        }
    }

    private fun requestPlaybackAudioFocus() {
        if (hasAudioFocus) return
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        val res = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setWillPauseWhenDucked(false)
                .setOnAudioFocusChangeListener(audioFocusListener, mainHandler)
                .build()
            audioFocusRequest = req
            am.requestAudioFocus(req)
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(audioFocusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
        }
        hasAudioFocus = (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
    }

    private fun abandonPlaybackAudioFocus() {
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                (audioFocusRequest as? AudioFocusRequest)?.let { am.abandonAudioFocusRequest(it) }
                audioFocusRequest = null
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(audioFocusListener)
            }
        } catch (_: Exception) {
        } finally {
            hasAudioFocus = false
            pausedByTransientFocus = false
        }
    }

    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY && isPlaying) {
                isPlaying = false
                updateMediaSessionState()
                refreshNotification()
                dispatchMediaCmd("pause")
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        acquireWakeLock()
        acquireWifiLock()
        setupMediaSession()
        registerNoisyReceiver()
    }

    private fun registerNoisyReceiver() {
        val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
        ContextCompat.registerReceiver(this, noisyReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    private fun setupMediaSession() {
        mediaSession = MediaSessionCompat(this, "BreMusicSession").apply {
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() { dispatchMediaCmd("play") }
                override fun onPause() { dispatchMediaCmd("pause") }
                override fun onSkipToNext() { dispatchMediaCmd("next") }
                override fun onSkipToPrevious() { dispatchMediaCmd("prev") }
                override fun onSeekTo(pos: Long) {
                    currentPositionMs = pos.coerceAtLeast(0L)
                    updateMediaSessionState()
                    dispatchMediaCmd("seek:$currentPositionMs")
                }
                override fun onStop() { stopAndExit() }
            })
            isActive = true
        }
        updateMediaSessionState()
    }

    private fun dispatchMediaCmd(cmd: String) {
        sendBroadcast(
            Intent(ACTION_MEDIA_CMD)
                .setPackage(packageName)
                .putExtra(EXTRA_CMD, cmd)
        )
    }

    private fun stopAndExit() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
        sendBroadcast(Intent(ACTION_APP_EXIT).setPackage(packageName))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopAndExit()
                return START_NOT_STICKY
            }
            ACTION_PREV -> {
                dispatchMediaCmd("prev")
                return START_STICKY
            }
            ACTION_PLAY_PAUSE -> {
                dispatchMediaCmd(if (isPlaying) "pause" else "play")
                return START_STICKY
            }
            ACTION_NEXT -> {
                dispatchMediaCmd("next")
                return START_STICKY
            }
            ACTION_LIKE -> {
                dispatchMediaCmd("like")
                return START_STICKY
            }
            ACTION_UPDATE_WIDGET_EXTRA -> {
                currentLiked = intent.getBooleanExtra(EXTRA_LIKED, currentLiked)
                currentLyric = intent.getStringExtra(EXTRA_LYRIC).orEmpty().take(120)
                BreMusicWidgetProvider.updateAll(this, currentTitle, currentArtist, currentArtwork, isPlaying, currentLiked, currentLyric)
                return START_STICKY
            }
            ACTION_UPDATE_MEDIA -> {
                val title = intent.getStringExtra(EXTRA_TITLE).orEmpty().trim()
                val artist = intent.getStringExtra(EXTRA_ARTIST).orEmpty().trim()
                val artUrl = intent.getStringExtra(EXTRA_ART_URL).orEmpty().trim()
                val playing = intent.getBooleanExtra(EXTRA_PLAYING, isPlaying)

                if (title.isNotEmpty() && title != currentTitle) {
                    currentPositionMs = 0L
                    currentDurationMs = 0L
                    currentLyric = ""
                }
                if (title.isNotEmpty()) currentTitle = title
                currentArtist = artist
                isPlaying = playing
                if (playing) requestPlaybackAudioFocus()

                if (artUrl.isNotEmpty() && artUrl != currentArtUrl) {
                    currentArtUrl = artUrl
                    loadArtworkAsync(artUrl)
                }
                updateMediaSessionState()
                refreshNotification()
            }
            ACTION_UPDATE_PLAYBACK -> {
                val pos = intent.getLongExtra(EXTRA_POSITION_MS, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN)
                val dur = intent.getLongExtra(EXTRA_DURATION_MS, currentDurationMs)
                val playing = intent.getBooleanExtra(EXTRA_PLAYING, isPlaying)
                val spd = intent.getFloatExtra(EXTRA_SPEED, playbackSpeed).coerceIn(0.25f, 3.0f)

                val playChanged = playing != isPlaying
                currentPositionMs = if (pos >= 0L) pos else PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN
                if (dur > 0L) currentDurationMs = dur
                isPlaying = playing
                if (playing) requestPlaybackAudioFocus()
                playbackSpeed = spd
                updateMediaSessionState()
                if (playChanged) refreshNotification()
                return START_STICKY
            }
            ACTION_UPDATE_TITLE -> {
                val title = intent.getStringExtra(EXTRA_TITLE).orEmpty().trim()
                if (title.isNotEmpty() && title != currentTitle) {
                    currentTitle = title
                    updateMediaSessionState()
                    refreshNotification()
                }
            }
        }

        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        return START_STICKY
    }

    private fun loadArtworkAsync(urlStr: String) {
        artExecutor.execute {
            try {
                if (!urlStr.startsWith("http://") && !urlStr.startsWith("https://")) return@execute
                val conn = URL(urlStr).openConnection().apply {
                    connectTimeout = 4000
                    readTimeout = 4000
                    setRequestProperty("User-Agent", "Mozilla/5.0 BreMusic/${BuildConfig.VERSION_NAME}")
                }
                val bmp = conn.getInputStream().use { BitmapFactory.decodeStream(it) } ?: return@execute
                val scaled = Bitmap.createScaledBitmap(bmp, 256, 256, true)
                if (scaled != bmp) bmp.recycle()
                mainHandler.post {
                    if (currentArtUrl == urlStr) {
                        currentArtwork = scaled
                        updateMediaSessionState()
                        refreshNotification()
                    }
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun updateMediaSessionState() {
        val actions = PlaybackStateCompat.ACTION_PLAY or
            PlaybackStateCompat.ACTION_PAUSE or
            PlaybackStateCompat.ACTION_PLAY_PAUSE or
            PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
            PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
            PlaybackStateCompat.ACTION_SEEK_TO or
            PlaybackStateCompat.ACTION_STOP

        val state = PlaybackStateCompat.Builder()
            .setActions(actions)
            .setState(
                if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                currentPositionMs,
                if (isPlaying) playbackSpeed else 0f
            )
            .build()
        mediaSession.setPlaybackState(state)

        val metaBuilder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle.ifEmpty { getString(R.string.notif_title) })
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist.ifEmpty { getString(R.string.notif_text) })
        if (currentDurationMs > 0L) {
            metaBuilder.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, currentDurationMs)
        }
        currentArtwork?.let {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, it)
        }
        mediaSession.setMetadata(metaBuilder.build())
    }

    private fun refreshNotification() {
        val manager = getSystemService(NotificationManager::class.java)
        manager?.notify(NOTIFICATION_ID, buildNotification())
        BreMusicWidgetProvider.updateAll(this, currentTitle, currentArtist, currentArtwork, isPlaying, currentLiked, currentLyric)
    }

    override fun onDestroy() {
        abandonPlaybackAudioFocus()
        try { unregisterReceiver(noisyReceiver) } catch (_: Exception) {}
        try {
            mediaSession.isActive = false
            mediaSession.release()
        } catch (_: Exception) {
        }
        BreMusicWidgetProvider.updateAll(this, currentTitle, currentArtist, currentArtwork, false, currentLiked, "")
        artExecutor.shutdownNow()
        releaseWakeLock()
        releaseWifiLock()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun acquireWakeLock() {
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BreMusic::PlaybackWakeLock").apply {
            setReferenceCounted(false)
            acquire(6L * 60L * 60L * 1000L)
        }
    }

    /** Keeps Wi-Fi at full speed with the screen off so the stream never starves and pauses. */
    @Suppress("DEPRECATION")
    private fun acquireWifiLock() {
        try {
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = wm.createWifiLock(mode, "BreMusic::PlaybackWifiLock").apply {
                setReferenceCounted(false)
                acquire()
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseWifiLock() {
        try {
            wifiLock?.let { if (it.isHeld) it.release() }
        } catch (_: Exception) {
        } finally {
            wifiLock = null
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
        } catch (_: Exception) {
        } finally {
            wakeLock = null
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notif_channel_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.notif_channel_desc)
                setShowBadge(false)
                setSound(null, null)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun servicePendingIntent(action: String, reqCode: Int): PendingIntent {
        val intent = Intent(this, MusicPlaybackService::class.java).apply { this.action = action }
        return PendingIntent.getService(
            this,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = currentTitle.ifEmpty { getString(R.string.notif_title) }
        val subtitle = currentArtist.ifEmpty { getString(R.string.notif_text) }
        val playPauseIcon = if (isPlaying) R.drawable.ic_notif_pause else R.drawable.ic_notif_play
        val playPauseLabel = if (isPlaying) "Pause" else "Play"

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_music)
            .setLargeIcon(currentArtwork)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setContentIntent(openPending)
            .setOngoing(isPlaying)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(R.drawable.ic_notif_prev, "Previous", servicePendingIntent(ACTION_PREV, 10))
            .addAction(playPauseIcon, playPauseLabel, servicePendingIntent(ACTION_PLAY_PAUSE, 11))
            .addAction(R.drawable.ic_notif_next, "Next", servicePendingIntent(ACTION_NEXT, 12))
            .addAction(R.drawable.ic_notif_close, getString(R.string.notif_stop), servicePendingIntent(ACTION_STOP, 13))
            .setStyle(
                MediaStyle()
                    .setMediaSession(mediaSession.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )
            .build()
    }

    companion object {
        const val CHANNEL_ID = "bre_music_playback"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "com.bremusic.app.ACTION_START"
        const val ACTION_STOP = "com.bremusic.app.ACTION_STOP"
        const val ACTION_PREV = "com.bremusic.app.ACTION_PREV"
        const val ACTION_PLAY_PAUSE = "com.bremusic.app.ACTION_PLAY_PAUSE"
        const val ACTION_NEXT = "com.bremusic.app.ACTION_NEXT"
        const val ACTION_LIKE = "com.bremusic.app.ACTION_LIKE"
        const val ACTION_UPDATE_TITLE = "com.bremusic.app.ACTION_UPDATE_TITLE"
        const val ACTION_UPDATE_MEDIA = "com.bremusic.app.ACTION_UPDATE_MEDIA"
        const val ACTION_UPDATE_PLAYBACK = "com.bremusic.app.ACTION_UPDATE_PLAYBACK"
        const val ACTION_UPDATE_WIDGET_EXTRA = "com.bremusic.app.ACTION_UPDATE_WIDGET_EXTRA"
        const val ACTION_MEDIA_CMD = "com.bremusic.app.ACTION_MEDIA_CMD"
        const val ACTION_APP_EXIT = "com.bremusic.app.ACTION_APP_EXIT"
        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_ARTIST = "extra_artist"
        const val EXTRA_ART_URL = "extra_art_url"
        const val EXTRA_PLAYING = "extra_playing"
        const val EXTRA_LIKED = "extra_liked"
        const val EXTRA_LYRIC = "extra_lyric"
        const val EXTRA_POSITION_MS = "extra_position_ms"
        const val EXTRA_DURATION_MS = "extra_duration_ms"
        const val EXTRA_SPEED = "extra_speed"
        const val EXTRA_CMD = "extra_cmd"

        fun start(context: Context) {
            val intent = Intent(context, MusicPlaybackService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun updateTitle(context: Context, title: String) {
            val intent = Intent(context, MusicPlaybackService::class.java).apply {
                action = ACTION_UPDATE_TITLE
                putExtra(EXTRA_TITLE, title)
            }
            try { context.startService(intent) } catch (_: Exception) {}
        }

        fun updateMedia(context: Context, title: String, artist: String, artUrl: String, isPlaying: Boolean) {
            val intent = Intent(context, MusicPlaybackService::class.java).apply {
                action = ACTION_UPDATE_MEDIA
                putExtra(EXTRA_TITLE, title)
                putExtra(EXTRA_ARTIST, artist)
                putExtra(EXTRA_ART_URL, artUrl)
                putExtra(EXTRA_PLAYING, isPlaying)
            }
            try { context.startService(intent) } catch (_: Exception) {}
        }

        fun updatePlayback(context: Context, positionMs: Long, durationMs: Long, isPlaying: Boolean, speed: Float) {
            val intent = Intent(context, MusicPlaybackService::class.java).apply {
                action = ACTION_UPDATE_PLAYBACK
                putExtra(EXTRA_POSITION_MS, positionMs)
                putExtra(EXTRA_DURATION_MS, durationMs)
                putExtra(EXTRA_PLAYING, isPlaying)
                putExtra(EXTRA_SPEED, speed)
            }
            try { context.startService(intent) } catch (_: Exception) {}
        }

        fun updateWidgetExtra(context: Context, liked: Boolean, lyricLine: String) {
            val intent = Intent(context, MusicPlaybackService::class.java).apply {
                action = ACTION_UPDATE_WIDGET_EXTRA
                putExtra(EXTRA_LIKED, liked)
                putExtra(EXTRA_LYRIC, lyricLine)
            }
            try { context.startService(intent) } catch (_: Exception) {}
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, MusicPlaybackService::class.java))
        }
    }
}
