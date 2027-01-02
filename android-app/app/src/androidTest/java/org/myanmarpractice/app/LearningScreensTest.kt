package org.myanmarpractice.app

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.click
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.time.LocalDate
import java.time.ZoneId

class LearningScreensTest {
    @get:Rule val compose = createComposeRule()
    private val item = LearningItem("q1", 0, Question("r1", "ကိန်းစုံများကို ရွေးပါ",
        listOf(Choice("a", "၂"), Choice("b", "၄")), type = "MULTIPLE_CHOICE"),
        visited = false, marked = false, selectedIds = emptyList(), bookmarked = false, feedback = null)

    @Test fun offlineMathPhysicsAndChemistryRenderAndAllowAnswerTaps() {
        lateinit var root: android.view.View
        val prompt = "Find $\\frac{1}{_____}$ and \\(E=mc^2\\) and $\\ce{2H2 + O2 -> 2H2O}$"
        val choice = item.copy(revision = item.revision.copy(options = listOf(Choice("a", "$\\sqrt{9}$"))))
        var selected = ""
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = true) {
                root = androidx.compose.ui.platform.LocalView.current.rootView
                Column(Modifier.width(300.dp)) {
                    QuestionText(prompt, style = MaterialTheme.typography.titleLarge)
                    AnswerChoices(choice, emptySet(), enabled = true) { selected = it }
                }
            }
        }
        fun views(view: android.view.View): List<FormulaView> = when (view) {
            is FormulaView -> listOf(view)
            is android.view.ViewGroup -> (0 until view.childCount).flatMap { views(view.getChildAt(it)) }
            else -> emptyList()
        }
        val ready = java.util.concurrent.atomic.AtomicBoolean()
        compose.waitUntil(30000) {
            compose.runOnUiThread {
                val list = views(root)
                if (list.size == 2) {
                    list.forEach { check(it.settings.blockNetworkLoads) }
                    list[0].evaluateJavascript(
                        """document.querySelectorAll('.katex').length === 3 &&
                          !document.querySelector('.katex-error') && document.fonts.status === 'loaded' &&
                          Array.from(document.fonts).some(f => f.family.includes('KaTeX') && f.status === 'loaded') &&
                          document.querySelector('main').offsetHeight <= window.innerHeight + 1""",
                    ) { ok ->
                        if (ok == "true") list[1].evaluateJavascript("!!document.querySelector('.katex')") {
                            if (it == "true") ready.set(true)
                        }
                    }
                }
            }
            ready.get()
        }
        compose.onNodeWithTag("choice-a").performTouchInput { click() }
        compose.runOnIdle { assertEquals("a", selected) }
    }

    @Test fun formulaRendererHandlesMatricesMyanmarDisplayMathLongEquationsThemeFallbackAndReuse() {
        lateinit var root: android.view.View
        val complexPrompt = buildString {
            append("မြန်မာစာနှင့် Find \$\\sin^2\\theta + \\cos^2\\theta = 1\$, ")
            append("\$\\sqrt[3]{x^2+y^2}\$, \$\\vec{F}=m\\vec{a}\$, \$\\Delta U\$, ")
            append("and \$\\ce{H2SO4(aq) + 2NaOH(aq) -> Na2SO4(aq) + 2H2O(l)}\$.\n")
            append("\$\$\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} + \\frac{a_1+a_2+a_3+a_4+a_5+a_6+a_7+a_8}{b_1+b_2+b_3+b_4+b_5+b_6}\$\$")
        }
        val shortPrompt = "\$x + 1 = 2\$"
        val malformedPrompt = "Broken \\(\\frac{a}\\) and valid \\(x^2\\)"
        var prompt by mutableStateOf(complexPrompt)
        var dark by mutableStateOf(true)
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar, dark = dark) {
                root = androidx.compose.ui.platform.LocalView.current.rootView
                androidx.compose.material3.Surface(color = MaterialTheme.colorScheme.background) {
                    Box(Modifier.width(260.dp)) {
                        QuestionText(prompt, style = MaterialTheme.typography.titleMedium)
                    }
                }
            }
        }
        fun views(view: android.view.View): List<FormulaView> = when (view) {
            is FormulaView -> listOf(view)
            is android.view.ViewGroup -> (0 until view.childCount).flatMap { views(view.getChildAt(it)) }
            else -> emptyList()
        }
        fun waitFormula(jsPredicate: String, extraCheck: (FormulaView) -> Boolean = { true }) {
            val ready = java.util.concurrent.atomic.AtomicBoolean()
            compose.waitUntil(30000) {
                compose.runOnUiThread {
                    val v = views(root).singleOrNull() ?: return@runOnUiThread
                    check(v.settings.blockNetworkLoads)
                    if (!extraCheck(v)) return@runOnUiThread
                    v.evaluateJavascript(jsPredicate) { ok -> if (ok == "true") ready.set(true) }
                }
                ready.get()
            }
        }
        waitFormula(
            """(() => {
              const main = document.querySelector('main');
              const k = Array.from(document.querySelectorAll('.katex'));
              const fits = k.every(el => el.getBoundingClientRect().width <= main.clientWidth + 2);
              return k.length >= 6 && !document.querySelector('.katex-error') &&
                document.fonts.status === 'loaded' &&
                Array.from(document.fonts).some(f => f.family.includes('KaTeX') && f.status === 'loaded') &&
                fits && main.offsetHeight <= window.innerHeight + 2;
            })()""",
        )
        var tallHeight = 0
        var darkInk = ""
        compose.runOnUiThread {
            val v = views(root).single()
            tallHeight = v.height
            v.evaluateJavascript("getComputedStyle(document.querySelector('main')).color") { darkInk = it }
        }
        compose.waitUntil(5000) { darkInk.isNotEmpty() }

        compose.runOnIdle { dark = false }
        var lightInk = ""
        compose.waitUntil(10000) {
            compose.runOnUiThread {
                views(root).singleOrNull()?.evaluateJavascript("getComputedStyle(document.querySelector('main')).color") {
                    if (it.isNotEmpty() && it != darkInk) lightInk = it
                }
            }
            lightInk.isNotEmpty()
        }

        compose.runOnIdle { prompt = shortPrompt }
        waitFormula(
            "document.querySelectorAll('.katex').length === 1 && !document.querySelector('.katex-error') && document.querySelector('main').textContent.includes('x')",
        ) { v -> v.height in 1 until tallHeight }

        compose.runOnIdle { prompt = malformedPrompt }
        waitFormula(
            "!!document.querySelector('.katex-error') && document.querySelectorAll('.katex').length === 1 && document.querySelector('main').textContent.includes('Broken') && document.querySelector('main').textContent.includes('\\\\frac{a}')",
        )
    }

    @Test fun historyCombinesModeAndTimeAndKeepsOlderPagesReachable() {
        val zone = ZoneId.of("Asia/Yangon")
        val today = LocalDate.now(zone)
        val practiceStart = today.atStartOfDay(zone).toInstant().toString()
        val practice = SessionRecord("p", Mode.PRACTICE, Subject("m", "Algebra"),
            practiceStart, practiceStart, SessionStatus.COMPLETED, 10, 3, 2, 0.2, 45)
        val abandonedPractice = practice.copy(id = "p-active", subject = Subject("bio", "Biology"),
            completedAt = null, status = SessionStatus.ACTIVE, score = null, accuracy = null, durationSeconds = null)
        val exam = abandonedPractice.copy(id = "e", mode = Mode.EXAM, subject = Subject("s", "Geometry"),
            createdAt = today.minusDays(1).atStartOfDay(zone).toInstant().toString())
        var opened = ""
        var loadRequests = 0
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                PracticeHistoryScreen(PracticeState(history = listOf(abandonedPractice, practice, exam), nextHistory = "next"),
                    offline = false, modifier = Modifier.fillMaxSize(), retry = {},
                    openRecord = { opened = it.id }, loadMore = { loadRequests++ })
            }
        }

        compose.onNodeWithText("Biology").assertDoesNotExist()
        compose.onNodeWithText("Algebra").assertIsDisplayed()
        compose.onNode(hasText("Timed exam") and isSelectable()).performClick()
        compose.onNodeWithText("Geometry").assertIsDisplayed().performClick()
        assertEquals("e", opened)
        compose.onNodeWithText("Algebra").assertDoesNotExist()
        compose.onNodeWithText("Today").performClick().assertIsSelected()
        compose.onNodeWithText("Geometry").assertDoesNotExist()
        compose.onNodeWithText("Load older sessions").assertDoesNotExist()
        compose.onNodeWithText("Last 7 days").performScrollTo().performClick()
        compose.onNodeWithText("Geometry").assertIsDisplayed()
        compose.onNodeWithText("Load older sessions").performClick()
        assertEquals(1, loadRequests)
    }

    @Test fun illustratedStudyMenuOpensEachLabeledDestination() {
        val opened = mutableListOf<String>()
        val dark = mutableStateOf(true)
        val labels = listOf("Review wrong answers", "Bookmarked questions", "Your progress",
            "History", "Offline library", "Ranked competitions")
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = dark.value) {
                PracticeBackdrop {
                    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
                        ScreenColumn(Modifier.weight(1f)) {
                            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
                                StudyMenu(true, { opened += if (it) "review" else "bookmarks" },
                                    { opened += "progress" }, { opened += "history" },
                                    { opened += "library" }, { opened += "competitions" })
                            }
                        }
                        HomeNavigation(HomeTab.Study) {}
                    }
                }
            }
        }
        capturePreview("dark-study-tools.png")
        compose.runOnIdle { dark.value = false }
        capturePreview("light-study-tools.png")
        labels.forEach { compose.onNodeWithText(it).performScrollTo().assertIsDisplayed().performClick() }
        compose.runOnIdle {
            assertEquals(listOf("review", "bookmarks", "progress", "history", "library", "competitions"), opened)
        }
    }

    @Test fun longNameLeavesRoomForRatingAndThemeOnNarrowScreens() {
        val name = "သီရိမင်္ဂလာ A very long display name for a narrow screen"
        val state = PracticeState(screen = Screen.Home, account = Account("id", name))
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.width(320.dp)) {
                    PracticeHeader(state.copy(competitive = state.competitive.copy(
                        profile = CompetitiveProfile(null, 1570, 1, null, emptyList(), emptyList()))),
                        {}, {}, {}, {})
                }
            }
        }
        val text = compose.onNodeWithText(name).assertIsDisplayed().fetchSemanticsNode().boundsInRoot
        val elo = compose.onNodeWithText("1570").assertIsDisplayed().fetchSemanticsNode().boundsInRoot
        val theme = compose.onNodeWithContentDescription("Dark mode").assertIsDisplayed().fetchSemanticsNode().boundsInRoot
        assertEquals(true, text.right <= elo.left && elo.right <= theme.left)
    }

    @Test fun todayKeepsThePracticeActionAvailableWhenTheThemeChanges() {
        val modes = mutableListOf<Mode>()
        var profileOpened = false
        var dailyOpened = false
        val state = PracticeState(summary = LearningSummary(
            answered = 12, correct = 9, incorrect = 3, uniqueQuestions = 12,
            lastPracticedAt = null, accuracy = .75, completedSessions = 2,
            todayAnswered = 6, dailyGoal = 10, studyStreak = 3,
        ))
        compose.setContent {
            var dark by remember { mutableStateOf(true) }
            PracticeTheme(AppLanguage.English, dark = dark) {
                PracticeBackdrop {
                    CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
                        Column(Modifier.fillMaxSize().safeDrawingPadding()) {
                            PracticeHeader(state.copy(screen = Screen.Home, account = Account("id", "Su"),
                                competitive = state.competitive.copy(profile = CompetitiveProfile(null, 1234, 1, null, emptyList(), emptyList()))),
                                { dark = !dark }, { profileOpened = true }, {}, {})
                            ScreenColumn(Modifier.weight(1f)) {
                                TodayPracticeActions(state, { modes.add(it) }, {}, {}) {
                                    DailyExamTodayCard(state, { dailyOpened = true }, {}, {})
                                }
                            }
                            HomeNavigation(HomeTab.Today) {}
                        }
                    }
                }
            }
        }

        val toggle = compose.onNodeWithContentDescription("Dark mode").assertIsOn()
        compose.onNodeWithText("Daily Exam").assertIsDisplayed().performClick()
        compose.runOnIdle { assertEquals(true, dailyOpened) }
        compose.onNodeWithText("Su").assertIsDisplayed()
        compose.onNodeWithText("1234").assertIsDisplayed()
        compose.onNodeWithContentDescription("Profile").performClick()
        compose.onNodeWithText("G10").assertDoesNotExist()
        capturePreview("dark-today.png")
        compose.onNodeWithText("Start practice").assertDoesNotExist()
        val todayBounds = compose.onNodeWithText("Today’s practice").performScrollTo().fetchSemanticsNode().boundsInRoot
        val chooseBounds = compose.onNodeWithText("Choose a subject").performScrollTo().fetchSemanticsNode().boundsInRoot
        assertEquals(true, todayBounds.bottom <= chooseBounds.top)
        compose.onNodeWithText("View daily statistics").performScrollTo().performClick()
        compose.onNodeWithText("6 questions answered").assertIsDisplayed()
        compose.onNodeWithText("Close").performClick()
        compose.onNodeWithText("Choose a subject").performScrollTo().performClick()
        toggle.performClick().assertIsOff()
        capturePreview("light-today.png")
        compose.onNodeWithText("Timed exam").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals(true, profileOpened)
            assertEquals(listOf(Mode.PRACTICE, Mode.EXAM), modes)
        }
    }

    @Test fun subjectCardsShareRowsAndOpenTheTappedSubject() {
        val subjects = listOf(Subject("1", "Mathematics"), Subject("2", "Chemistry"), Subject("3", "English"))
        var opened: Subject? = null
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                SubjectGrid(subjects, enabled = true, onSubject = { opened = it })
            }
        }
        val first = compose.onNodeWithText("Mathematics").fetchSemanticsNode().boundsInRoot
        val second = compose.onNodeWithText("Chemistry").fetchSemanticsNode().boundsInRoot
        val third = compose.onNodeWithText("English").fetchSemanticsNode().boundsInRoot
        assertEquals(first.top, second.top)
        assertTrue(third.top > first.top)
        compose.onNodeWithText("Chemistry").performClick()
        compose.runOnIdle { assertEquals(subjects[1], opened) }
        capturePreview("subject-grid.png")
    }

    @Test fun chapterPracticeOffersOnlySectionsForTheSelectedType() {
        val topic = Subject("chapter", "Chapter 1", practiceOptions = listOf(
            PracticeOption("SINGLE_CHOICE", listOf("1.1", "1.2")),
            PracticeOption("TRUE_FALSE", listOf("1.3")),
        ))
        val choices = mutableListOf<String?>()
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                var setup by remember { mutableStateOf(Setup(Mode.PRACTICE, Subject("subject", "Physics"))) }
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    PracticeSteps(PracticeState(setup = setup, topics = listOf(topic)), {},
                        { setup = setup.chapter(it) }, { setup = setup.copy(quizType = it) }, { choices.add(it) })
                }
            }
        }
        compose.onNodeWithText("Chapter 1").performClick()
        compose.onNodeWithText("Fill in the Blank").assertDoesNotExist()
        compose.onNodeWithText("True / False").assertIsDisplayed()
        compose.onNodeWithText("Multiple Choice (MCQ)").performClick()
        compose.onNodeWithText("1.3").assertDoesNotExist()
        compose.onNodeWithText("1.1").performScrollTo().performClick()
        compose.onNodeWithText("1.2").performScrollTo().performClick()
        compose.onNodeWithText("Whole chapter").performScrollTo().performClick()
        compose.runOnIdle { assertEquals(listOf("1.1", "1.2", null), choices) }
    }

    @Test fun chapterSelectionSummarizesTheScopeAndKeepsContinueVisibleWhenScrolling() {
        val chapters = listOf("Sets and functions", "Polynomials", "Linear equations", "Geometry",
            "Trigonometry", "Probability", "Statistics", "Sequences and series").mapIndexed { index, name ->
            Subject(index.toString(), name)
        }
        var continuedWith: Set<String>? = null
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                var selected by remember { mutableStateOf(emptySet<String>()) }
                val state = PracticeState(setup = Setup(Mode.EXAM, Subject("math", "Grade 10 Mathematics"), selected),
                    topics = chapters)
                Column(Modifier.width(360.dp).height(540.dp).background(MaterialTheme.colorScheme.background)) {
                    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        TopicSelection(state) { id -> selected = if (id in selected) selected - id else selected + id }
                    }
                    ChapterSelectionFooter(selected.size, enabled = true) { continuedWith = selected }
                }
            }
        }

        compose.onNodeWithText("Choose chapters").assertIsDisplayed()
        compose.onNodeWithText("Grade 10 Mathematics").assertIsDisplayed()
        compose.onNodeWithText("All chapters").assertIsDisplayed()
        compose.onNodeWithText("Sets and functions").assertIsOff().performClick().assertIsOn()
        compose.onNodeWithText("1 chapter selected").assertIsDisplayed()
        capturePreview("chapter-selection.png")
        compose.onNodeWithText("Sequences and series").performScrollTo().assertIsOff().performClick().assertIsOn()
        compose.onNodeWithText("2 chapters selected").assertIsDisplayed()
        compose.onNodeWithText("Continue").assertIsDisplayed().performClick()
        compose.runOnIdle { assertEquals(setOf("0", "7"), continuedWith) }
    }

    @Test fun lockedChapterOffersUpgradeWithoutSelectingIt() {
        var upgrade: String? = null
        var selected: String? = null
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                Column {
                    val state = PracticeState(topics = listOf(
                        Subject("first", "Chapter 1", chapterNumber = 1),
                        Subject("second", "Chapter 2", chapterNumber = 2, locked = true),
                    ))
                    TopicSelection(state, upgradeChapter = { upgrade = it }) { selected = it }
                }
            }
        }
        compose.onNodeWithText("Chapter 2").performClick()
        compose.onNodeWithText("Upgrade to Premium").assertIsDisplayed().performClick()
        compose.runOnIdle {
            assertEquals("second", upgrade)
            assertEquals(null, selected)
        }
        compose.onNodeWithText("Chapter 1").performClick()
        compose.runOnIdle { assertEquals("first", selected) }
    }

    @Test fun multipleChoiceRowsAreAccessibleAndToggleIndependently() {
        compose.setContent {
            var selected by remember { mutableStateOf(emptySet<String>()) }
            PracticeTheme(AppLanguage.Myanmar) { AnswerChoices(item, selected, true) { selected = item.select(it, selected) } }
        }
        compose.onNodeWithText("၂").assertExists()
        compose.onNodeWithTag("choice-a").performClick().assertIsOn()
        compose.onNodeWithTag("choice-b").performClick().assertIsOn()
        compose.onNodeWithTag("choice-a").performClick().assertIsOff()
        compose.onNodeWithTag("choice-b").assertIsOn()
    }

    @Test fun practiceActionStaysVisibleAndAdvancesAfterGrading() {
        val question = item.copy(revision = item.revision.copy(
            prompt = "Which of these numbers are even?",
            options = listOf(Choice("a", "2"), Choice("b", "3"), Choice("c", "4")),
        ))
        val session = LearningSession(
            id = "practice", mode = Mode.PRACTICE, subject = Subject("math", "Mathematics"),
            createdAt = "", deadline = null, serverNow = "", status = SessionStatus.ACTIVE,
            items = listOf(question), result = null,
        )
        val run = mutableStateOf(LearningRun(session))
        var advanced = false
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                PracticeBackdrop {
                    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
                        val current = run.value
                        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            StudyBanner(primary = true, illustration = R.drawable.reed_3d_books) { Title("Mathematics") }
                            StudyPanel {
                                Text(current.item.revision.prompt, style = MaterialTheme.typography.titleLarge)
                            }
                            AnswerChoices(current.item, current.draft, current.item.feedback == null) {
                                run.value = current.copy(draft = current.item.select(it, current.draft))
                            }
                        }
                        PracticeQuestionAction(current, busy = false, save = {
                            val feedback = Feedback(true, listOf("a", "c"), "Even numbers are divisible by two.", null)
                            val graded = question.copy(selectedIds = current.draft.toList(), feedback = feedback)
                            run.value = current.copy(session = session.copy(items = listOf(graded)))
                        }, next = { advanced = true })
                    }
                }
            }
        }
        compose.onNodeWithText("Save answer").assertIsDisplayed().assertIsNotEnabled()
        compose.onNodeWithTag("choice-a").performClick()
        compose.onNodeWithTag("choice-c").performClick()
        compose.onNodeWithText("Save answer").assertIsDisplayed().performClick()
        compose.onNodeWithText("View result").assertIsDisplayed()
        capturePreview("reed-practice.png")
        compose.onNodeWithText("View result").performClick()
        compose.runOnIdle { assertEquals(true, advanced) }
    }

    @Test fun paletteAnnouncesMarkStatusAndJumpsToQuestion() {
        val marked = item.copy(id = "q2", position = 1, visited = true, marked = true, selectedIds = listOf("a"))
        compose.setContent {
            var current by remember { mutableStateOf(0) }
            PracticeTheme(AppLanguage.Myanmar) { PaletteGrid(listOf(item, marked), current, true) { current = it } }
        }
        compose.onNodeWithContentDescription("မေးခွန်း 2၊ ဖြေပြီး၊ ပြန်စစ်ရန်").assertExists()
        compose.onNodeWithTag("palette-1").performClick().assertIsSelected()
    }

    @Test fun examHeaderKeepsTimerAndQuestionListReachableAtLargeTextSize() {
        val countdown = mutableStateOf<Long?>(65)
        var paletteOpened = false
        val run = LearningRun(LearningSession(
            id = "exam", mode = Mode.EXAM, subject = Subject("math", "Mathematics"),
            createdAt = "", deadline = null, serverNow = "", status = SessionStatus.ACTIVE,
            items = listOf(item.copy(selectedIds = listOf("a"))), result = null,
        ))
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = true) {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, 1.6f)) {
                    Box(Modifier.width(320.dp)) {
                        ExamQuestionHeader(run, countdown, enabled = true, insideScroll = true) { paletteOpened = true }
                    }
                }
            }
        }
        compose.onNodeWithContentDescription("Time remaining 01:05").assertIsDisplayed()
        compose.onNodeWithText("Answered: 1").assertIsDisplayed()
        compose.runOnIdle { countdown.value = 59 }
        compose.onNodeWithContentDescription("Time remaining 00:59").assertIsDisplayed()
        compose.onNodeWithText("Question list").assertIsDisplayed().performClick()
        compose.runOnIdle { assertEquals(true, paletteOpened) }
    }

    @Test fun resultSeparatesCorrectWrongAndUnanswered() {
        compose.setContent {
            PracticeTheme(AppLanguage.Myanmar) {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, 1.3f)) {
                    Box(Modifier.width(320.dp)) { ResultSummary(LearningResult(5, 3, 2, 1, 2, 0.4, 60, 2)) }
                }
            }
        }
        compose.onNodeWithText("2 / 5").assertExists()
        compose.onNode(hasText("မှန်") and hasText("2")).assertIsDisplayed()
        compose.onNode(hasText("မှား") and hasText("1")).assertIsDisplayed()
        compose.onNode(hasText("မဖြေ") and hasText("2")).assertIsDisplayed()
    }

    @Test fun changingLanguageUpdatesResultLabels() {
        val language = mutableStateOf(AppLanguage.Myanmar)
        compose.setContent {
            PracticeTheme(language.value) { ResultSummary(LearningResult(5, 3, 2, 1, 2, 0.4, 60, 2)) }
        }
        compose.onNode(hasText("မှန်") and hasText("2")).assertExists()
        compose.runOnIdle { language.value = AppLanguage.English }
        compose.onNode(hasText("Correct") and hasText("2")).assertExists()
        compose.onNode(hasText("Incorrect") and hasText("1")).assertExists()
        compose.onNode(hasText("Unanswered") and hasText("2")).assertExists()
    }

    @Test fun offlineResultUpdatesSyncStatusAndOffersHelpForConflicts() {
        val status = mutableStateOf(OfflineResultSyncStatus.WAITING)
        var helpOpened = false
        var retryStarted = false
        val session = LearningSession(
            id = "offline", mode = Mode.PRACTICE, subject = Subject("math", "Mathematics"),
            createdAt = "", deadline = null, serverNow = "", status = SessionStatus.COMPLETED,
            items = listOf(item), result = LearningResult(1, 0, 0, 0, 1, 0.0, 60, 0), retryQuestionCount = 1,
        )
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                PracticeBackdrop {
                    Column(Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        DetailedResult(session, busy = false, offline = true, onPracticeMore = {}, onHome = {},
                            syncStatus = status.value, onSyncHelp = { helpOpened = true },
                            onRetryMissed = { retryStarted = true }) { _, _ -> null }
                    }
                }
            }
        }

        compose.onNodeWithText("Saved on this phone · Waiting to sync").assertIsDisplayed()
        compose.onNodeWithText("Retry 1 missed question").assertIsDisplayed().performClick()
        compose.runOnIdle { assertEquals(true, retryStarted) }
        compose.onNodeWithText("Help").assertDoesNotExist()
        compose.runOnIdle { status.value = OfflineResultSyncStatus.NEEDS_REVIEW }
        compose.onNodeWithText("Saved on this phone · Sync needs review").assertIsDisplayed()
        compose.onNodeWithText("Help").performClick()
        compose.runOnIdle {
            assertEquals(true, helpOpened)
            status.value = OfflineResultSyncStatus.SYNCED
        }
        compose.onNodeWithText("Synced to your account").assertIsDisplayed()
        compose.onNodeWithText("Help").assertDoesNotExist()
        capturePreview("reed-result.png")
    }

    private fun capturePreview(name: String) {
        if (InstrumentationRegistry.getArguments().getString("reedPreview") != "true") return
        compose.waitForIdle()
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val bitmap = compose.onRoot().captureToImage().asAndroidBitmap()
        try {
            File(instrumentation.targetContext.cacheDir, name).outputStream().use {
                check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
            }
        } finally {
            bitmap.recycle()
        }
    }

    @Test fun practiceResultSeparatesSummaryAndBrowsesMissedQuestionsOneAtATime() {
        val correct = item.copy(
            revision = item.revision.copy(prompt = "Correct question"),
            feedback = Feedback(true, listOf("a"), "", null),
        )
        val wrong = correct.copy(
            id = "q2", position = 1,
            revision = item.revision.copy(prompt = "Incorrect question"),
            feedback = Feedback(false, listOf("a"), "Answer explanation", null),
        )
        val unanswered = item.copy(id = "q3", position = 2, revision = item.revision.copy(prompt = "Unanswered question"))
        val session = LearningSession(
            id = "completed", mode = Mode.PRACTICE, subject = Subject("math", "Mathematics"),
            createdAt = "", deadline = null, serverNow = "", status = SessionStatus.COMPLETED,
            items = listOf(correct, wrong, unanswered), result = LearningResult(3, 2, 1, 1, 1, 0.5, 60, 1),
        )
        compose.setContent {
            PracticeTheme(AppLanguage.English, dark = false) {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, 1f)) {
                    LearnerSections(Modifier.width(360.dp).height(540.dp), labels = ResultSections) { section ->
                        DetailedResult(session, busy = false, offline = false, onPracticeMore = {}, onHome = {},
                            section = section) { _, _ -> null }
                    }
                }
            }
        }

        val review = compose.onNodeWithText("Show questions to practice again")
        review.assertDoesNotExist()
        compose.onNodeWithText("Retry", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Questions").performClick().assertIsSelected()
        val correctQuestion = compose.onNodeWithText("1. Correct question")
        review.assertIsDisplayed().assertIsOff()
        correctQuestion.assertExists()
        review.performClick().assertIsOn()
        correctQuestion.assertDoesNotExist()
        compose.onNodeWithText("2. Incorrect question").assertExists()
        compose.onNodeWithText("3. Unanswered question").assertDoesNotExist()
        capturePreview("reed-question-review.png")
        compose.onNodeWithText("Answer explanation").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Questions").assertIsDisplayed()
        compose.onNodeWithText("Summary").performClick().assertIsSelected()
        review.assertDoesNotExist()
        compose.onNodeWithText("Questions").performClick().assertIsSelected()
        review.performScrollTo().assertIsOn()
        compose.onNodeWithText("2. Incorrect question").assertExists()
        compose.onNodeWithText("Next question").performScrollTo().performClick()
        compose.onNodeWithText("3. Unanswered question").assertExists()
        review.performScrollTo().performClick().assertIsOff()
        compose.onNodeWithText("Previous question").performScrollTo().performClick()
        compose.onNodeWithText("Previous question").performScrollTo().performClick()
        correctQuestion.assertExists()
    }

    @Test fun recentPracticeKeepsResultsAndNavigationReadableAtLargeTextSize() {
        val subject = Subject("math", "Mathematics and quantitative reasoning")
        val completed = SessionRecord("finished", Mode.PRACTICE, subject, "2026-11-15T12:10:00Z", "2026-11-15T12:11:00Z",
            SessionStatus.COMPLETED, 5, 5, 4, 0.8, 60)
        val active = completed.copy(id = "active", subject = Subject("science", "General science"), mode = Mode.EXAM,
            completedAt = null, status = SessionStatus.ACTIVE, answered = 2, score = null, accuracy = null, durationSeconds = null)
        var destination: String? = null

        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                val displayDensity = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(displayDensity.density, 1.3f)) {
                    Box(Modifier.width(320.dp)) {
                        RecentPractice(listOf(completed, active), enabled = true, showEmpty = false,
                            openRecord = { destination = it.id }, openHistory = { destination = "history" })
                    }
                }
            }
        }

        compose.onNodeWithContentDescription("Score 4 out of 5", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("Answered 2/5", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("80%", substring = true).assertDoesNotExist()
        compose.onNodeWithText(subject.name).performClick()
        assertEquals("finished", destination)
        compose.onNodeWithText("View all").performClick()
        assertEquals("history", destination)
    }

    @Test fun progressHasAnEmptyStateAndSupportsRetryAfterAnError() {
        compose.setContent {
            var failed by remember { mutableStateOf(true) }
            PracticeTheme(AppLanguage.Myanmar) {
                Column {
                    if (failed) LearningStatus(PracticeState(error = R.string.connection_error, offline = true, canRetry = true)) {
                        failed = false
                    } else ProgressSummary(LearningSummary(0, 0, 0, 0, null, 0.0, 0, 0, 10, 0))
                }
            }
        }
        compose.onNodeWithText("အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်ကြိုးစားပါ။").assertExists()
        compose.onNodeWithText("ပြန်ကြိုးစားရန်").performClick()
        compose.onNodeWithText("မေးခွန်းများ စဖြေပြီးပါက ဤနေရာတွင် တိုးတက်ချက် ပေါ်လာပါမည်။").assertExists()
    }

    @Test fun findPacksSeparatesSubjectsAndChaptersAndOpensLaterPages() {
        val chapters = (1..7).map { PackCatalogItem("t.$it.0.v2", "math", "Mathematics",
            "$it", "Chapter $it", 5, 1, 1, curriculumSubject = "MATHEMATICS") }
        val whole = chapters.first().copy(id = "s.math.0.v2", topicId = null, topicName = null, count = 35)
        val other = listOf("Myanmar", "English", "Chemistry", "Physics").map {
            PackCatalogItem("s.$it.0.v2", it, it, null, null, 15, 1, 1, curriculumSubject = it.uppercase())
        }
        var opened = ""
        var queued = emptyList<PackCatalogItem>()
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                ScreenColumn(Modifier.fillMaxSize().safeDrawingPadding()) {
                    PackBrowser(OfflineUi(catalog = chapters + whole + other, catalogLoaded = true),
                        false, false, {}, { opened = it }, { queued = it })
                }
            }
        }
        capturePreview("find-subjects.png")
        compose.onNodeWithText("Mathematics").performScrollTo().performClick()
        compose.onNodeWithText("Chapter 6").assertDoesNotExist()
        capturePreview("find-chapters.png")
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Chapter 7").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("t.7.0.v2", opened) }
        compose.onNodeWithText("Subject packs").performClick()
        compose.onNodeWithText("Chapter 7").assertDoesNotExist()
        compose.onNodeWithText("Questions · 35").performClick()
        compose.runOnIdle { assertEquals(whole.id, opened) }
        compose.onNode(androidx.compose.ui.test.hasSetTextAction()).performTextInput("ter 6")
        compose.onNodeWithText("Chapter 6").assertIsDisplayed()
        compose.onNodeWithText("Chapter 1").assertDoesNotExist()
        compose.onNodeWithText("Download all").performScrollTo().performClick()
        compose.onNodeWithText("Cancel").performClick()
        compose.runOnIdle { assertEquals(emptyList<PackCatalogItem>(), queued) }
        compose.onNodeWithText("Download all").performClick()
        compose.onNodeWithText("Download").performClick()
        compose.runOnIdle { assertEquals(chapters, queued) }
    }

    @Test fun savedPacksBrowseBySubjectAndChapterWithoutNetwork() {
        val chapters = (1..7).map { OfflinePack("me", "t.$it.0.v2", "math", "Mathematics",
            "Chapter $it", "version", "cursor", 15, 2048, 1000) }
        val whole = chapters.first().copy(id = "s.math.1.v2", topicName = null)
        var opened = ""
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                ScreenColumn(Modifier.fillMaxSize().safeDrawingPadding()) {
                    DownloadedDirectory(chapters + whole, emptyList(), true, { opened = it.id }, {}, {})
                }
            }
        }
        compose.onNodeWithText("Mathematics").performClick()
        compose.onNodeWithText("Chapter 7").assertDoesNotExist()
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Chapter 7").performClick()
        compose.onNodeWithText("Practice").performScrollTo().performClick()
        compose.runOnIdle { assertEquals(chapters.last().id, opened) }
        capturePreview("saved-chapters.png")
        compose.onNodeWithText("Subject packs").performScrollTo().performClick()
        compose.onNodeWithText("Chapter 7").assertDoesNotExist()
        compose.onNodeWithText("Part 2", substring = true).performClick()
        compose.onNodeWithText("Practice").performScrollTo().performClick()
        compose.runOnIdle { assertEquals(whole.id, opened) }
    }

    @Test fun premiumCardOpensPlansAndBadgeTracksMembership() {
        val member = mutableStateOf(false)
        compose.setContent {
            PracticeTheme(AppLanguage.English) {
                Column(Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())) {
                    val access = if (member.value) AccountAccess("PREMIUM", "2026-12-16T00:00:00Z", true, emptyList()) else null
                    LearnerProfileCard(PracticeState(account = Account("learner", "May Thida"), access = access),
                        choosePhoto = {}, removePhoto = {}, retryPhoto = {})
                    if (!member.value) BuyPremiumCard(true) { member.value = true }
                }
            }
        }
        compose.onNodeWithText("Premium member").assertDoesNotExist()
        compose.onNodeWithText("Buy Premium").performScrollTo().assertIsDisplayed()
        capturePreview("buy-premium.png")
        compose.onNodeWithText("Buy Premium").performClick()
        compose.onNodeWithText("Premium member").performScrollTo().assertIsDisplayed()
        capturePreview("premium-member.png")
    }

    @Test fun learnerProfileShowsRealStatsInBothLanguagesAtLargeTextSize() {
        val language = mutableStateOf(AppLanguage.Myanmar)
        val summary = LearningSummary(120, 96, 24, 90, null, 0.8, 14, 6, 10, 3)
        compose.setContent {
            PracticeTheme(language.value) {
                val density = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(density.density, 1.3f)) {
                    Column(Modifier.width(320.dp).verticalScroll(rememberScrollState())) {
                        LearnerProfileCard(PracticeState(account = Account("learner", "မေသီတာ"), summary = summary),
                            choosePhoto = {}, removePhoto = {}, retryPhoto = {})
                        ProfileDailyProgress(summary)
                    }
                }
            }
        }

        compose.onNodeWithText("မေသီတာ").assertIsDisplayed()
        compose.onNode(hasText("ဖြေဆိုခဲ့သော မေးခွန်းများ") and hasText("120")).performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("ပြီးဆုံးခဲ့သော လေ့ကျင့်မှုများ") and hasText("14")).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("6 / 10 မေးခွန်း").performScrollTo().assertIsDisplayed()

        compose.runOnIdle { language.value = AppLanguage.English }
        compose.onNode(hasText("Accuracy") and hasText("80%")).performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("Streak (days)") and hasText("3")).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("6 / 10 questions").performScrollTo().assertIsDisplayed()
    }

    @Test fun burmeseHistoryAndHomeNavigationWorkAtLargeTextSize() {
        val subject = Subject("math", "သင်္ချာနှင့် ကိန်းဂဏန်းဆိုင်ရာ ကျိုးကြောင်းဆင်ခြင်မှု")
        val record = SessionRecord("finished", Mode.PRACTICE, subject, "2026-11-15T12:10:00Z",
            "2026-11-15T12:11:00Z", SessionStatus.COMPLETED, 5, 5, 4, 0.8, 60)
        var opened: String? = null
        compose.setContent {
            var tab by remember { mutableStateOf(HomeTab.Today) }
            PracticeTheme(AppLanguage.Myanmar) {
                val displayDensity = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(displayDensity.density, 1.3f)) {
                    Box(Modifier.width(320.dp)) {
                        PracticeBackdrop {
                            Column {
                                RecentPractice(listOf(record), enabled = true, showEmpty = false,
                                    openRecord = { opened = it.id }, openHistory = {})
                                HomeNavigation(tab) { tab = it }
                            }
                        }
                    }
                }
            }
        }
        compose.onNodeWithText(subject.name, useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("ရမှတ် 4 မှတ်၊ စုစုပေါင်း 5 မှတ်", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("လေ့လာရန်").performClick().assertIsSelected()
        compose.onNodeWithText("အကောင့်").performClick().assertIsSelected()
        compose.onNodeWithText(subject.name).performClick()
        assertEquals("finished", opened)
    }
}
