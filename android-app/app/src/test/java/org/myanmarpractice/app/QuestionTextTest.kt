package org.myanmarpractice.app

import org.junit.Assert.*
import org.junit.Test

class QuestionTextTest {
    @Test fun recognizesSupportedDelimiters() {
        listOf("$1+2$", "$$1+2$$", "\\(x\\)", "\\[x\\]").forEach { assertTrue(hasFormula(it)) }
        assertTrue(hasFormula(formulaSource("The change is \\Delta U.")))
        assertEquals("\\(\\vec{a}_T\\)", formulaSource("\\vec{a}_T"))
        assertFalse(hasFormula("Cost $5"))
        assertFalse(hasFormula("မြန်မာစာ"))
    }

    @Test fun normalizesLegacyMathLineAndBreaks() {
        val cleaned = formulaSource("<div class=\"math-line\">\$a+b\$<br/>\$c+d\$</div>")
        assertEquals("\$a+b\$\n\$c+d\$", cleaned)
        assertTrue(hasFormula(cleaned))
        assertTrue(hasFormula("$$\\frac{1}{_____}$$"))
    }

    @Test fun shellHasStrictCspAndNoRemoteDependencies() {
        val html = formulaShellHtml()
        assertTrue(html.contains("default-src 'none'"))
        assertTrue(html.contains("script-src file:"))
        assertTrue(html.contains("font-src file:"))
        assertFalse(html.contains("http://"))
        assertFalse(html.contains("https://"))
        assertTrue(html.contains("<main></main>"))
        assertTrue(html.contains("katex.min.js"))
        assertTrue(html.contains("mhchem.min.js"))
        assertTrue(html.contains("auto-render.min.js"))
        assertTrue(html.contains("render.js"))
    }

    @Test fun jsCallEscapesQuotesNewlinesAndMarkupSafely() {
        val source = formulaSource("<div class=\"math-line\">$1<2$</div><script>bad(\"x\")</script>\u2028\n\\vec{a}")
        val call = formulaRenderCall(source, 16f, 0x112233, 7)
        assertTrue(call.startsWith("window.renderFormula(\""))
        assertTrue(call.endsWith(",16.0,'112233',7)"))
        assertTrue(call.contains("\\u003cscript\\u003ebad(\\\"x\\\")\\u003c/script\\u003e"))
        assertTrue(call.contains("\\u2028"))
        assertTrue(call.contains("\\\\vec{a}"))
        assertFalse(call.contains("<script>"))
        assertFalse(call.contains("math-line"))
    }
}
