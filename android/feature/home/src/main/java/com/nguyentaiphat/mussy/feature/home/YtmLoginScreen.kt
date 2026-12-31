package com.nguyentaiphat.mussy.feature.home

import android.annotation.SuppressLint
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.hilt.navigation.compose.hiltViewModel
import com.nguyentaiphat.mussy.core.database.prefs.CookieSanitizer
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors

private const val YTM_LOGIN_URL =
    "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F"

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun YtmLoginScreen(
    onLoginSuccess: () -> Unit,
    onBack: () -> Unit,
    viewModel: HomeViewModel = hiltViewModel(),
) {
    val colors = LocalMussyColors.current
    var statusText by remember { mutableStateOf("Đăng nhập Google để đồng bộ YouTube Music") }
    var completed by remember { mutableStateOf(false) }

    fun tryCaptureSession(): Boolean {
        if (completed) return true
        val cm = CookieManager.getInstance()
        cm.flush()
        val ytmCookies = cm.getCookie("https://music.youtube.com").orEmpty()
        val ytCookies = cm.getCookie("https://www.youtube.com").orEmpty()
        val merged = listOf(ytCookies, ytmCookies).filter { it.isNotBlank() }.joinToString("; ")
        if (CookieSanitizer.hasAuthSession(merged) && viewModel.saveLoginCookies(merged)) {
            completed = true
            onLoginSuccess()
            return true
        }
        return false
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.bgRail)
                .padding(horizontal = 8.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                IconButton(onClick = onBack) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Quay lại",
                        tint = colors.textPrimary,
                    )
                }
                Text(
                    text = statusText,
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.textPrimary,
                    maxLines = 1,
                )
            }
            TextButton(
                onClick = {
                    if (!tryCaptureSession()) {
                        statusText = "Chưa thấy phiên đăng nhập — hoàn tất đăng nhập trên trang trước"
                    }
                },
            ) {
                Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = colors.accent)
                Text("Đồng bộ", color = colors.accent)
            }
        }

        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { context ->
                WebView(context).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    CookieManager.getInstance().setAcceptCookie(true)
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(
                            view: WebView?,
                            request: WebResourceRequest?,
                        ): Boolean = false

                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            if (url != null && url.startsWith("https://music.youtube.com")) {
                                tryCaptureSession()
                            }
                        }
                    }
                    loadUrl(YTM_LOGIN_URL)
                }
            },
        )
    }
}
