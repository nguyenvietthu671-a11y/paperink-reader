package com.paperink.reader

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ActionMode
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * Custom WebView that intercepts Samsung S Pen hardware barrel button (`BUTTON_STYLUS_PRIMARY`)
 * BEFORE Chromium's `StylusTextSelector` can hijack it into text selection!
 *
 * How it achieves true 0ms Samsung Notes parity:
 * 1. Reads hardware `MotionEvent.buttonState` & `TOOL_TYPE_ERASER` in both hover
 *    (`dispatchGenericMotionEvent`) and touch (`dispatchTouchEvent`).
 * 2. Updates `@Volatile spenBarrelDown` synchronously BEFORE forwarding to WebView so
 *    JS `PaperInkAndroid.isBarrelPressed()` reads the exact hardware state with zero race!
 * 3. Strips `buttonState = 0` on cloned stylus MotionEvents while the side button is held so
 *    Chromium's `StylusTextSelector` NEVER activates, letting raw 120Hz/240Hz stylus coordinates
 *    flow cleanly to `#ink-canvas` for instant erasing.
 * 4. Pushes `window.__paperInkNativeBarrel(pressed, cssX, cssY)` on every edge transition for
 *    instant hover cursor and mid-stroke Pen <-> Eraser flips.
 */
class SPenWebView(context: Context) : WebView(context) {

    @Volatile
    var spenBarrelDown: Boolean = false
        private set

    private var lastNotifiedBarrel: Boolean? = null
    private var activeStylusContact: Boolean = false

    private fun isStylusEvent(ev: MotionEvent): Boolean {
        if (ev.pointerCount <= 0) return false
        val tt = ev.getToolType(0)
        return tt == MotionEvent.TOOL_TYPE_STYLUS || tt == MotionEvent.TOOL_TYPE_ERASER
    }

    private fun isHardwareBarrelPressed(ev: MotionEvent): Boolean {
        if (ev.pointerCount <= 0) return false
        val tt = ev.getToolType(0)
        if (tt == MotionEvent.TOOL_TYPE_ERASER) return true
        val mask = MotionEvent.BUTTON_STYLUS_PRIMARY or
            MotionEvent.BUTTON_STYLUS_SECONDARY or
            MotionEvent.BUTTON_SECONDARY
        return (ev.buttonState and mask) != 0
    }

    private fun notifyJsBarrelIfChanged(pressed: Boolean, ev: MotionEvent, forceNotify: Boolean = false) {
        spenBarrelDown = pressed
        if (!forceNotify && lastNotifiedBarrel == pressed) return
        lastNotifiedBarrel = pressed
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        val cssX = (ev.x / density).toInt()
        val cssY = (ev.y / density).toInt()
        evaluateJavascript("window.__paperInkNativeBarrel?.($pressed,$cssX,$cssY);", null)
    }

    private fun cloneWithoutBarrelFlags(ev: MotionEvent): MotionEvent {
        val count = ev.pointerCount
        val props = Array(count) { i ->
            MotionEvent.PointerProperties().also { p ->
                ev.getPointerProperties(i, p)
                if (p.toolType == MotionEvent.TOOL_TYPE_ERASER) {
                    p.toolType = MotionEvent.TOOL_TYPE_STYLUS
                }
            }
        }
        val coords = Array(count) { i ->
            MotionEvent.PointerCoords().also { c ->
                ev.getPointerCoords(i, c)
            }
        }
        return MotionEvent.obtain(
            ev.downTime,
            ev.eventTime,
            ev.action,
            count,
            props,
            coords,
            ev.metaState,
            0, // Strip barrel/secondary flags so Chromium StylusTextSelector NEVER triggers!
            ev.xPrecision,
            ev.yPrecision,
            ev.deviceId,
            ev.edgeFlags,
            ev.source,
            ev.flags
        )
    }

    override fun dispatchGenericMotionEvent(ev: MotionEvent): Boolean {
        if (isStylusEvent(ev)) {
            val action = ev.actionMasked
            val pressed = isHardwareBarrelPressed(ev)
            when (action) {
                MotionEvent.ACTION_BUTTON_PRESS,
                MotionEvent.ACTION_BUTTON_RELEASE -> {
                    notifyJsBarrelIfChanged(pressed, ev, forceNotify = true)
                    // Swallow raw stylus button click so WebView never opens right-click context menu
                    return true
                }
                MotionEvent.ACTION_HOVER_ENTER,
                MotionEvent.ACTION_HOVER_MOVE -> {
                    notifyJsBarrelIfChanged(pressed, ev)
                }
                MotionEvent.ACTION_HOVER_EXIT -> {
                    // Only clear if button was actually released; preserve across hover->touch handoff!
                    if (!pressed && !activeStylusContact) {
                        notifyJsBarrelIfChanged(false, ev)
                    }
                }
            }
        }
        return super.dispatchGenericMotionEvent(ev)
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (isStylusEvent(ev)) {
            val action = ev.actionMasked
            val pressed = isHardwareBarrelPressed(ev)

            when (action) {
                MotionEvent.ACTION_DOWN -> activeStylusContact = true
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> activeStylusContact = false
            }

            // Always update volatile hardware state BEFORE forwarding event to WebView!
            notifyJsBarrelIfChanged(pressed, ev)

            if (action == MotionEvent.ACTION_BUTTON_PRESS || action == MotionEvent.ACTION_BUTTON_RELEASE) {
                return true
            }

            if (pressed) {
                val sanitized = cloneWithoutBarrelFlags(ev)
                return try {
                    super.dispatchTouchEvent(sanitized)
                } finally {
                    sanitized.recycle()
                }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    override fun startActionMode(callback: ActionMode.Callback?): ActionMode? {
        if (spenBarrelDown) return null
        return super.startActionMode(callback)
    }

    override fun startActionMode(callback: ActionMode.Callback?, type: Int): ActionMode? {
        if (spenBarrelDown) return null
        return super.startActionMode(callback, type)
    }
}

class MainActivity : AppCompatActivity() {

    companion object {
        private const val PAPERINK_URL = "https://nguyenvietthu671-a11y.github.io/paperink-reader/"
    }

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: SPenWebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }
        val data = result.data!!
        val uris = mutableListOf<Uri>()
        val clip = data.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        } else {
            data.data?.let { uris.add(it) }
        }
        callback.onReceiveValue(if (uris.isNotEmpty()) uris.toTypedArray() else null)
    }

