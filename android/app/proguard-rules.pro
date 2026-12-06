# Keep WebView JavaScript bridge methods
-keepclassmembers class com.bremusic.app.MainActivity$BreAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
