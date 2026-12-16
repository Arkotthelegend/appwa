package org.myanmarpractice.app

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import java.io.IOException

data class ExpectedAnswer(val itemId: String, val optionIds: List<String>)
data class ExamSubmission(val expectedAnswers: List<ExpectedAnswer>)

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
        return ExamSubmission(latest.values.toList())
    }

    fun compare(id: String, saved: Map<String, List<String>>) {
        if (session != id) return
        latest.forEach { (item, answer) ->
            if (saved[item]?.toSet() != answer.optionIds.toSet()) pending.add(item)
        }
    }
}
