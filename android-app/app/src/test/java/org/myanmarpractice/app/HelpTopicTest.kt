package org.myanmarpractice.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HelpTopicTest {
    @Test fun matchesCommonQuestionsAndSkipsUnrelatedRequests() {
        assertTrue(matchesHelpTopic("How do I LOG IN?", "Account", "Check your email.", "sign in|log in"))
        assertTrue(matchesHelpTopic("အော့ဖ်လိုင်း ဘယ်လိုသုံးရမလဲ", "အကူအညီ", "မေးခွန်း ရယူပါ။", "အော့ဖ်လိုင်း|offline"))
        assertFalse(matchesHelpTopic("Can you predict tomorrow's exam?", "Offline practice", "Download packs.", "offline|download"))
    }
}
