package org.myanmarpractice.app

import android.annotation.SuppressLint
import android.content.Context
import android.content.MutableContextWrapper
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.takeOrElse
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.viewinterop.AndroidView
import kotlin.math.ceil

private val mathLine = Regex("""<div\s+class=["']math-line["']\s*>|</div>|<br\s*/?>""", RegexOption.IGNORE_CASE)

// Some legacy Physics prompts contain bare vector and delta expressions.
private val legacyPhysics = Regex("""\\(?:vec\{[A-Za-z]\}(?:_[a-zA-Z])?|Delta\s+[A-Za-z])""")

internal fun formulaSource(text: String): String {
    val source = text.replace(mathLine, "\n").trim()
    if (hasFormula(source) || '\\' !in source) return source
    return legacyPhysics.replace(source) { "\\(" + it.value + "\\)" }
}

internal fun hasFormula(text: String) = text.count { it == '$' } >= 2 ||
    ("\\(" in text && "\\)" in text) || ("\\[" in text && "\\]" in text)

internal fun jsStringLiteral(value: String): String = buildString(value.length + 2) {
    append('"')
    for (ch in value) {
        when (ch) {
            '\\' -> append("\\\\")
            '"' -> append("\\\"")
            '\n' -> append("\\n")
            '\r' -> append("\\r")
            '\t' -> append("\\t")
            '<' -> append("\\u003c")
            '>' -> append("\\u003e")
            '\u2028' -> append("\\u2028")
            '\u2029' -> append("\\u2029")
            else -> if (ch.code < 0x20) append("\\u%04x".format(ch.code)) else append(ch)
        }
    }
    append('"')
}

internal fun formulaShellHtml(): String = """
    <!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src file:; style-src file: 'unsafe-inline'; font-src file:">
    <link rel="stylesheet" href="katex.min.css">
    <style>
    html,body{margin:0;padding:0;height:auto}
    main{display:block;padding:4px 0;overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.55;font-family:sans-serif}
    .katex{font-size:1.08em;white-space:normal;overflow-wrap:normal}
    .katex-display{margin:.4em 0}
    </style></head><body><main></main><script src="katex.min.js"></script><script src="mhchem.min.js"></script><script src="auto-render.min.js"></script><script src="render.js"></script></body></html>
""".trimIndent()

internal fun formulaRenderCall(source: String, size: Float, ink: Int, generation: Int): String {
    val color = ink.toString(16).padStart(6, '0')
    return "window.renderFormula(${jsStringLiteral(source)},$size,'$color',$generation)"
}

@Composable
internal fun QuestionText(text: String, modifier: Modifier = Modifier, style: TextStyle) {
    val source = remember(text) { formulaSource(text) }
    if (!hasFormula(source) || WebView.getCurrentWebViewPackage() == null) {
        Text(source, modifier, style = style)
        return
    }
    val fontSize = if (style.fontSize.isSpecified) style.fontSize.value else 16f
    val size = fontSize * LocalDensity.current.fontScale
    val ink = style.color.takeOrElse { LocalContentColor.current }.toArgb() and 0xffffff
    AndroidView(
        factory = { FormulaViewPool.acquire(it) },
        modifier = modifier.fillMaxWidth().heightIn(min = (size * 1.5f).dp)
            .semantics { contentDescription = source },
        update = { it.display(source, size, ink) },
        onRelease = { FormulaViewPool.release(it) },
    )
}

internal object FormulaViewPool {
    private const val MAX_POOL_SIZE = 10
    private val pool = ArrayDeque<FormulaView>()

    fun acquire(context: Context): FormulaView {
        if (pool.isNotEmpty()) {
            return pool.removeLast().also { it.rebind(context) }
        }
        return FormulaView(MutableContextWrapper(context))
    }

    fun release(view: FormulaView) {
        view.clearForPool()
        if (pool.size < MAX_POOL_SIZE) {
            pool.addLast(view)
        } else {
            view.destroy()
        }
    }

    fun clear() {
        while (pool.isNotEmpty()) {
            pool.removeLast().destroy()
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
internal class FormulaView(private val contextWrapper: MutableContextWrapper) : WebView(contextWrapper) {
    private data class FormulaKey(val source: String, val size: Float, val ink: Int)

    private var displayed: FormulaKey? = null
    private var shellReady = false
    private var pendingCall: String? = null
    private var generation = 0
    private var measuredHeightPx = 0

    init {
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        setBackgroundColor(android.graphics.Color.TRANSPARENT)
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false
        isFocusable = false
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        settings.apply {
            allowContentAccess = false
            allowFileAccess = false
            blockNetworkLoads = true
            javaScriptEnabled = true
            textZoom = 100
        }
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
            override fun onPageFinished(view: WebView, url: String?) {
                shellReady = true
                val call = pendingCall ?: return
                pendingCall = null
                evaluateJavascript(call, null)
            }
        }
        webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView, title: String?) {
                val parts = title?.split(':') ?: return
                if (parts.size != 2) return
                val gen = parts[0].toIntOrNull() ?: return
                val cssPx = parts[1].toIntOrNull() ?: return
                if (gen != generation || cssPx !in 1..4096) return
                val px = ceil(cssPx * resources.displayMetrics.density).toInt() + 2
                if (px != measuredHeightPx) {
                    measuredHeightPx = px
                    requestLayout()
                }
            }
        }
        loadDataWithBaseURL("file:///android_asset/katex/", formulaShellHtml(), "text/html", "UTF-8", null)
    }

    // The parent Compose row owns answer taps and vertical scrolling.
    override fun dispatchTouchEvent(event: MotionEvent) = false

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        if (measuredHeightPx > 0 && MeasureSpec.getMode(heightMeasureSpec) != MeasureSpec.EXACTLY) {
            val target = maxOf(measuredHeightPx, suggestedMinimumHeight)
            super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(target, MeasureSpec.EXACTLY))
        } else {
            super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        }
    }

    fun rebind(context: Context) {
        contextWrapper.baseContext = context
    }

    fun clearForPool() {
        displayed = null
        pendingCall = null
        measuredHeightPx = 0
        generation++
        if (shellReady) {
            evaluateJavascript("window.clearFormula && window.clearFormula()", null)
        }
        contextWrapper.baseContext = contextWrapper.applicationContext
    }

    fun display(source: String, size: Float, ink: Int) {
        val next = FormulaKey(source, size, ink)
        if (displayed == next) return
        displayed = next
        generation++
        measuredHeightPx = 0
        val call = formulaRenderCall(source, size, ink, generation)
        pendingCall = call
        if (shellReady) {
            pendingCall = null
            evaluateJavascript(call, null)
        }
        requestLayout()
    }
}
