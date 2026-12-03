package org.myanmarpractice.app

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import androidx.annotation.RawRes

internal enum class PracticeCue(@get:RawRes val sound: Int) {
    Start(R.raw.reed_practice_start),
    BookmarkSaved(R.raw.reed_bookmark_saved),
    BookmarkRemoved(R.raw.reed_bookmark_removed),
    Correct(R.raw.reed_answer_correct),
    Incorrect(R.raw.reed_answer_incorrect),
    Complete(R.raw.reed_practice_complete),
}

internal class PracticeAudio(context: Context) : AutoCloseable {
    private val audio = context.getSystemService(AudioManager::class.java)
    private val ready = mutableSetOf<Int>()
    private val pool = SoundPool.Builder()
        .setMaxStreams(1)
        .setAudioAttributes(AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build())
        .build()
    private val samples: Map<PracticeCue, Int>

    init {
        pool.setOnLoadCompleteListener { _, sample, status -> if (status == 0) ready.add(sample) }
        samples = PracticeCue.entries.associateWith { pool.load(context, it.sound, 1) }
    }

    fun play(cue: PracticeCue) {
        val sample = samples.getValue(cue)
        if (sample in ready && audio?.ringerMode == AudioManager.RINGER_MODE_NORMAL) {
            pool.play(sample, .65f, .65f, 1, 0, 1f)
        }
    }

    override fun close() {
        pool.setOnLoadCompleteListener(null)
        pool.release()
    }
}
