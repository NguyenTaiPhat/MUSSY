package com.nguyentaiphat.mussy.feature.home

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.AutoGraph
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.InstallMobile
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.nguyentaiphat.mussy.core.designsystem.component.MussyLogoMark
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.MussySheetSystemBars
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.sync.ApkUpdateState
import com.nguyentaiphat.mussy.core.sync.ChangelogCategory
import com.nguyentaiphat.mussy.core.sync.DiscoveredLanPeer
import com.nguyentaiphat.mussy.core.sync.LanSyncServerState
import com.nguyentaiphat.mussy.core.sync.MussyApkUpdater
import com.nguyentaiphat.mussy.core.sync.MussyChangelog
import com.nguyentaiphat.mussy.core.sync.PairedLanPeer
import com.nguyentaiphat.mussy.core.sync.QrMatrix
import com.nguyentaiphat.mussy.core.sync.UpdateReleaseInfo
import com.nguyentaiphat.mussy.core.sync.VietQrGenerator
import java.io.File
import kotlin.math.hypot

@Composable
internal fun SettingsRecapCard(
    isEn: Boolean,
    onOpenRecap: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(colors.bgCard)
            .border(1.dp, colors.borderHairline, RoundedCornerShape(16.dp))
            .padding(14.dp),
    ) {
        Text(
            text = if (isEn) "Recap Studio & Sound DNA" else "Recap Studio & Sound DNA",
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = if (isEn) {
                "Listening time, 24h peak hours, 5-axis Sound DNA radar & 1080×1920 Story PNG export."
            } else {
                "Thống kê thời gian nghe, khung giờ vàng 24h, radar Sound DNA 5 trục & xuất ảnh Story PNG."
            },
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )
        Spacer(Modifier.height(12.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(colors.accent.copy(alpha = 0.14f))
                .clickable(onClick = onOpenRecap)
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(Icons.Rounded.AutoGraph, null, tint = colors.accent, modifier = Modifier.size(22.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isEn) "Open Recap Studio" else "Mở Recap Studio",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.accent,
                )
                Text(
                    text = if (isEn) "7d / 30d / All-Time · Share crisp PNG poster" else "7 ngày / 30 ngày / Tất cả · Chia sẻ ảnh PNG",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textSecondary,
                )
            }
            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = colors.accent, modifier = Modifier.size(20.dp))
        }
    }
}

