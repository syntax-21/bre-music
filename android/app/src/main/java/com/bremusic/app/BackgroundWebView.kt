package com.bremusic.app

import android.content.Context
import android.util.AttributeSet
import android.view.View
import android.webkit.WebView

/**
 * Custom WebView that keeps reporting View.VISIBLE / screen-on to Chromium so YouTube IFrame
 * audio playback continues without a gap when the app is minimized or the screen turns off/on.
 * Without this, Chromium flips the page to "hidden" and the embedded player pauses for a moment.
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

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, View.VISIBLE)
    }

    override fun onScreenStateChanged(screenState: Int) {
        // Never tell Chromium the screen went off; that is what makes the player stutter.
        super.onScreenStateChanged(View.SCREEN_STATE_ON)
    }
}
