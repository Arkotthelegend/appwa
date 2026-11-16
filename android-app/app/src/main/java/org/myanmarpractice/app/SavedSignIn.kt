package org.myanmarpractice.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.google.gson.Gson
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject

data class SavedCredentials(val refreshToken: String, val firebaseUid: String, val account: Account)

class SavedSignIn @Inject constructor(@ApplicationContext context: Context, private val gson: Gson) {
    private val preferences = context.getSharedPreferences("saved_sign_in", Context.MODE_PRIVATE)
    private val alias = "practice_refresh_token_v1"

    suspend fun read(): SavedCredentials? = withContext(Dispatchers.IO) {
        val stored = preferences.getString(alias, null) ?: return@withContext null
        try {
            val (iv, encrypted) = stored.split(':', limit = 2)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
            cipher.updateAAD(associatedData())
            val decoded = cipher.doFinal(Base64.decode(encrypted, Base64.NO_WRAP)).decodeToString()
            gson.fromJson(decoded, SavedCredentials::class.java)
        } catch (_: GeneralSecurityException) {
            preferences.edit().remove(alias).commit()
            null
        } catch (_: IllegalArgumentException) {
            preferences.edit().remove(alias).commit()
            null
        }
    }

    suspend fun save(credentials: SavedCredentials) = withContext(Dispatchers.IO) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        cipher.updateAAD(associatedData())
        val iv = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)
        val encoded = gson.toJson(credentials).encodeToByteArray()
        val encrypted = Base64.encodeToString(cipher.doFinal(encoded), Base64.NO_WRAP)
        check(preferences.edit().putString(alias, "$iv:$encrypted").commit())
    }

    suspend fun clear() = withContext(Dispatchers.IO) {
        check(preferences.edit().remove(alias).commit())
    }

    private fun associatedData() = "firebase:${BuildConfig.FIREBASE_PROJECT_ID}|${BuildConfig.API_URL}".encodeToByteArray()

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return (store.getKey(alias, null) as? SecretKey) ?: KeyGenerator
            .getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            .apply {
                init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build())
            }.generateKey()
    }
}
