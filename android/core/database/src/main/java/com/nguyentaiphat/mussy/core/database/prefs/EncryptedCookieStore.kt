package com.nguyentaiphat.mussy.core.database.prefs

import android.content.Context
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class EncryptedCookieStore @Inject constructor(
    @ApplicationContext private val context: Context,
) : CookieStore {
    private val lock = Any()
    private val associatedData = "mussy-ytm-session-v1".toByteArray(Charsets.UTF_8)
    private val sessionFile: File
        get() = File(context.filesDir, "ytm_session.enc")

    private val aead: Aead by lazy {
        AeadConfig.register()
        val keysetHandle = AndroidKeysetManager.Builder()
            .withSharedPref(context, KEYSET_NAME, PREF_FILE_NAME)
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri(MASTER_KEY_URI)
            .build()
            .keysetHandle
        keysetHandle.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    override fun loadCookies(): String? = synchronized(lock) {
        val file = sessionFile
        if (!file.exists()) return null
        return try {
            val cipherBytes = file.readBytes()
            if (cipherBytes.isEmpty()) return null
            val plain = aead.decrypt(cipherBytes, associatedData).toString(Charsets.UTF_8).trim()
            plain.ifEmpty { null }
        } catch (_: Exception) {
            // Corrupted or key-invalidated file after device restore -> treat as logged out
            file.delete()
            null
        }
    }

    override fun saveCookies(rawCookieHeader: String) = synchronized(lock) {
        val sanitized = CookieSanitizer.filterEssential(rawCookieHeader)
        if (sanitized.isBlank()) {
            clearCookies()
            return
        }
        val cipherBytes = aead.encrypt(sanitized.toByteArray(Charsets.UTF_8), associatedData)
        val tmp = File(context.filesDir, "ytm_session.enc.tmp")
        tmp.writeBytes(cipherBytes)
        if (!tmp.renameTo(sessionFile)) {
            sessionFile.writeBytes(cipherBytes)
            tmp.delete()
        }
    }

    override fun clearCookies() = synchronized(lock) {
        val file = sessionFile
        if (file.exists()) {
            file.delete()
        }
    }

    companion object {
        private const val KEYSET_NAME = "mussy_ytm_cookie_keyset"
        private const val PREF_FILE_NAME = "mussy_tink_keyset_prefs"
        private const val MASTER_KEY_URI = "android-keystore://mussy_cookie_master_key"
    }
}
