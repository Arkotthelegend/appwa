package org.myanmarpractice.app

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class PaymentReferencesUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun submitsTheReferenceAndUpdatesHistoryWithoutReenteringAfterRetry() {
        val product = PaymentProduct("package", "Math Premium", 3000, 3)
        var state by mutableStateOf(PaymentReferenceUi(products = listOf(product)))
        val attempts = mutableListOf<PaymentReferenceInput>()
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(state, "owner", false, false, submit = { input, sent ->
                        attempts += input
                        if (attempts.size == 2) {
                            state = state.copy(history = listOf(PaymentReference(
                                "payment", product.name, "1234", "SUBMITTED", "2026-11-29T01:02:03Z", null,
                            )))
                            sent()
                        }
                    }, more = {})
                }
            }
        }
        val send = compose.onNodeWithText("Send for review").performScrollTo().assertIsNotEnabled()
        compose.onNode(hasSetTextAction()).performScrollTo().performTextInput("KPay-1234")
        send.performScrollTo().performClick()
        send.performScrollTo().performClick()
        compose.onNodeWithText("Payment submitted.", substring = true).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Reference ending 1234", substring = true).performScrollTo().assertIsDisplayed()
        compose.runOnIdle {
            assertEquals(attempts[0], attempts[1])
            assertEquals(product.id, attempts[0].productId)
            assertEquals(product.version, attempts[0].version)
            assertEquals("KPay-1234", attempts[0].claimedReference)
        }
    }
}
