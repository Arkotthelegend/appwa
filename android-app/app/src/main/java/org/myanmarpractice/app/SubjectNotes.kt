package org.myanmarpractice.app

import android.content.Context
import androidx.annotation.StringRes
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

enum class NoteSubject(
    val key: String,
    @get:StringRes val label: Int,
    @get:StringRes val subtitle: Int,
) {
    Physics("phy", R.string.subject_notes_physics, R.string.subject_notes_physics_subtitle),
    Chemistry("chem", R.string.subject_notes_chemistry, R.string.subject_notes_chemistry_subtitle),
    Economics("eco", R.string.subject_notes_economics, R.string.subject_notes_economics_subtitle),
    English("en", R.string.subject_notes_english, R.string.subject_notes_english_subtitle),
}

internal object SubjectNotesStore {
    @Volatile
    private var cached: GrammarCatalog? = null

    suspend fun load(context: Context): GrammarCatalog {
        cached?.let { return it }
        val loaded = withContext(Dispatchers.IO) {
            context.assets.open("subject_notes.json").bufferedReader(Charsets.UTF_8).use(::parseGrammarCatalog)
        }
        cached = loaded
        return loaded
    }
}

@Composable
internal fun SubjectNotesScreen(
    subject: NoteSubject,
    profileGrade: SchoolGrade?,
    topicId: String?,
    openTopic: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current.applicationContext
    val catalog by produceState<GrammarCatalog?>(null, context) {
        value = SubjectNotesStore.load(context)
    }
    val notes = catalog
    if (notes == null) {
        ScreenColumn(modifier) { Text(stringResource(R.string.subject_notes_loading)) }
        return
    }
    GradedNotes(NoteBook.entries.first { it.subject == subject }, notes, profileGrade, topicId, openTopic, modifier)
}
