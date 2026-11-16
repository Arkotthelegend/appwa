package org.myanmarpractice.app

import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelected
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class SelectionControlsTest {
    @get:Rule val compose = createComposeRule()

    @Test fun dropdownSelectsAnOptionAndCanReturnToAll() {
        val selection = mutableStateOf<String?>(null)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                OptionDropdown("Subject", listOf(null, "Mathematics", "History"), { it == selection.value },
                    { it ?: "All" }, modifier = Modifier.testTag("subject-picker")) { selection.value = it }
            }
        }
        val picker = compose.onNodeWithTag("subject-picker")
        picker.assertTextContains("All").performClick()
        compose.onNode(hasText("All") and isSelected()).assertExists()
        compose.onNodeWithText("Mathematics").performClick()
        picker.assertTextContains("Mathematics").performClick()
        compose.onNodeWithText("All").performClick()
        picker.assertTextContains("All")
        compose.runOnIdle { assertEquals(null, selection.value) }
    }

    @Test fun wheelSnapsAndOnlyAppliesAConfirmedValue() {
        val selection = mutableIntStateOf(10)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                NumberWheelPicker("Number of questions", PracticeQuestionCounts, selection.intValue,
                    modifier = Modifier.testTag("question-count-picker")) { selection.intValue = it }
            }
        }
        val picker = compose.onNodeWithTag("question-count-picker")
        val wheel = compose.onNodeWithTag("number-wheel")
        picker.performClick()
        compose.onNode(hasText("10") and isSelected()).assertExists()
        wheel.performTouchInput { swipeUp(startY = centerY + height / 7f, endY = centerY - height / 7f, durationMillis = 450) }
        compose.onNode(hasText("20") and isSelected()).assertExists()
        compose.onNodeWithText("Close").performClick()
        picker.assertTextContains("10").performClick()
        wheel.performScrollToIndex(0)
        compose.onNode(hasText("1") and isSelected()).assertExists()
        compose.onNodeWithText("Confirm").performClick()
        picker.assertTextContains("1")
        compose.runOnIdle { assertEquals(1, selection.intValue) }
    }

    @Test fun switchRowTogglesFromItsLabelAndExposesDisabledState() {
        val selected = mutableStateOf(false)
        val enabled = mutableStateOf(true)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                SwitchRow("Wi-Fi only", selected.value, enabled.value, Modifier.testTag("wifi-only")) {
                    selected.value = it
                }
            }
        }
        val row = compose.onNodeWithTag("wifi-only")
        row.assertIsOff()
        compose.onNodeWithText("Wi-Fi only").performClick()
        row.assertIsOn()
        compose.runOnIdle { enabled.value = false }
        row.assertIsNotEnabled().assertIsOn()
    }
}
