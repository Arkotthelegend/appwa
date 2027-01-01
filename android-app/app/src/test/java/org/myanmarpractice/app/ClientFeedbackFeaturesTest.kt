package org.myanmarpractice.app

import org.junit.Assert.assertEquals
import org.junit.Test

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
        // Out-of-range zoom and negative center clamp safely
        assertEquals(
            SquareCropBounds(left = 0, top = 0, size = 100),
            computeSquareCropBounds(500, 500, ProfilePhotoCrop(centerX = -0.5f, centerY = -0.5f, zoom = 99f)),
        )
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
}
