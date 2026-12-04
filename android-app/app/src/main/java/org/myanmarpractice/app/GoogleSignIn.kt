package org.myanmarpractice.app

import android.app.Activity
import android.content.Context
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import kotlinx.coroutines.withTimeoutOrNull

internal suspend fun selectGoogleIdToken(activity: Activity): String? {
    val option = GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_WEB_CLIENT_ID).build()
    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
    val credential = try {
        CredentialManager.create(activity).getCredential(activity, request).credential
    } catch (_: GetCredentialCancellationException) {
        return null
    } catch (error: NoCredentialException) {
        throw SignInRejected(R.string.google_sign_in_no_account, error)
    } catch (error: GetCredentialException) {
        throw SignInRejected(R.string.google_sign_in_error, error)
    }
    if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        throw SignInRejected(R.string.google_sign_in_error, IllegalStateException())
    }
    return try {
        GoogleIdTokenCredential.createFrom(credential.data).idToken
    } catch (error: GoogleIdTokenParsingException) {
        throw SignInRejected(R.string.google_sign_in_error, error)
    }
}

internal suspend fun clearGoogleCredentialState(context: Context) {
    if (BuildConfig.GOOGLE_WEB_CLIENT_ID.isBlank()) return
    try {
        withTimeoutOrNull(2_000) {
            CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
        }
    } catch (_: ClearCredentialException) {
        // The local Reed session is already cleared.
    }
}
