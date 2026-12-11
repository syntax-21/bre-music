package com.bremusic.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.view.View
import android.widget.RemoteViews

class BreMusicWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (appWidgetId in appWidgetIds) {
            val views = buildViews(context, lastTitle, lastArtist, lastArtwork, lastPlaying, lastLiked, lastLyric)
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }

    companion object {
        @Volatile private var lastTitle: String = ""
        @Volatile private var lastArtist: String = ""
        @Volatile private var lastArtwork: Bitmap? = null
        @Volatile private var lastPlaying: Boolean = false
        @Volatile private var lastLiked: Boolean = false
        @Volatile private var lastLyric: String = ""

        fun updateAll(
            context: Context,
            title: String,
            artist: String,
            artwork: Bitmap?,
            isPlaying: Boolean,
            liked: Boolean = lastLiked,
            lyricLine: String = lastLyric
        ) {
            lastTitle = title
            lastArtist = artist
            lastArtwork = artwork
            lastPlaying = isPlaying
            lastLiked = liked
            lastLyric = lyricLine

            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, BreMusicWidgetProvider::class.java))
            if (ids.isEmpty()) return

            val views = buildViews(context, title, artist, artwork, isPlaying, liked, lyricLine)
            for (id in ids) {
                manager.updateAppWidget(id, views)
            }
        }

        private fun buildViews(
            context: Context,
            title: String,
            artist: String,
            artwork: Bitmap?,
            isPlaying: Boolean,
            liked: Boolean,
            lyricLine: String
        ): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_music)
            views.setTextViewText(R.id.widgetTitle, title.ifBlank { context.getString(R.string.app_name) })
            views.setTextViewText(R.id.widgetArtist, artist.ifBlank { context.getString(R.string.widget_idle) })
            if (artwork != null) {
                views.setImageViewBitmap(R.id.widgetArt, artwork)
            } else {
                views.setImageViewResource(R.id.widgetArt, R.mipmap.ic_launcher)
            }
            views.setImageViewResource(
                R.id.widgetPlayPause,
                if (isPlaying) R.drawable.ic_notif_pause else R.drawable.ic_notif_play
            )
            views.setImageViewResource(
                R.id.widgetLike,
                if (liked) R.drawable.ic_notif_heart_filled else R.drawable.ic_notif_heart
            )
            val cleanLyric = lyricLine.trim()
            if (cleanLyric.isNotEmpty()) {
                views.setTextViewText(R.id.widgetLyric, cleanLyric)
                views.setViewVisibility(R.id.widgetLyric, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widgetLyric, View.GONE)
            }

            val openIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPending = PendingIntent.getActivity(
                context, 200, openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widgetArt, openPending)
            views.setOnClickPendingIntent(R.id.widgetMeta, openPending)
            views.setOnClickPendingIntent(R.id.widgetLyric, openPending)

            views.setOnClickPendingIntent(R.id.widgetLike, serviceIntent(context, MusicPlaybackService.ACTION_LIKE, 204))
            views.setOnClickPendingIntent(R.id.widgetPrev, serviceIntent(context, MusicPlaybackService.ACTION_PREV, 201))
            views.setOnClickPendingIntent(R.id.widgetPlayPause, serviceIntent(context, MusicPlaybackService.ACTION_PLAY_PAUSE, 202))
            views.setOnClickPendingIntent(R.id.widgetNext, serviceIntent(context, MusicPlaybackService.ACTION_NEXT, 203))
            return views
        }

        private fun serviceIntent(context: Context, action: String, reqCode: Int): PendingIntent {
            val intent = Intent(context, MusicPlaybackService::class.java).apply { this.action = action }
            return PendingIntent.getService(
                context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }
}