    inner class NativeBridge {
        @JavascriptInterface
        fun isBarrelPressed(): Boolean = webView.spenBarrelDown

        @JavascriptInterface
        fun getPlatformInfo(): String = "PaperInkAndroid/1.0 (Android ${Build.VERSION.RELEASE}; ${Build.MODEL})"

        @Suppress("DEPRECATION")
        @JavascriptInterface
        fun setSystemBarTheme(isDark: Boolean, bgHex: String?) {
            runOnUiThread {
                val parsedColor = try {
                    Color.parseColor(bgHex ?: if (isDark) "#141518" else "#F8F9FA")
                } catch (_: Exception) {
                    if (isDark) Color.parseColor("#141518") else Color.parseColor("#F8F9FA")
                }
                window.statusBarColor = parsedColor
                window.navigationBarColor = parsedColor
                window.decorView.setBackgroundColor(parsedColor)
                if (::rootContainer.isInitialized) {
                    rootContainer.setBackgroundColor(parsedColor)
                }
                val controller = WindowInsetsControllerCompat(window, window.decorView)
                controller.isAppearanceLightStatusBars = !isDark
                controller.isAppearanceLightNavigationBars = !isDark
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)

        rootContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#F8F9FA"))
        }
        val root = rootContainer

        webView = SPenWebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            isFocusable = true
            isFocusableInTouchMode = true
            overScrollMode = WebView.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                mediaPlaybackRequiresUserGesture = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                userAgentString = "$userAgentString PaperInkAndroid/1.0"
            }

            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            addJavascriptInterface(NativeBridge(), "PaperInkAndroid")

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return false
                    val host = uri.host?.lowercase() ?: ""
                    if (host == "nguyenvietthu671-a11y.github.io" ||
                        host == "localhost" ||
                        host == "127.0.0.1" ||
                        host.startsWith("192.168.") ||
                        host.startsWith("10.")
                    ) {
                        return false
                    }
                    // Open external links (Goodreads, Wikipedia, etc.) cleanly in system browser
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: Exception) {}
                    return true
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError
                ) {
                    if (!request.isForMainFrame) return
                    val offlineHtml = """
                        <!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/>
                        <meta name="viewport" content="width=device-width,initial-scale=1"/>
                        <style>
                          body{font-family:sans-serif;background:#F8F9FA;color:#1D1B20;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;}
                          .card{max-width:340px;background:#fff;border-radius:24px;padding:28px 22px;box-shadow:0 8px 30px rgba(0,0,0,.08);}
                          h2{margin:0 0 8px;font-size:1.2rem;}
                          p{margin:0 0 18px;font-size:.9rem;color:#555;line-height:1.5;}
                          button{background:#0B57D0;color:#fff;border:none;border-radius:999px;padding:12px 24px;font-size:.95rem;font-weight:600;}
                        </style></head><body><div class="card">
                          <h2>Chưa kết nối mạng</h2>
                          <p>PaperInk cần kết nối mạng lần đầu để tải ứng dụng và lưu bộ nhớ đệm ngoại tuyến.</p>
                          <button onclick="location.href='$PAPERINK_URL'">Thử tải lại</button>
                        </div></body></html>
                    """.trimIndent()
                    view.loadDataWithBaseURL(PAPERINK_URL, offlineHtml, "text/html", "UTF-8", null)
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView,
                    callback: ValueCallback<Array<Uri>>,
                    params: FileChooserParams
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(
                            Intent.EXTRA_ALLOW_MULTIPLE,
                            params.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                        )
                    }
                    return try {
                        filePickerLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        filePathCallback = null
                        false
                    }
                }
            }
        }

        // Respect system cutouts/keyboard cleanly
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(sys.left, sys.top, sys.right, sys.bottom)
            WindowInsetsCompat.CONSUMED
        }

        root.addView(webView)
        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("window.__paperInkHandleNativeBack?.() ? '1' : '0'") { res ->
                    if (res == "\"1\"" || res == "1") return@evaluateJavascript
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        finish()
                    }
                }
            }
        })

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(PAPERINK_URL)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