@Composable
internal fun SettingsSyncBackupCard(
    isEn: Boolean,
    syncBusy: Boolean,
    lanRunning: Boolean,
    pairedPeerName: String? = null,
    onExportJson: () -> Unit,
    onImportJson: () -> Unit,
    onOpenLanSync: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(colors.bgCard)
            .border(1.dp, colors.borderHairline, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Column {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (isEn) "Sync & Backup (Desktop ↔ Android)" else "Đồng bộ & Sao lưu (Desktop ↔ Android)",
                    style = MaterialTheme.typography.titleMedium,
                    color = colors.textPrimary,
                )
                if (syncBusy) {
                    MussyPulseLoader(color = colors.accent, barWidth = 2.5.dp, maxHeight = 14.dp)
                }
            }
            Spacer(Modifier.height(2.dp))
            Text(
                text = if (isEn) {
                    "Backup or merge Liked Songs, Playlists, Sound Studio DSP, Appearance & custom lyrics via .mussy-sync.json or Wi-Fi LAN."
                } else {
                    "Sao lưu hoặc gộp Bài đã thích, Playlist, Sound Studio DSP, Giao diện & lời bài hát qua .mussy-sync.json hoặc Wi-Fi LAN."
                },
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(11.dp))
                    .background(colors.bgRaised)
                    .border(1.dp, colors.borderHairline, RoundedCornerShape(11.dp))
                    .clickable(enabled = !syncBusy, onClick = onExportJson)
                    .padding(horizontal = 10.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Rounded.Download, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = if (isEn) "Export JSON" else "Xuất tệp JSON",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    maxLines = 1,
                )
            }
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(11.dp))
                    .background(colors.bgRaised)
                    .border(1.dp, colors.borderHairline, RoundedCornerShape(11.dp))
                    .clickable(enabled = !syncBusy, onClick = onImportJson)
                    .padding(horizontal = 10.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Rounded.UploadFile, null, tint = colors.textPrimary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = if (isEn) "Import JSON" else "Nhập tệp JSON",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    maxLines = 1,
                )
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(if (pairedPeerName != null || lanRunning) colors.statusPositive.copy(alpha = 0.14f) else colors.accent.copy(alpha = 0.12f))
                .clickable(onClick = onOpenLanSync)
                .padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.QrCodeScanner,
                contentDescription = null,
                tint = if (pairedPeerName != null || lanRunning) colors.statusPositive else colors.accent,
                modifier = Modifier.size(21.dp),
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isEn) "Mussy Connect · Quick Pair & Handoff" else "Mussy Connect · Quét QR / Mã 6 số & Phát tiếp",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = if (pairedPeerName != null || lanRunning) colors.statusPositive else colors.accent,
                )
                Text(
                    text = when {
                        pairedPeerName != null -> if (isEn) {
                            "Live linked with $pairedPeerName · Tap to hand off or sync"
                        } else {
                            "Đang kết nối trực tiếp với $pairedPeerName · Chạm để quản lý"
                        }
                        lanRunning -> if (isEn) {
                            "LAN portal active · Tap to scan QR or enter 6-digit PIN"
                        } else {
                            "Cổng LAN đang mở · Chạm để quét QR hoặc nhập mã 6 số"
                        }
                        else -> if (isEn) {
                            "Scan PC QR or enter 6-digit PIN — music continues instantly"
                        } else {
                            "Quét QR hoặc nhập mã 6 số — nhạc đang nghe tự phát tiếp trên PC"
                        }
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textSecondary,
                )
            }
            Icon(
                Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                null,
                tint = if (pairedPeerName != null || lanRunning) colors.statusPositive else colors.accent,
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

@Composable
internal fun SettingsAboutUpdaterSupportCard(
    isEn: Boolean,
    updateState: ApkUpdateState,
    autoUpdateEnabled: Boolean,
    onToggleAutoUpdate: (Boolean) -> Unit,
    onCheckUpdate: () -> Unit,
    onDownloadUpdate: (UpdateReleaseInfo) -> Unit,
    onInstallUpdate: (File) -> Unit,
    onOpenChangelog: () -> Unit,
    onOpenVietQr: () -> Unit,
    onCopyText: (String, String) -> Unit,
) {
    val colors = LocalMussyColors.current
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(colors.bgCard)
            .border(1.dp, colors.borderHairline, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Brand & Version Header (1:1 Desktop SupportCard About frame)
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.bgRaised)
                    .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                MussyLogoMark(size = 28.dp)
            }
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "Mussy Android",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colors.textPrimary,
                    )
                    Text(
                        text = "v${MussyChangelog.CURRENT_VERSION}",
                        style = MussyMonoStyle.copy(fontSize = 11.sp, fontWeight = FontWeight.SemiBold),
                        color = colors.accent,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(colors.accent.copy(alpha = 0.15f))
                            .clickable(onClick = onOpenChangelog)
                            .padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                }
                Text(
                    text = if (isEn) "Author: Nguyen Tai Phat · Open Source" else "Tác giả: Nguyễn Tài Phát · Mã nguồn mở",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                )
            }
        }

        // Updater Status + Actions
        when (updateState) {
            ApkUpdateState.Checking -> {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(11.dp))
                        .background(colors.bgRaised)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    MussyPulseLoader(color = colors.accent, barWidth = 3.dp, maxHeight = 16.dp)
                    Text(
                        text = if (isEn) "Checking for latest Mussy update…" else "Đang kiểm tra bản cập nhật Mussy mới…",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )
                }
            }

            is ApkUpdateState.UpToDate -> {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(11.dp))
                        .background(colors.statusPositive.copy(alpha = 0.12f))
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(Icons.Rounded.Check, null, tint = colors.statusPositive, modifier = Modifier.size(16.dp))
                    Text(
                        text = if (isEn) "You are on the latest version (v${updateState.currentVersion})." else "Bạn đang dùng bản mới nhất (v${updateState.currentVersion}).",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.statusPositive,
                    )
                }
            }

            is ApkUpdateState.Available -> {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.accent.copy(alpha = 0.12f))
                        .border(1.dp, colors.accent.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = if (isEn) "Update available: ${updateState.release.tagName}" else "Có bản cập nhật mới: ${updateState.release.tagName}",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                        color = colors.accent,
                    )
                    if (updateState.release.notes.isNotBlank()) {
                        Text(
                            text = updateState.release.notes,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                            maxLines = 4,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(colors.accent)
                            .clickable { onDownloadUpdate(updateState.release) }
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(Icons.Rounded.Download, null, tint = colors.accentInk, modifier = Modifier.size(16.dp))
                        Text(
                            text = if (isEn) "Download APK" else "Tải bản APK ngay",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.accentInk,
                        )
                    }
                }
            }

            is ApkUpdateState.Downloading -> {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.bgRaised)
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = if (isEn) {
                            "Downloading ${updateState.release.tagName} (${(updateState.progressFraction * 100).toInt()}%)"
                        } else {
                            "Đang tải ${updateState.release.tagName} (${(updateState.progressFraction * 100).toInt()}%)"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.textPrimary,
                    )
                    LinearProgressIndicator(
                        progress = { updateState.progressFraction.coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(5.dp)
                            .clip(CircleShape),
                        color = colors.accent,
                        trackColor = colors.textMuted.copy(alpha = 0.2f),
                    )
                }
            }

            is ApkUpdateState.ReadyToInstall -> {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(11.dp))
                        .background(colors.accent)
                        .clickable { onInstallUpdate(updateState.apkFile) }
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.InstallMobile, null, tint = colors.accentInk, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (isEn) "Install ${updateState.release.tagName} APK" else "Cài đặt ${updateState.release.tagName} ngay",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = colors.accentInk,
                    )
                }
            }

            is ApkUpdateState.Error -> {
                Text(
                    text = updateState.message,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.statusNegative,
                )
            }

            ApkUpdateState.Idle -> Unit
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(colors.bgRaised)
                .padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isEn) "Auto-check & notify updates" else "Tự động kiểm tra & thông báo cập nhật",
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                )
                Text(
                    text = if (isEn) {
                        "Prompt inside the app & check silently every 12h"
                    } else {
                        "Tự hiện bảng cập nhật 1 chạm & báo nền mỗi 12 giờ"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textMuted,
                )
            }
            Switch(
                checked = autoUpdateEnabled,
                onCheckedChange = onToggleAutoUpdate,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = colors.accentInk,
                    checkedTrackColor = colors.accent,
                ),
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(11.dp))
                    .background(colors.bgRaised)
                    .border(1.dp, colors.borderHairline, RoundedCornerShape(11.dp))
                    .clickable(onClick = onCheckUpdate)
                    .padding(horizontal = 10.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Rounded.Refresh, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = if (isEn) "Check Updates" else "Kiểm tra cập nhật",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(11.dp))
                    .background(colors.bgRaised)
                    .border(1.dp, colors.borderHairline, RoundedCornerShape(11.dp))
                    .clickable(onClick = onOpenChangelog)
                    .padding(horizontal = 10.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Rounded.History, null, tint = colors.textSecondary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = if (isEn) "Changelog" else "Nhật ký bản tin",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        HorizontalDivider(thickness = 1.dp, color = colors.borderHairline.copy(alpha = 0.7f))

        // Support Author (VietQR TPBank 10005025333 · NGUYEN TAI PHAT)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(colors.accent.copy(alpha = 0.12f))
                .clickable(onClick = onOpenVietQr)
                .padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(Icons.Rounded.Favorite, null, tint = colors.accent, modifier = Modifier.size(20.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isEn) "Support the Author (VietQR)" else "Ủng hộ tác giả (VietQR TPBank)",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.accent,
                )
                Text(
                    text = "${VietQrGenerator.BANK_NAME} · ${VietQrGenerator.ACCOUNT_DISPLAY} · ${VietQrGenerator.ACCOUNT_HOLDER}",
                    style = MussyMonoStyle.copy(fontSize = 10.5.sp),
                    color = colors.textSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = colors.accent, modifier = Modifier.size(20.dp))
        }

        // Direct GitHub Releases link
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "GitHub: NguyenTaiPhat/MUSSY",
                style = MaterialTheme.typography.labelSmall,
                color = colors.textMuted,
                modifier = Modifier.clickable {
                    runCatching {
                        context.startActivity(
                            Intent(Intent.ACTION_VIEW, Uri.parse(MussyApkUpdater.REPO_RELEASES_WEB_URL))
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        )
                    }
                },
            )
            Text(
                text = if (isEn) "Copy Account" else "Sao chép STK",
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                color = colors.accent,
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .clickable {
                        onCopyText(
                            VietQrGenerator.ACCOUNT_NUMBER,
                            if (isEn) "Copied TPBank ${VietQrGenerator.ACCOUNT_NUMBER}" else "Đã chép STK TPBank ${VietQrGenerator.ACCOUNT_NUMBER}",
                        )
                    }
                    .padding(horizontal = 6.dp, vertical = 2.dp),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun LanSyncBottomSheet(
    isEn: Boolean,
    lanState: LanSyncServerState,
    pairedPeer: PairedLanPeer?,
    discoveredPeers: List<DiscoveredLanPeer>,
    liveFollowEnabled: Boolean,
    syncBusy: Boolean,
    onAutoStartAndDiscover: () -> Unit,
    onDiscoverPeers: () -> Unit,
    onStartServer: () -> Unit,
    onStopServer: () -> Unit,
    onPairByPin: (pin: String, explicitHostOrUrl: String?) -> Unit,
    onUnpair: () -> Unit,
    onHandoffToPeer: () -> Unit,
    onTwoWaySyncPaired: () -> Unit,
    onToggleLiveFollow: (Boolean) -> Unit,
    onCopyUrl: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMussyColors.current
    val context = LocalContext.current
    var pinInput by remember { mutableStateOf("") }
    var manualAddress by remember { mutableStateOf("") }
    var showManualIp by remember { mutableStateOf(false) }
    var selectedPeer by remember { mutableStateOf<DiscoveredLanPeer?>(null) }
    var showScanner by remember { mutableStateOf(false) }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            showScanner = true
        }
    }

    LaunchedEffect(Unit) {
        onAutoStartAndDiscover()
    }

    LaunchedEffect(discoveredPeers) {
        if (discoveredPeers.size == 1 && selectedPeer == null) {
            selectedPeer = discoveredPeers.first()
        }
    }

    val qrMatrix = remember(lanState.shareUrl) {
        if (lanState.shareUrl.isNotBlank()) {
            runCatching { VietQrGenerator.encodeQrMatrix(lanState.shareUrl, highErrorCorrection = false) }.getOrNull()
        } else null
    }

    if (showScanner) {
        QrScannerDialog(
            isEn = isEn,
            onQrDetected = { rawQr ->
                showScanner = false
                onPairByPin("", rawQr)
            },
            onDismiss = { showScanner = false },
        )
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.bgCardSolid,
        contentColor = colors.textPrimary,
        scrimColor = Color.Black.copy(alpha = 0.68f),
    ) {
        MussySheetSystemBars()
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(
                        imageVector = Icons.Rounded.Wifi,
                        contentDescription = null,
                        tint = if (pairedPeer != null) colors.statusPositive else colors.accent,
                        modifier = Modifier.size(22.dp),
                    )
                    Column {
                        Text(
                            text = if (isEn) "Mussy Connect" else "Mussy Connect",
                            style = MaterialTheme.typography.titleLarge,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = if (isEn) "6-digit PIN / QR · Instant Playback Handoff" else "Quét QR / Mã 6 số · Phát tiếp tức thời",
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.textSecondary,
                        )
                    }
                }
                if (syncBusy) {
                    MussyPulseLoader(color = colors.accent, barWidth = 2.5.dp, maxHeight = 16.dp)
                }
            }

            // Active Paired Session Card
            if (pairedPeer != null) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.statusPositive.copy(alpha = 0.11f))
                        .border(1.dp, colors.statusPositive.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(CircleShape)
                                .background(colors.statusPositive.copy(alpha = 0.18f)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Computer,
                                contentDescription = null,
                                tint = colors.statusPositive,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = pairedPeer.deviceName,
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                color = colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = "${if (isEn) "Live linked" else "Đã kết nối trực tiếp"} · ${pairedPeer.ip}:${pairedPeer.port}",
                                style = MussyMonoStyle.copy(fontSize = 11.sp),
                                color = colors.statusPositive,
                            )
                        }
                    }

                    // Primary 1-tap Handoff to PC button
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(colors.accent)
                            .clickable(enabled = !syncBusy, onClick = onHandoffToPeer)
                            .padding(vertical = 11.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Rounded.PlayArrow, null, tint = colors.accentInk, modifier = Modifier.size(19.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (isEn) "Continue Playback on ${pairedPeer.deviceName}" else "Phát tiếp nhạc đang nghe trên ${pairedPeer.deviceName}",
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                            color = colors.accentInk,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    // Live Follow toggle
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(11.dp))
                            .background(colors.bgCard.copy(alpha = 0.7f))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isEn) "Instant Live Sync" else "Tự động đồng bộ phát tức thời",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                            Text(
                                text = if (isEn) "Songs played here continue on PC automatically" else "Bấm bài nào trên máy này, PC tự phát tiếp đúng giây",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textSecondary,
                            )
                        }
                        Switch(
                            checked = liveFollowEnabled,
                            onCheckedChange = onToggleLiveFollow,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.accentInk,
                                checkedTrackColor = colors.accent,
                            ),
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.bgRaised)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp))
                                .clickable(enabled = !syncBusy, onClick = onTwoWaySyncPaired)
                                .padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.Sync, null, tint = colors.textPrimary, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = if (isEn) "Sync Library" else "Đồng bộ thư viện",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                        }
                        Row(
                            modifier = Modifier
                                .weight(0.85f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.statusNegative.copy(alpha = 0.14f))
                                .clickable(enabled = !syncBusy, onClick = onUnpair)
                                .padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.LinkOff, null, tint = colors.statusNegative, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = if (isEn) "Disconnect" else "Ngắt kết nối",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.statusNegative,
                            )
                        }
                    }
                }
            } else {
                // Fast Connect Actions: 1) Scan PC QR via Camera
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(colors.accent)
                        .clickable(enabled = !syncBusy) {
                            val granted = ContextCompat.checkSelfPermission(
                                context,
                                Manifest.permission.CAMERA,
                            ) == PackageManager.PERMISSION_GRANTED
                            if (granted) {
                                showScanner = true
                            } else {
                                cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                            }
                        }
                        .padding(vertical = 13.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.QrCodeScanner, null, tint = colors.accentInk, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (isEn) "Scan QR on Mussy PC" else "Quét mã QR trên máy tính",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = colors.accentInk,
                    )
                }

                // 2) Enter 6-Digit PIN (Zero IP!) + auto-discovered PCs
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(15.dp))
                        .background(colors.bgRaised)
                        .border(1.dp, colors.borderHairline, RoundedCornerShape(15.dp))
                        .padding(13.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (isEn) "Or enter 6-digit PIN from PC" else "Hoặc nhập mã 6 số từ máy tính",
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(colors.bgCard)
                                .clickable(onClick = onDiscoverPeers)
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Rounded.Refresh, null, tint = colors.accent, modifier = Modifier.size(13.dp))
                            Text(
                                text = if (isEn) "Scan Wi-Fi" else "Quét Wi-Fi",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.accent,
                            )
                        }
                    }

                    if (discoveredPeers.isNotEmpty()) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(discoveredPeers, key = { it.deviceId }) { peer ->
                                val active = selectedPeer?.deviceId == peer.deviceId
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(if (active) colors.accent.copy(alpha = 0.18f) else colors.bgCard)
                                        .border(
                                            1.dp,
                                            if (active) colors.accent else colors.borderHairline,
                                            CircleShape,
                                        )
                                        .clickable { selectedPeer = if (active) null else peer }
                                        .padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        Icons.Rounded.Computer,
                                        null,
                                        tint = if (active) colors.accent else colors.textSecondary,
                                        modifier = Modifier.size(14.dp),
                                    )
                                    Text(
                                        text = "${peer.deviceName} · ${peer.ip}",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
                                        color = if (active) colors.accent else colors.textPrimary,
                                    )
                                }
                            }
                        }
                    }

                    OutlinedTextField(
                        value = pinInput,
                        onValueChange = { raw -> pinInput = raw.filter { it.isDigit() }.take(6) },
                        placeholder = {
                            Text(
                                text = "• • • • • •",
                                modifier = Modifier.fillMaxWidth(),
                                textAlign = TextAlign.Center,
                                style = MussyMonoStyle.copy(fontSize = 18.sp),
                            )
                        },
                        textStyle = MussyMonoStyle.copy(
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center,
                            letterSpacing = 6.sp,
                            color = colors.textPrimary,
                        ),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    val canPair = !syncBusy && (pinInput.length == 6 || manualAddress.contains("token="))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (canPair) colors.ctaPrimaryBg else colors.bgCard)
                            .clickable(enabled = canPair) {
                                val target = manualAddress.trim().takeIf { it.isNotEmpty() }
                                    ?: selectedPeer?.let { "${it.ip}:${it.port}" }
                                onPairByPin(pinInput, target)
                            }
                            .padding(vertical = 11.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            Icons.Rounded.Link,
                            null,
                            tint = if (canPair) colors.ctaPrimaryInk else colors.textMuted,
                            modifier = Modifier.size(17.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (isEn) "Pair & Continue Playback" else "Kết nối nhanh & Phát tiếp",
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                            color = if (canPair) colors.ctaPrimaryInk else colors.textMuted,
                        )
                    }

                    Text(
                        text = if (showManualIp) {
                            if (isEn) "Hide manual IP:Port" else "Ẩn nhập IP:Cổng thủ công"
                        } else {
                            if (isEn) "Router blocking scan? Enter IP:Port manually" else "Wi-Fi chặn tự dò? Nhập IP:Cổng thủ công"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textMuted,
                        modifier = Modifier.clickable { showManualIp = !showManualIp },
                    )
                    if (showManualIp) {
                        OutlinedTextField(
                            value = manualAddress,
                            onValueChange = { manualAddress = it },
                            placeholder = { Text("192.168.1.17:64101") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            HorizontalDivider(thickness = 1.dp, color = colors.borderHairline)

            // This phone's own 6-digit PIN + QR (so PC can type phone's 6 digits!)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (isEn) "This phone's pairing code" else "Mã ghép đôi của điện thoại này",
                    style = MaterialTheme.typography.titleSmall,
                    color = colors.textPrimary,
                )
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (lanState.running) colors.statusNegative.copy(alpha = 0.14f) else colors.accent.copy(alpha = 0.15f))
                        .clickable { if (lanState.running) onStopServer() else onStartServer() }
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = if (lanState.running) Icons.Rounded.Stop else Icons.Rounded.Sync,
                        contentDescription = null,
                        tint = if (lanState.running) colors.statusNegative else colors.accent,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = if (lanState.running) {
                            if (isEn) "Stop" else "Tắt cổng"
                        } else {
                            if (isEn) "Start" else "Bật cổng"
                        },
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = if (lanState.running) colors.statusNegative else colors.accent,
                    )
                }
            }

            if (lanState.running && qrMatrix != null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(15.dp))
                        .background(colors.bgRaised)
                        .border(1.dp, colors.borderHairline, RoundedCornerShape(15.dp))
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    StyledQrCodeCanvas(
                        matrix = qrMatrix,
                        showMussyBadge = false,
                        modifier = Modifier.size(108.dp),
                    )
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Text(
                            text = if (isEn) "Enter this 6-digit PIN on PC:" else "Nhập 6 số này trên Mussy PC:",
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.textMuted,
                        )
                        Text(
                            text = lanState.pin,
                            style = MussyMonoStyle.copy(fontSize = 22.sp, fontWeight = FontWeight.Bold, letterSpacing = 4.sp),
                            color = colors.accent,
                        )
                        Text(
                            text = "${lanState.localIp}:${lanState.port}",
                            style = MussyMonoStyle.copy(fontSize = 11.5.sp),
                            color = colors.textSecondary,
                        )
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(colors.bgCard)
                                .clickable { onCopyUrl(lanState.shareUrl) }
                                .padding(horizontal = 9.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Rounded.ContentCopy, null, tint = colors.accent, modifier = Modifier.size(13.dp))
                            Text(
                                text = if (isEn) "Copy LAN link" else "Chép link LAN",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
                                color = colors.textPrimary,
                            )
                        }
                    }
                }
                lanState.lastEventMessage?.let { ev ->
                    Text(ev, style = MaterialTheme.typography.bodySmall, color = colors.statusPositive)
                }
            }

            Spacer(Modifier.height(8.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun VietQrBottomSheet(
    isEn: Boolean,
    onCopyAccount: () -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMussyColors.current
    var selectedAmount by remember { mutableLongStateOf(0L) }
    val payload = remember(selectedAmount) {
        VietQrGenerator.buildVietQrPayload(
            amount = selectedAmount.takeIf { it > 0L },
            description = "Ung ho Mussy",
        )
    }
    val qrMatrix = remember(payload) {
        VietQrGenerator.encodeQrMatrix(payload, highErrorCorrection = true)
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.bgCardSolid,
        contentColor = colors.textPrimary,
        scrimColor = Color.Black.copy(alpha = 0.65f),
    ) {
        MussySheetSystemBars()
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Favorite, null, tint = colors.accent, modifier = Modifier.size(20.dp))
                Text(
                    text = if (isEn) "Support Mussy Author" else "Ủng hộ tác giả Mussy",
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
            }
            Text(
                text = if (isEn) {
                    "Mussy is 100% free & ad-free. Scan VietQR with any Vietnamese banking app."
                } else {
                    "Mussy hoàn toàn miễn phí & không quảng cáo. Quét mã VietQR bằng mọi ứng dụng ngân hàng."
                },
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
            )

            // Quick amount selector
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf(
                    0L to (if (isEn) "Any" else "Tùy ý"),
                    20_000L to "20k",
                    50_000L to "50k",
                    100_000L to "100k",
                ).forEach { (amt, lbl) ->
                    val active = selectedAmount == amt
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (active) colors.accent.copy(alpha = 0.18f) else colors.bgRaised)
                            .border(
                                1.dp,
                                if (active) colors.accent.copy(alpha = 0.6f) else colors.borderHairline,
                                RoundedCornerShape(10.dp),
                            )
                            .clickable { selectedAmount = amt }
                            .padding(vertical = 8.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = lbl,
                            style = MaterialTheme.typography.labelMedium.copy(
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            ),
                            color = if (active) colors.accent else colors.textSecondary,
                        )
                    }
                }
            }

            // Styled VietQR Canvas (rounded dots + coral top-right eye + centered Mussy mark)
            StyledQrCodeCanvas(
                matrix = qrMatrix,
                showMussyBadge = true,
                modifier = Modifier.size(226.dp),
            )

            // Bank Account Details + Copy
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.bgRaised)
                    .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp))
                    .padding(horizontal = 14.dp, vertical = 11.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column {
                    Text(
                        text = "${VietQrGenerator.BANK_NAME} · ${VietQrGenerator.ACCOUNT_HOLDER}",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textMuted,
                    )
                    Text(
                        text = VietQrGenerator.ACCOUNT_DISPLAY,
                        style = MussyMonoStyle.copy(fontSize = 15.sp, fontWeight = FontWeight.Bold),
                        color = colors.textPrimary,
                    )
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.accent.copy(alpha = 0.16f))
                        .clickable(onClick = onCopyAccount)
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Icon(Icons.Rounded.ContentCopy, null, tint = colors.accent, modifier = Modifier.size(15.dp))
                    Text(
                        text = if (isEn) "Copy" else "Chép STK",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.accent,
                    )
                }
            }
            Spacer(Modifier.height(10.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ChangelogBottomSheet(
    isEn: Boolean,
    onDismiss: () -> Unit,
) {
    val colors = LocalMussyColors.current
    var selectedTag by remember { mutableStateOf(MussyChangelog.entries.first().tag) }
    val activeEntry = MussyChangelog.entries.firstOrNull { it.tag == selectedTag } ?: MussyChangelog.entries.first()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.bgCardSolid,
        contentColor = colors.textPrimary,
        scrimColor = Color.Black.copy(alpha = 0.65f),
    ) {
        MussySheetSystemBars()
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 18.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (isEn) "Release Changelog" else "Nhật ký phiên bản",
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
                Text(
                    text = activeEntry.date,
                    style = MussyMonoStyle.copy(fontSize = 11.sp),
                    color = colors.textMuted,
                )
            }

            // Version jump chips
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(MussyChangelog.entries, key = { it.tag }) { entry ->
                    val selected = entry.tag == selectedTag
                    Box(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(if (selected) colors.accent.copy(alpha = 0.18f) else colors.bgRaised)
                            .border(
                                1.dp,
                                if (selected) colors.accent.copy(alpha = 0.55f) else colors.borderHairline,
                                CircleShape,
                            )
                            .clickable { selectedTag = entry.tag }
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    ) {
                        Text(
                            text = entry.tag,
                            style = MussyMonoStyle.copy(
                                fontSize = 12.sp,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            ),
                            color = if (selected) colors.accent else colors.textSecondary,
                        )
                    }
                }
            }

            HorizontalDivider(thickness = 1.dp, color = colors.borderHairline)

            LazyColumn(
                contentPadding = PaddingValues(bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                item(key = "title_${activeEntry.tag}") {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = if (isEn) activeEntry.titleEn else activeEntry.titleVi,
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = colors.textPrimary,
                        )
                        Text(
                            text = if (isEn) activeEntry.summaryEn else activeEntry.summaryVi,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
                }

                items(activeEntry.changes) { item ->
                    val (catLabel, catColor) = when (item.category) {
                        ChangelogCategory.FEATURE -> (if (isEn) "FEATURE" else "TÍNH NĂNG") to colors.accent
                        ChangelogCategory.UI -> (if (isEn) "UI / UX" else "GIAO DIỆN") to Color(0xFF38BDF8)
                        ChangelogCategory.FIX -> (if (isEn) "FIX" else "SỬA LỖI") to colors.statusPositive
                        ChangelogCategory.SYSTEM -> (if (isEn) "SYSTEM" else "HỆ THỐNG") to Color(0xFFA78BFA)
                    }
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(colors.bgRaised)
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = catLabel,
                            style = MussyBadgeStyle.copy(fontSize = 10.sp, letterSpacing = 0.6.sp),
                            color = catColor,
                        )
                        Text(
                            text = if (isEn) item.en else item.vi,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textPrimary,
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun StyledQrCodeCanvas(
    matrix: QrMatrix,
    showMussyBadge: Boolean,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    val darkInk = Color(0xFF17171B)
    val coral = Color(0xFFFF6B3D)

    Box(
        modifier = modifier
            .aspectRatio(1f)
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White)
            .padding(8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val n = matrix.size.coerceAtLeast(1)
            val quiet = 2
            val total = n + quiet * 2
            val cell = minOf(size.width, size.height) / total.toFloat()

            fun isFinder(r: Int, c: Int): Boolean =
                (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7)

            fun isCenterLogo(r: Int, c: Int): Boolean {
                if (!showMussyBadge) return false
                val half = n / 2.0
                return hypot(r + 0.5 - half, c + 0.5 - half) < n * 0.135
            }

            // Rounded data dots
            for (r in 0 until n) {
                for (c in 0 until n) {
                    if (isFinder(r, c) || isCenterLogo(r, c)) continue
                    if (matrix.get(r, c)) {
                        drawCircle(
                            color = darkInk,
                            radius = cell * 0.41f,
                            center = Offset((quiet + c + 0.5f) * cell, (quiet + r + 0.5f) * cell),
                        )
                    }
                }
            }

            // Stylized finder eyes with coral top-right accent core (1:1 Desktop SupportCard)
            val finders = listOf(
                quiet to quiet,
                (quiet + n - 7) to quiet,
                quiet to (quiet + n - 7),
            )
            finders.forEachIndexed { idx, (fx, fy) ->
                drawRoundRect(
                    color = darkInk,
                    topLeft = Offset((fx + 0.35f) * cell, (fy + 0.35f) * cell),
                    size = Size(6.3f * cell, 6.3f * cell),
                    cornerRadius = CornerRadius(1.7f * cell, 1.7f * cell),
                    style = Stroke(width = 0.95f * cell),
                )
                drawRoundRect(
                    color = if (idx == 1) coral else darkInk,
                    topLeft = Offset((fx + 2f) * cell, (fy + 2f) * cell),
                    size = Size(3f * cell, 3f * cell),
                    cornerRadius = CornerRadius(0.95f * cell, 0.95f * cell),
                )
            }
        }

        if (showMussyBadge) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFF141416))
                    .border(1.5.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                MussyLogoMark(size = 24.dp)
            }
        }
    }
}

internal fun copyToClipboard(context: Context, label: String, text: String) {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
    cm.setPrimaryClip(ClipData.newPlainText(label, text))
}
