package org.myanmarpractice.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel

internal class LoginPasswordDraft : ViewModel() {
    var password by mutableStateOf("")
    var confirmation by mutableStateOf("")
}

@Composable
internal fun ReedLoginScreen(
    state: PracticeState,
    language: AppLanguage,
    selectLanguage: (AppLanguage) -> Unit,
    login: (String, String) -> Unit,
    register: (String, String) -> Unit,
    clearError: () -> Unit,
    retry: () -> Unit,
    toggleTheme: () -> Unit,
) {
    var creatingAccount by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    val credentials = viewModel<LoginPasswordDraft>()
    val password = credentials.password
    val confirmation = credentials.confirmation
    var showPassword by remember { mutableStateOf(false) }
    val busy = state.busy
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
    val dark = colors.background == ReedPalette.CanvasDark
    val fieldShape = MaterialTheme.shapes.small
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedContainerColor = if (dark) colors.surface else Color.White.copy(alpha = 0.88f),
        unfocusedContainerColor = if (dark) colors.surfaceContainerLow else Color(0xFFF1F5F9).copy(alpha = 0.72f),
        unfocusedBorderColor = if (dark) colors.outline else Color(0xFF94A3B8).copy(alpha = 0.50f),
        focusedBorderColor = colors.primary,
    )

    BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        val showBanner = maxHeight >= 400.dp
        val gutter = if (maxWidth < 360.dp) 14.dp else 22.dp
        Column(
            Modifier.widthIn(max = 488.dp).fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = gutter, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = if (showBanner) Arrangement.End else Arrangement.SpaceBetween) {
                if (!showBanner) Image(painterResource(R.drawable.reed_logo), null, Modifier.size(32.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    ThemeToggle(toggleTheme)
                    OptionDropdown(
                        stringResource(R.string.language), AppLanguage.entries, { it == language },
                        { stringResource(it.label) }, compact = true, onSelect = selectLanguage,
                    )
                }
            }
            if (showBanner) ReedLoginBanner()
            val loginCardModifier = if (!dark) {
                Modifier.fillMaxWidth().frostedSurface(MaterialTheme.shapes.extraLarge)
            } else {
                Modifier.fillMaxWidth()
            }
            Surface(
                modifier = loginCardModifier,
                shape = MaterialTheme.shapes.extraLarge,
                color = if (dark) colors.surface else Color.Transparent,
                border = if (dark) BorderStroke(1.dp, colors.outlineVariant) else null,
                shadowElevation = if (dark) 2.dp else 0.dp,
            ) {
                Column(
                    Modifier.padding(horizontal = gutter, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Section(stringResource(action))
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
                                TextButton(onClick = { showPassword = !showPassword }, enabled = !busy) {
                                    Text(stringResource(if (showPassword) R.string.hide_password else R.string.show_password))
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
                    Button(
                        onClick = submit,
                        enabled = canSubmit,
                        shape = fieldShape,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
                    ) {
                        Text(stringResource(action))
                    }
                    TextButton(
                        onClick = switchMode,
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        shape = fieldShape,
                    ) {
                        Text(stringResource(if (creatingAccount) R.string.back_to_sign_in else R.string.create_account))
                    }
                }
            }
        }
    }
}

@Composable
private fun ReedLoginBanner() {
    StudyBanner(primary = true, illustration = R.drawable.reed_study_notebook) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Surface(shape = MaterialTheme.shapes.small, color = Color.White) {
                Image(painterResource(R.drawable.reed_logo), contentDescription = null,
                    modifier = Modifier.size(40.dp).padding(4.dp))
            }
            Text(stringResource(R.string.app_name), style = MaterialTheme.typography.headlineMedium.copy(
                fontFamily = FontFamily.Serif, fontWeight = FontWeight.Medium,
                fontSize = 34.sp, lineHeight = 41.sp,
            ))
        }
        Text(stringResource(R.string.reed_login_description), modifier = Modifier.widthIn(max = 260.dp),
            style = MaterialTheme.typography.bodyMedium, color = StudyBannerTint)
    }
}
