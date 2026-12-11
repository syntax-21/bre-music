package com.bremusic.app

import android.content.ContentUris
import android.content.Context
import android.provider.MediaStore
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject

object LocalAudioScanner {

    private const val MAX_ITEMS = 250
    private const val MAX_FILE_BYTES = 25L * 1024L * 1024L // 25 MB safety cap

    fun scanJson(context: Context): String {
        val arr = JSONArray()
        try {
            val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
            val projection = arrayOf(
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM,
                MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.SIZE,
                MediaStore.Audio.Media.MIME_TYPE
            )
            val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.SIZE} > 0 AND ${MediaStore.Audio.Media.SIZE} <= ?"
            val selectionArgs = arrayOf(MAX_FILE_BYTES.toString())
            val sortOrder = "${MediaStore.Audio.Media.DATE_ADDED} DESC"

            context.contentResolver.query(uri, projection, selection, selectionArgs, sortOrder)?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
                val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE)
                val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)

                var count = 0
                while (cursor.moveToNext() && count < MAX_ITEMS) {
                    val durMs = cursor.getLong(durCol)
                    if (durMs < 5000L) continue
                    val rawArtist = cursor.getString(artistCol).orEmpty()
                    val artist = if (rawArtist.equals("<unknown>", ignoreCase = true)) "" else rawArtist
                    arr.put(JSONObject().apply {
                        put("id", cursor.getLong(idCol))
                        put("title", cursor.getString(titleCol).orEmpty().ifBlank { "Audio" })
                        put("artist", artist)
                        put("album", cursor.getString(albumCol).orEmpty())
                        put("duration", (durMs / 1000L).toInt())
                        put("size", cursor.getLong(sizeCol))
                        put("mimeType", cursor.getString(mimeCol).orEmpty().ifBlank { "audio/mpeg" })
                    })
                    count++
                }
            }
        } catch (_: Exception) {
        }
        return arr.toString()
    }

    fun readAudioBase64(context: Context, mediaId: Long): Pair<String, String>? {
        if (mediaId <= 0L) return null
        return try {
            val contentUri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, mediaId)
            var meta = JSONObject().put("id", mediaId)
            val projection = arrayOf(
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM,
                MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.SIZE,
                MediaStore.Audio.Media.MIME_TYPE
            )
            context.contentResolver.query(contentUri, projection, null, null, null)?.use { c ->
                if (!c.moveToFirst()) return null
                val size = c.getLong(4)
                if (size <= 0L || size > MAX_FILE_BYTES) return null
                val rawArtist = c.getString(1).orEmpty()
                meta = JSONObject().apply {
                    put("id", mediaId)
                    put("title", c.getString(0).orEmpty().ifBlank { "Audio" })
                    put("artist", if (rawArtist.equals("<unknown>", ignoreCase = true)) "" else rawArtist)
                    put("album", c.getString(2).orEmpty())
                    put("duration", (c.getLong(3) / 1000L).toInt())
                    put("mimeType", c.getString(5).orEmpty().ifBlank { "audio/mpeg" })
                }
            } ?: return null

            val bytes = context.contentResolver.openInputStream(contentUri)?.use { it.readBytes() } ?: return null
            if (bytes.size > MAX_FILE_BYTES) return null
            val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            meta.toString() to b64
        } catch (_: Exception) {
            null
        }
    }
}
