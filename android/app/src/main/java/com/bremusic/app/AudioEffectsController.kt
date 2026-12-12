package com.bremusic.app

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.media.audiofx.Virtualizer
import org.json.JSONObject
import kotlin.math.roundToInt

class AudioEffectsController {

    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var virtualizer: Virtualizer? = null
    private var loudness: LoudnessEnhancer? = null

    fun init() {
        equalizer = try {
            Equalizer(0, 0).apply { enabled = false }
        } catch (_: Exception) {
            null
        }
        bassBoost = try {
            BassBoost(0, 0).apply { enabled = false }
        } catch (_: Exception) {
            null
        }
        virtualizer = try {
            Virtualizer(0, 0).apply { enabled = false }
        } catch (_: Exception) {
            null
        }
        loudness = try {
            LoudnessEnhancer(0).apply { enabled = false }
        } catch (_: Exception) {
            null
        }
    }

    fun release() {
        try { equalizer?.release() } catch (_: Exception) {}
        try { bassBoost?.release() } catch (_: Exception) {}
        try { virtualizer?.release() } catch (_: Exception) {}
        try { loudness?.release() } catch (_: Exception) {}
        equalizer = null
        bassBoost = null
        virtualizer = null
        loudness = null
    }

    fun capabilitiesJson(): String {
        return JSONObject().apply {
            put("supported", equalizer != null || bassBoost != null || virtualizer != null || loudness != null)
            put("equalizer", equalizer != null)
            put("bassBoost", bassBoost != null)
            put("virtualizer", virtualizer != null)
            put("loudness", loudness != null)
            put("bands", equalizer?.numberOfBands?.toInt() ?: 5)
        }.toString()
    }

    fun applyPreset(presetName: String) {
        val eq = equalizer ?: return
        try {
            val bands = eq.numberOfBands.toInt().coerceAtLeast(1)
            val range = eq.bandLevelRange
            val minLv = range[0].toInt()
            val maxLv = range[1].toInt()
            val span = (maxLv - minLv).coerceAtLeast(1)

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

    /** Custom 5-band manual equalizer gains in dB (-12..+12) passed as CSV. */
    fun applyCustomBands(gainsCsv: String) {
        val eq = equalizer ?: return
        try {
            val parts = gainsCsv.split(",").mapNotNull { it.trim().toDoubleOrNull()?.coerceIn(-12.0, 12.0) }
            if (parts.isEmpty()) return
            val allZero = parts.all { kotlin.math.abs(it) < 0.05 }
            val bands = eq.numberOfBands.toInt().coerceAtLeast(1)
            val range = eq.bandLevelRange
            val minLv = range[0].toInt()
            val maxLv = range[1].toInt()

            if (allZero) {
                for (i in 0 until bands) eq.setBandLevel(i.toShort(), 0.toShort())
                eq.enabled = false
                return
            }

            eq.enabled = true
            for (i in 0 until bands) {
                val pos = if (bands == 1) 0.0 else i.toDouble() / (bands - 1) * (parts.size - 1)
                val lo = pos.toInt().coerceIn(0, parts.size - 1)
                val hi = (lo + 1).coerceIn(0, parts.size - 1)
                val frac = pos - lo
                val db = parts[lo] + (parts[hi] - parts[lo]) * frac
                val mb = (db * 100.0).roundToInt().coerceIn(minLv, maxLv).toShort()
                eq.setBandLevel(i.toShort(), mb)
            }
        } catch (_: Exception) {
        }
    }

    fun setBassBoost(strength: Int) {
        try {
            val bb = bassBoost ?: return
            val clamped = strength.coerceIn(0, 1000).toShort()
            bb.enabled = clamped > 0
            if (clamped > 0) bb.setStrength(clamped)
        } catch (_: Exception) {
        }
    }

    fun setVirtualizer(strength: Int) {
        try {
            val v = virtualizer ?: return
            val clamped = strength.coerceIn(0, 1000).toShort()
            v.enabled = clamped > 0
            if (clamped > 0) v.setStrength(clamped)
        } catch (_: Exception) {
        }
    }

    /** gainPercent 0..100 maps safely to 0..800 mB (up to +8 dB loudness boost). */
    fun setLoudness(gainPercent: Int) {
        try {
            val ld = loudness ?: return
            val clamped = gainPercent.coerceIn(0, 100)
            ld.enabled = clamped > 0
            if (clamped > 0) ld.setTargetGain(clamped * 8)
        } catch (_: Exception) {
        }
    }

    fun isExternalAudioConnected(context: Context): Boolean {
        return try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
            val outs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            outs.any { dev ->
                when (dev.type) {
                    AudioDeviceInfo.TYPE_WIRED_HEADSET,
                    AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                    AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                    AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
                    AudioDeviceInfo.TYPE_USB_DEVICE -> true
                    else -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && dev.type == AudioDeviceInfo.TYPE_USB_HEADSET
                }
            }
        } catch (_: Exception) {
            false
        }
    }

    fun getMediaVolume(context: Context): Int {
        return try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return -1
            val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            if (max <= 0) return -1
            val cur = am.getStreamVolume(AudioManager.STREAM_MUSIC)
            ((cur * 100f) / max).roundToInt().coerceIn(0, 100)
        } catch (_: Exception) {
            -1
        }
    }

    fun setMediaVolume(context: Context, percent: Int): Int {
        return try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return -1
            val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            if (max <= 0) return -1
            val clamped = percent.coerceIn(0, 100)
            val target = ((clamped * max) / 100f).roundToInt().coerceIn(0, max)
            am.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
            ((target * 100f) / max).roundToInt().coerceIn(0, 100)
        } catch (_: Exception) {
            -1
        }
    }
}
