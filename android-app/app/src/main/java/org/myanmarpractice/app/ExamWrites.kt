package org.myanmarpractice.app

import android.content.Context
import com.google.gson.Gson
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import java.io.IOException

data class ExpectedAnswer(val itemId: String, val optionIds: List<String>)
data class ExamSubmission(
    val expectedAnswers: List<ExpectedAnswer>? = null,
    val answers: List<ExpectedAnswer>? = null,
)

private data class StoredDailyExamDraft(
    val sessionId: String,
    val selections: Map<String, List<String>> = emptyMap(),
    val marked: Set<String> = emptySet(),
)

internal class DailyExamDraftStore(
    private val readRaw: () -> String? = { null },
    private val writeRaw: (String?) -> Unit = {},
    private val gson: Gson = Gson(),
) {
    private var activeSessionId: String? = null
    private val selections = mutableMapOf<String, List<String>>()
    private val marked = mutableSetOf<String>()
    private var loaded = false

    private fun ensureLoaded() {
        if (loaded) return
        loaded = true
        val raw = readRaw() ?: return
        val parsed = runCatching { gson.fromJson(raw, StoredDailyExamDraft::class.java) }.getOrNull() ?: return
        activeSessionId = parsed.sessionId
        selections.clear()
        parsed.selections.forEach { (itemId, optionIds) -> selections[itemId] = optionIds.toList() }
        marked.clear()
        marked.addAll(parsed.marked)
    }

    private fun persist() {
        val id = activeSessionId
        if (id == null) {
            writeRaw(null)
            return
        }
        writeRaw(gson.toJson(StoredDailyExamDraft(id, selections.toMap(), marked.toSet())))
    }

    private fun ensureSession(sessionId: String) {
        ensureLoaded()
        if (activeSessionId != sessionId) {
            activeSessionId = sessionId
            selections.clear()
            marked.clear()
        }
    }

    fun select(sessionId: String, itemId: String, optionIds: List<String>) {
        ensureSession(sessionId)
        selections[itemId] = optionIds.toList()
        persist()
    }

    fun setMarked(sessionId: String, itemId: String, value: Boolean) {
        ensureSession(sessionId)
        if (value) marked.add(itemId) else marked.remove(itemId)
        persist()
    }

    fun overlay(session: LearningSession): LearningSession {
        if (!session.isDailyExam || session.result != null) return session
        ensureLoaded()
        if (activeSessionId != session.id) return session
        return session.copy(
            items = session.items.map { item ->
                val localChoices = selections[item.id]
                val localMarked = item.id in marked
                if (localChoices == null && !localMarked) item
                else item.copy(
                    selectedIds = localChoices ?: item.selectedIds,
                    visited = item.visited || localChoices != null || localMarked,
                    marked = item.marked || localMarked,
                )
            },
        )
    }

    fun submissionFor(session: LearningSession): ExamSubmission {
        ensureLoaded()
        val hasDraft = activeSessionId == session.id
        val answers = session.items.map { item ->
            val chosen = if (hasDraft) selections[item.id] ?: item.selectedIds else item.selectedIds
            ExpectedAnswer(item.id, chosen.toList())
        }
        return ExamSubmission(answers = answers)
    }

    fun clear(sessionId: String? = null) {
        ensureLoaded()
        if (sessionId != null && activeSessionId != sessionId) return
        activeSessionId = null
        selections.clear()
        marked.clear()
        writeRaw(null)
    }

    companion object {
        private const val PREFS_NAME = "daily_exam_drafts"
        private const val KEY_DRAFT = "active_draft_v1"

        fun fromContext(context: Context, gson: Gson = Gson()): DailyExamDraftStore {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            return DailyExamDraftStore(
                readRaw = { prefs.getString(KEY_DRAFT, null) },
                writeRaw = { raw ->
                    if (raw == null) prefs.edit().remove(KEY_DRAFT).apply()
                    else prefs.edit().putString(KEY_DRAFT, raw).apply()
                },
                gson = gson,
            )
        }
    }
}

// Confined to the ViewModel's main dispatcher. Different questions can save concurrently.
internal class ExamWrites(
    private val scope: CoroutineScope,
    private val save: suspend (String, ExpectedAnswer) -> Unit,
    private val failed: (String, String, Exception) -> Unit,
) {
    private var session: String? = null
    private val latest = mutableMapOf<String, ExpectedAnswer>()
    private val pending = mutableSetOf<String>()
    private val jobs = mutableMapOf<String, Job>()

    fun clear() {
        session = null
        jobs.values.toList().forEach { it.cancel() }
        jobs.clear()
        latest.clear()
        pending.clear()
    }

    fun select(id: String, item: String, options: List<String>) {
        if (session != id) {
            clear()
            session = id
        }
        latest[item] = ExpectedAnswer(item, options.toList())
        pending.add(item)
        if (jobs[item]?.isActive == true) return
        val job = scope.launch(start = CoroutineStart.LAZY) {
            while (session == id && item in pending) {
                val next = latest.getValue(item)
                try {
                    save(id, next)
                    if (latest[item] === next) pending.remove(item)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (error: Exception) {
                    if (latest[item] === next) {
                        failed(id, item, error)
                        return@launch
                    }
                }
            }
        }
        jobs[item] = job
        job.start()
    }

    // A refresh, mark or navigation response can be older than an optimistic tap.
    fun choices(id: String, item: String): List<String>? =
        if (session == id) latest[item]?.optionIds else null

    suspend fun flush(id: String): ExamSubmission {
        if (session != id) return ExamSubmission(emptyList())
        jobs.values.toList().joinAll()
        if (session != id) throw IOException("Exam changed during save")
        // Finish holds the busy flag. Retry only the latest failed edits.
        for (item in pending.toList()) {
            val next = latest.getValue(item)
            save(id, next)
            if (latest[item] === next) pending.remove(item)
        }
        if (session != id || pending.isNotEmpty()) throw IOException("Exam answers still pending")
        return ExamSubmission(expectedAnswers = latest.values.toList())
    }

    fun compare(id: String, saved: Map<String, List<String>>) {
        if (session != id) return
        latest.forEach { (item, answer) ->
            if (saved[item]?.toSet() != answer.optionIds.toSet()) pending.add(item)
        }
    }
}
