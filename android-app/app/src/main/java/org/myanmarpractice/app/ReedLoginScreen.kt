package org.myanmarpractice.app

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel

internal class LoginPasswordDraft : ViewModel() {
    var password by mutableStateOf("")
    var confirmation by mutableStateOf("")
}

@Composable
internal fun ReedLoginScreen(
    state: PracticeState,
    login: (String, String) -> Unit,
    register: (String, String) -> Unit,
    clearError: () -> Unit,
    retry: () -> Unit,
    toggleTheme: () -> Unit,
    loginWithGoogle: (suspend () -> String?) -> Unit,
) {
    var creatingAccount by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    val credentials = viewModel<LoginPasswordDraft>()
    val password = credentials.password
    val confirmation = credentials.confirmation
    var showPassword by remember { mutableStateOf(false) }
    val busy = state.busy
    val activity = LocalActivity.current
    val context = LocalContext.current
    val privacyUrl = legalUrl("legal/privacy")
    val mismatch = confirmation.isNotEmpty() && confirmation != password
    val canSubmit = !busy && email.isNotBlank() && password.isNotEmpty() &&
        (!creatingAccount || password.length >= 6 && confirmation == password)
    val action = if (creatingAccount) R.string.create_account else R.string.sign_in
    val passwordDisplay = if (showPassword) VisualTransformation.None else PasswordVisualTransformation()

    fun clearPasswords() {
        credentials.password = ""
        credentials.confirmation = ""
        showPassword = false
    }

    val submit = {
        if (creatingAccount) register(email, password) else login(email, password)
        clearPasswords()
    }
    val switchMode = {
        creatingAccount = !creatingAccount
        clearPasswords()
        clearError()
    }
    BackHandler(enabled = creatingAccount && !busy, onBack = switchMode)

    val colors = MaterialTheme.colorScheme
    val fieldShape = MaterialTheme.shapes.small
    val fieldColors = studyFieldColors()

    BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        val showBanner = maxHeight >= 400.dp
        val gutter = if (maxWidth < 360.dp) 12.dp else ReedLayout.inset
        Column(
            Modifier.widthIn(max = 488.dp).fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = gutter, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = if (showBanner) Arrangement.End else Arrangement.SpaceBetween) {
                if (!showBanner) Image(painterResource(R.drawable.reed_logo), null, Modifier.size(32.dp))
                ThemeToggle(toggleTheme)
            }
            if (showBanner) ReedLoginBanner()
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.extraLarge,
                color = colors.surface,
            ) {
                Column(
                    Modifier.padding(horizontal = gutter, vertical = ReedLayout.cardPadding),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Section(stringResource(action))
                    state.loginNotice?.let { notice ->
                        StudyPanel(tone = StudyTone.Success) {
                            Text(stringResource(notice), style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                    LearningStatus(state, retry)
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it.take(254) },
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(stringResource(R.string.email_address)) },
                        shape = fieldShape,
                        colors = fieldColors,
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { credentials.password = it.take(256) },
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(stringResource(R.string.password)) },
                        shape = fieldShape,
                        colors = fieldColors,
                        singleLine = true,
                        visualTransformation = passwordDisplay,
                        supportingText = if (creatingAccount) {
                            { Text(stringResource(R.string.registration_password_hint)) }
                        } else null,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = if (creatingAccount) ImeAction.Next else ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = { if (canSubmit) submit() }),
                        trailingIcon = if (password.isEmpty()) null else {
                            {
                                val label = stringResource(if (showPassword) R.string.hide_password else R.string.show_password)
                                IconButton(onClick = { showPassword = !showPassword }, enabled = !busy,
                                    modifier = Modifier.size(ReedLayout.touch).semantics { contentDescription = label }) {
                                    PracticeSymbol(if (showPassword) PracticeIcon.EyeOff else PracticeIcon.Eye)
                                }
                            }
                        },
                    )
                    if (creatingAccount) {
                        OutlinedTextField(
                            value = confirmation,
                            onValueChange = { credentials.confirmation = it.take(256) },
                            enabled = !busy,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text(stringResource(R.string.confirm_password)) },
                            shape = fieldShape,
                            colors = fieldColors,
                            singleLine = true,
                            visualTransformation = passwordDisplay,
                            isError = mismatch,
                            supportingText = if (mismatch) {
                                { Text(stringResource(R.string.registration_password_mismatch)) }
                            } else null,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(onDone = { if (canSubmit) submit() }),
                        )
                    }
                    StudyPrimaryButton(stringResource(action), canSubmit, onClick = submit)
                    if (activity != null && BuildConfig.GOOGLE_WEB_CLIENT_ID.isNotBlank() &&
                        BuildConfig.FIREBASE_API_KEY.isNotBlank() && BuildConfig.FIREBASE_PROJECT_ID.isNotBlank()
                    ) {
                        OutlinedButton(
                            onClick = {
                                clearPasswords()
                                loginWithGoogle { selectGoogleIdToken(activity) }
                            },
                            enabled = !busy,
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            shape = fieldShape,
                        ) {
                            Image(painterResource(R.drawable.google_g), null, Modifier.size(18.dp))
                            Text(stringResource(R.string.continue_with_google), Modifier.padding(start = 10.dp))
                        }
                    }
                    TextButton(
                        onClick = switchMode,
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        shape = fieldShape,
                    ) {
                        Text(stringResource(if (creatingAccount) R.string.back_to_sign_in else R.string.create_account))
                    }
                    if (privacyUrl != null) {
                        TextButton(
                            onClick = { openExternalUrl(context, privacyUrl) },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 40.dp),
                            shape = fieldShape,
                        ) {
                            Text(
                                stringResource(R.string.privacy_policy),
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReedLoginBanner() {
    StudyBanner(primary = true) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Surface(
                shape = MaterialTheme.shapes.small,
                color = Color.White,
                border = if (MaterialTheme.colorScheme.isReedDark) null else panelEdge(),
            ) {
                Image(painterResource(R.drawable.reed_logo), contentDescription = null,
                    modifier = Modifier.size(40.dp).padding(4.dp))
            }
            Text(stringResource(R.string.app_name), style = MaterialTheme.typography.displaySmall)
        }
        Text(stringResource(R.string.reed_login_description), modifier = Modifier.widthIn(max = 260.dp),
            style = MaterialTheme.typography.bodyMedium, color = studyBannerTint())
    }
}
