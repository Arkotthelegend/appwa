package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class ClientFeedbackFeaturesTest {
    @Test
    fun computeSquareCropBoundsHandlesCenterZoomAndClamping() {
        // Landscape 1000x500 centered at 1x -> 500x500 starting at x=250
        assertEquals(
            SquareCropBounds(left = 250, top = 0, size = 500),
            computeSquareCropBounds(1000, 500, ProfilePhotoCrop(centerX = 0.5f, centerY = 0.5f, zoom = 1f)),
        )
        // Landscape zoomed 2x at right edge -> clamps cleanly within image bounds
        assertEquals(
            SquareCropBounds(left = 750, top = 250, size = 250),
            computeSquareCropBounds(1000, 500, ProfilePhotoCrop(centerX = 1f, centerY = 1f, zoom = 2f)),
        )
        // Portrait 600x1200 centered at 2x -> 300x300 centered
        assertEquals(
            SquareCropBounds(left = 150, top = 450, size = 300),
            computeSquareCropBounds(600, 1200, ProfilePhotoCrop(centerX = 0.5f, centerY = 0.5f, zoom = 2f)),
        )
        // Rotated 90°: 1000x500 becomes 500x1000 -> centered at 1x is 500x500 starting at y=250
        assertEquals(
            SquareCropBounds(left = 0, top = 250, size = 500),
            computeSquareCropBounds(1000, 500, ProfilePhotoCrop(centerX = 0.5f, centerY = 0.5f, zoom = 1f, rotationDegrees = 90)),
        )
        // Out-of-range zoom and negative center clamp safely
        assertEquals(
            SquareCropBounds(left = 0, top = 0, size = 100),
            computeSquareCropBounds(500, 500, ProfilePhotoCrop(centerX = -0.5f, centerY = -0.5f, zoom = 99f)),
        )
    }

    @Test
    fun cropViewportMetricsPreservesExactAspectRatioForAllOrientations() {
        val cases = listOf(
            Triple(1000f, 1000f, 0),
            Triple(1600f, 900f, 0),
            Triple(900f, 1600f, 0),
            Triple(1200f, 900f, 0),
            Triple(1600f, 900f, 90),
            Triple(900f, 1600f, 270),
        )
        val viewport = 320f
        for ((w, h, rotation) in cases) {
            val metrics = cropViewportMetrics(w, h, rotation, zoom = 1f, viewportPx = viewport)
            val expectedRatio = metrics.orientedWidth / metrics.orientedHeight
            val actualRatio = metrics.displayedWidth / metrics.displayedHeight
            assertEquals("Aspect ratio drifted for ${w}x$h @ $rotation°", expectedRatio, actualRatio, 0.0001f)
            assertTrue(minOf(metrics.displayedWidth, metrics.displayedHeight) >= viewport - 0.01f)
        }
    }

    @Test
    fun applyCropTransformAnchorsZoomClampsPanAndZoom() {
        val viewport = 300f
        val start = CropTransformState(zoom = 1f, offsetX = 0f, offsetY = 0f)
        // Off-center focal zoom near right edge shifts offset left to keep focal point stationary
        val zoomed = applyCropTransform(
            current = start,
            imageWidth = 1000f,
            imageHeight = 1000f,
            viewportPx = viewport,
            zoomFactor = 2f,
            focalX = 250f,
            focalY = 150f,
        )
        assertEquals(2f, zoomed.zoom, 0.001f)
        assertEquals(-100f, zoomed.offsetX, 0.01f)
        assertEquals(0f, zoomed.offsetY, 0.01f)

        // Pan beyond image edge clamps cleanly
        val clampedPan = applyCropTransform(
            current = zoomed,
            imageWidth = 1000f,
            imageHeight = 1000f,
            viewportPx = viewport,
            panX = -10_000f,
            panY = 10_000f,
        )
        assertEquals(-150f, clampedPan.offsetX, 0.01f)
        assertEquals(150f, clampedPan.offsetY, 0.01f)

        // Zoom out-of-range clamps to [1f, 5f]
        assertEquals(1f, applyCropTransform(zoomed, 1000f, 1000f, viewport, zoomFactor = 0.01f).zoom, 0.001f)
        assertEquals(5f, applyCropTransform(zoomed, 1000f, 1000f, viewport, zoomFactor = 100f).zoom, 0.001f)
    }

    @Test
    fun rotateCropTransformClockwiseRotatesOffsetAndClamps() {
        val viewport = 300f
        val landscape = CropTransformState(zoom = 1f, offsetX = 120f, offsetY = 0f, rotationDegrees = 0)
        val rotated = rotateCropTransformClockwise(landscape, imageWidth = 600f, imageHeight = 300f, viewportPx = viewport)
        assertEquals(90, rotated.rotationDegrees)
        assertEquals(0f, rotated.offsetX, 0.01f)
        assertEquals(120f, rotated.offsetY, 0.01f)

        val wrapped = rotateCropTransformClockwise(
            CropTransformState(zoom = 2f, offsetX = 10f, offsetY = -20f, rotationDegrees = 270),
            imageWidth = 600f,
            imageHeight = 300f,
            viewportPx = viewport,
        )
        assertEquals(0, wrapped.rotationDegrees)
        assertEquals(20f, wrapped.offsetX, 0.01f)
        assertEquals(10f, wrapped.offsetY, 0.01f)
    }

    @Test
    fun cropFromTransformRoundTripsToExpectedSquareCropBounds() {
        val viewport = 300f
        // Landscape 1000x500 panned to far left edge -> left=0, top=0, size=500
        val leftMetrics = cropViewportMetrics(1000f, 500f, 0, 1f, viewport)
        val leftState = CropTransformState(zoom = 1f, offsetX = leftMetrics.maxOffsetX, offsetY = 0f)
        assertEquals(
            SquareCropBounds(left = 0, top = 0, size = 500),
            computeSquareCropBounds(1000, 500, cropFromTransform(leftState, 1000f, 500f, viewport)),
        )
        // Far right edge -> left=500, top=0, size=500
        val rightState = CropTransformState(zoom = 1f, offsetX = -leftMetrics.maxOffsetX, offsetY = 0f)
        assertEquals(
            SquareCropBounds(left = 500, top = 0, size = 500),
            computeSquareCropBounds(1000, 500, cropFromTransform(rightState, 1000f, 500f, viewport)),
        )
        // Portrait 500x1000 panned to bottom edge -> left=0, top=500, size=500
        val portraitMetrics = cropViewportMetrics(500f, 1000f, 0, 1f, viewport)
        val bottomState = CropTransformState(zoom = 1f, offsetX = 0f, offsetY = -portraitMetrics.maxOffsetY)
        assertEquals(
            SquareCropBounds(left = 0, top = 500, size = 500),
            computeSquareCropBounds(500, 1000, cropFromTransform(bottomState, 500f, 1000f, viewport)),
        )
        // Rotated 90° landscape 1000x500 zoomed 2x at top edge -> left=125, top=0, size=250
        val rotMetrics = cropViewportMetrics(1000f, 500f, 90, 2f, viewport)
        val rotTopState = CropTransformState(zoom = 2f, offsetX = 0f, offsetY = rotMetrics.maxOffsetY, rotationDegrees = 90)
        assertEquals(
            SquareCropBounds(left = 125, top = 0, size = 250),
            computeSquareCropBounds(1000, 500, cropFromTransform(rotTopState, 1000f, 500f, viewport)),
        )
    }

    @Test
    fun computeProfilePhotoSampleSizeBalancesDetailAndMemory() {
        assertEquals(1, computeProfilePhotoSampleSize(300, 200))
        assertEquals(1, computeProfilePhotoSampleSize(1080, 2400))
        assertEquals(2, computeProfilePhotoSampleSize(4000, 3000))
        assertEquals(4, computeProfilePhotoSampleSize(8000, 6000))
        // Wide panorama keeps short side sharp before capping long side at hard limit
        val panoSample = computeProfilePhotoSampleSize(6000, 1200)
        assertEquals(2, panoSample)
    }

    @Test
    fun normalizeDisplayNameCleansWhitespaceAndControlCharacters() {
        assertEquals("Aung Phyoe", normalizeDisplayName("  Aung\t  Phyoe\n "))
        assertEquals("Kyaw", normalizeDisplayName("\u200BKyaw\u0007"))
        assertEquals(30, DISPLAY_NAME_MAX_LENGTH)
        assertEquals(2, DISPLAY_NAME_MIN_LENGTH)
    }

    @Test
    fun quizTypeLabelShowsInitialLetterOnlyForEnglishFillBlank() {
        val englishByCode = Subject(id = "en1", name = "Grade 12", curriculumSubject = "ENGLISH")
        val englishByName = Subject(id = "en2", name = "English")
        val physics = Subject(id = "ph1", name = "Physics", curriculumSubject = "PHYSICS")
        val myanmar = Subject(id = "my1", name = "Myanmar", curriculumSubject = "MYANMAR")

        assertEquals(R.string.practice_initial_letter, quizTypeLabel("FILL_BLANK", englishByCode))
        assertEquals(R.string.practice_initial_letter, quizTypeLabel("FILL_BLANK", englishByName))
        assertEquals(R.string.practice_blank, quizTypeLabel("FILL_BLANK", physics))
        assertEquals(R.string.practice_blank, quizTypeLabel("FILL_BLANK", myanmar))
        assertEquals(R.string.practice_blank, quizTypeLabel("FILL_BLANK", null))
        assertEquals(R.string.practice_single, quizTypeLabel("SINGLE_CHOICE", englishByCode))
    }

    @Test
    fun pruneStaleCompetitionCapturesRemovesOldFilesAndKeepsRecentOnes() {
        val tempRoot = Files.createTempDirectory("reed-capture-test").toFile()
        try {
            val captureDir = File(tempRoot, "competition_captures").apply { mkdirs() }
            val now = 1_800_000_000_000L
            val maxAge = 24L * 60L * 60L * 1000L
            val oldFile = File(captureDir, "capture_old.jpg").apply {
                writeText("old")
                setLastModified(now - maxAge - 1_000L)
            }
            val recentFile = File(captureDir, "capture_recent.jpg").apply {
                writeText("recent")
                setLastModified(now - 60_000L)
            }
            pruneStaleCompetitionCaptures(tempRoot, maxAgeMs = maxAge, nowMs = now)
            assertFalse(oldFile.exists())
            assertTrue(recentFile.exists())
        } finally {
            tempRoot.deleteRecursively()
        }
    }

    @Test
    fun parseInlineImageIndexAndHumanizeSectionKeyWorkAsExpected() {
        assertEquals(0, parseInlineImageIndex("[image:1]", 3))
        assertEquals(1, parseInlineImageIndex("  [IMAGE:2]  ", 3))
        assertEquals(null, parseInlineImageIndex("[image:0]", 3))
        assertEquals(null, parseInlineImageIndex("[image:4]", 3))
        assertEquals(null, parseInlineImageIndex("See [image:1] below", 3))
        assertEquals("Poems", humanizeSectionKey("poems"))
        assertEquals("Essay And Letter", humanizeSectionKey("essay-and-letter"))
    }

    @Test
    fun hasFormulaDetectsClientMathChapter1Equations() {
        assertTrue(hasFormula("\$i^2=-1\$; if \$x^2=-n\$ \$(n>0)\$ then \$x=\\pm\\sqrt{n}\\,i\$"))
        assertTrue(hasFormula("\$\\bar z=x-yi\$, \$z\\bar z=x^2+y^2\$"))
        assertTrue(hasFormula("Multiplicative inverse \$z^{-1}=1/z\$"))
        assertFalse(hasFormula("Imaginary unit"))
    }
}
