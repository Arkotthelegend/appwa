package org.myanmarpractice.app

import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextInput
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class PaymentReferencesUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun paymentHistoryLabelsStaffFeedbackAndSkipsBlankNotes() {
        val row = PaymentReference("one", "Pro", "1234", "REJECTED", "2026-11-29T01:02:03Z", "Check the reference")
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(PaymentReferenceUi(products = emptyList(), history = listOf(row, row.copy(id = "two", customerFeedback = " "))),
                        "owner", false, false, submit = { _, _ -> }, more = {})
                }
            }
        }
        compose.onNodeWithText("Support reply").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Check the reference").performScrollTo().assertIsDisplayed()
    }

    @Test fun waveUsesItsOwnRecipientAndQuote() {
        var submitted: PaymentReferenceInput? = null
        val product = PaymentProduct("package", "Math Premium", 3000, 3, "kpay-token", waveQuote = "wave-token")
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(PaymentReferenceUi(products = listOf(product), needsRecipient = true,
                        recipient = PaymentRecipient("KPay fixture", "0900000000"),
                        waveRecipient = PaymentRecipient("Wave fixture", "0911111111")),
                        "owner", false, false, submit = { input, _ -> submitted = input }, more = {})
                }
            }
        }
        compose.onNodeWithText("Wave").performScrollTo().performClick()
        compose.onNodeWithText("0911111111").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("0900000000").assertDoesNotExist()
        compose.onNode(hasSetTextAction()).performScrollTo().performTextInput("WAVE1234")
        compose.onNodeWithText("Send for review").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("wave-token", submitted?.quote) }
    }

    @Test fun copyUsesOnlyTheRecipientNumber() {
        val product = PaymentProduct("package", "Math Premium", 3000, 3, "fixture-quote")
        val recipient = PaymentRecipient("Fixture receiver", "0900000000")
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(
                        PaymentReferenceUi(products = listOf(product), recipient = recipient, needsRecipient = true),
                        "owner", false, false,
                        submit = { _, _ -> error("Copying the number must not submit a payment") },
                        more = {},
                    )
                }
            }
        }
        compose.onNodeWithText(recipient.transferIdentifier).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Copy").performScrollTo().performClick()
        compose.runOnIdle {
            val context = InstrumentationRegistry.getInstrumentation().targetContext
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            assertEquals(recipient.transferIdentifier, clipboard.primaryClip?.getItemAt(0)?.text?.toString())
        }
    }

    @Test fun opensOwnedPlanCoverWithoutSelectingThePlan() {
        val monthly = PaymentProduct("month", "Monthly Premium", 3500, 4,
            durationDays = 30, hasImage = true, alreadyPurchased = true)
        val weekly = PaymentProduct("week", "Weekly Premium", 1000, 2, "week-quote", 7)
        val image = Bitmap.createBitmap(30, 60, Bitmap.Config.ARGB_8888)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(
                        PaymentReferenceUi(products = listOf(monthly, weekly)), "owner", false, false,
                        submit = { _, _ -> error("Viewing a cover must not submit a payment") },
                        more = {}, loadCover = { image },
                    )
                }
            }
        }
        val cover = compose.onNode(hasContentDescription("Cover image for Monthly Premium") and hasClickAction())
        cover.performClick()
        val zoomIn = compose.onNodeWithContentDescription("Zoom in")
        val zoomOut = compose.onNodeWithContentDescription("Zoom out")
        zoomOut.assertIsNotEnabled()
        zoomIn.performClick()
        zoomIn.performClick().assertIsNotEnabled()
        zoomOut.assertIsEnabled().performClick()
        zoomIn.assertIsEnabled()
        compose.onNodeWithText("Close").assertIsDisplayed().performClick()
        compose.onNodeWithText("Close").assertDoesNotExist()
        compose.onNodeWithText("Send for review").assertDoesNotExist()
        compose.onNodeWithText(monthly.name).performClick()
        compose.onNodeWithText("Send for review").performScrollTo().assertIsNotEnabled()
    }

    @Test fun purchasedMonthlyPlanCanBeReadButCannotSubmit() {
        val weekly = PaymentProduct("week", "Weekly Premium", 1000, 2, "week-quote", 7)
        val monthly = PaymentProduct("month", "Monthly Premium", 3500, 4, durationDays = 30,
            descriptionEn = "Thirty days of full access.", alreadyPurchased = true)
        val attempts = mutableListOf<PaymentReferenceInput>()
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(PaymentReferenceUi(products = listOf(weekly, monthly),
                        recipient = PaymentRecipient("Fixture receiver", "0900000000"), needsRecipient = true),
                        "owner", false, false, submit = { input, _ -> attempts += input }, more = {})
                }
            }
        }
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(1)
        compose.onNodeWithText(monthly.name).performClick()
        compose.onNodeWithText("Thirty days of full access.").performScrollTo().assertIsDisplayed()
        assertTrue(compose.onAllNodesWithText("You already purchased this plan").fetchSemanticsNodes().isNotEmpty())
        compose.onNodeWithText("Send for review").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithText("0900000000", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Copy").assertDoesNotExist()
        compose.runOnIdle { assertEquals(0, attempts.size) }
    }

    @Test fun selectingAnOfferShowsItsTermsAndUsesItsOwnQuote() {
        val weekly = PaymentProduct("week", "Weekly Premium", 1000, 2, "week-quote", 7, descriptionEn = "Seven days of access.")
        val monthly = PaymentProduct("month", "Monthly Premium", 3500, 4, "month-quote", 30,
            descriptionEn = "Thirty days of full access.")
        val attempts = mutableListOf<PaymentReferenceInput>()
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PaymentReferences(PaymentReferenceUi(products = listOf(weekly, monthly),
                        recipient = PaymentRecipient("Fixture receiver", "0900000000"), needsRecipient = true),
                        "owner", false, false, submit = { input, _ -> attempts += input }, more = {})
                }
            }
        }
        compose.onNodeWithText("Send for review").assertDoesNotExist()
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(1)
        compose.onNodeWithText(monthly.name).performClick()
        compose.onNodeWithText("Thirty days of full access.").performScrollTo().assertIsDisplayed()
        compose.onNode(hasSetTextAction()).performScrollTo().performTextInput("KPay-1234")
        compose.onNodeWithText("Send for review").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals(monthly.id, attempts.single().productId)
            assertEquals(monthly.quote, attempts.single().quote)
        }
    }

    @Test fun submitsTheReferenceAndUpdatesHistoryWithoutReenteringAfterRetry() {
        val product = PaymentProduct("package", "Math Premium", 3000, 3, "fixture-quote")
        val recipient = PaymentRecipient("Fixture receiver", "0900000000")
        var state by mutableStateOf(PaymentReferenceUi(products = listOf(product), recipient = recipient, needsRecipient = true))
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
        compose.onNodeWithText(recipient.transferIdentifier, substring = true).performScrollTo().assertIsDisplayed()
        val send = compose.onNodeWithText("Send for review").performScrollTo().assertIsNotEnabled()
        compose.onNode(hasSetTextAction()).performScrollTo().performTextInput("KPay-1234")
        send.performScrollTo().performClick()
        send.performScrollTo().performClick()
        compose.onNodeWithText("Submitted for review.").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Reference ending 1234", substring = true).performScrollTo().assertIsDisplayed()
        compose.runOnIdle {
            assertEquals(attempts[0], attempts[1])
            assertEquals(product.id, attempts[0].productId)
            assertEquals(product.version, attempts[0].version)
            assertEquals("KPay-1234", attempts[0].claimedReference)
            assertEquals(product.quote, attempts[0].quote)
        }
    }
}
