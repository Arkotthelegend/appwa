package org.myanmarpractice.app

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
internal fun MyanmarNotesScreen(
    profileGrade: SchoolGrade?,
    topicId: String?,
    openTopic: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current.applicationContext
    // The packaged catalog is independent of the English Grammar service and cache.
    val catalog by produceState<GrammarCatalog?>(null, context) {
        value = withContext(Dispatchers.IO) {
            context.assets.open("myanmar_notes.json").bufferedReader().use(::parseGrammarCatalog)
        }
    }
    val notes = catalog
    if (notes == null) {
        ScreenColumn(modifier) { Text(stringResource(R.string.mm_loading)) }
        return
    }
    GradedNotes(NoteBook.Myanmar, notes, profileGrade, topicId, openTopic, modifier)
}
