package com.bremusic.app

import android.content.Context
import android.util.AttributeSet
import android.view.View
import android.webkit.WebView

/**
 * Custom WebView that keeps reporting View.VISIBLE to Chromium so YouTube IFrame
 * audio playback continues smoothly when the app is minimized or the screen locks.
 */
class BackgroundWebView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : WebView(context, attrs, defStyleAttr) {

    override fun onWindowVisibilityChanged(visibility: Int) {
        // Keep WebView active in the background instead of freezing JS/media timers.
        super.onWindowVisibilityChanged(View.VISIBLE)
    }
}
