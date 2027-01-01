package com.nguyentaiphat.mussy.feature.home

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nguyentaiphat.mussy.core.audio.OfflineDownloadManager
import com.nguyentaiphat.mussy.core.designsystem.component.MussyCircularDial
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.AppearanceSettings
import com.nguyentaiphat.mussy.core.model.BackgroundIntensity
import com.nguyentaiphat.mussy.core.model.BackgroundMode
import com.nguyentaiphat.mussy.core.model.MussyThemeMode
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.SurfaceStyle

@Composable
fun SettingsScreen(
    onBack: () -> Unit,
    onOpenLogin: () -> Unit,
    onOpenSoundStudio: () -> Unit = {},
    onOpenCarMode: () -> Unit = {},
    onOpenRecap: () -> Unit = {},
    contentBottomPadding: Dp = 0.dp,
    viewModel: SettingsViewModel = hiltViewModel(),
) {
    val appearance by viewModel.appearance.collectAsStateWithLifecycle()
    val quality by viewModel.streamQuality.collectAsStateWithLifecycle()
    val languageCode by viewModel.languageCode.collectAsStateWithLifecycle()
    val cacheLimitMb by viewModel.streamCacheLimitMb.collectAsStateWithLifecycle()
    val cacheStats by viewModel.cacheStats.collectAsStateWithLifecycle()
    val volumeKeySkip by viewModel.volumeKeySkipEnabled.collectAsStateWithLifecycle()
    val btAutoPlay by viewModel.btAutoPlayEnabled.collectAsStateWithLifecycle()
    val lyricsBtAutoSync by viewModel.lyricsBtAutoSyncEnabled.collectAsStateWithLifecycle()
    val lyricsBtOffsetMs by viewModel.lyricsBtOffsetMs.collectAsStateWithLifecycle()
    val autoUpdateEnabled by viewModel.autoUpdateCheckEnabled.collectAsStateWithLifecycle()
    val dsp by viewModel.dspSettings.collectAsStateWithLifecycle()
    val smart by viewModel.smartAudio.collectAsStateWithLifecycle()
    val account by viewModel.account.collectAsStateWithLifecycle()
    val lanSyncState by viewModel.lanSyncState.collectAsStateWithLifecycle()
    val pairedPeer by viewModel.pairedPeer.collectAsStateWithLifecycle()
    val discoveredPeers by viewModel.discoveredPeers.collectAsStateWithLifecycle()
    val liveFollowEnabled by viewModel.liveFollowEnabled.collectAsStateWithLifecycle()
    val apkUpdateState by viewModel.apkUpdateState.collectAsStateWithLifecycle()
    val syncBusy by viewModel.syncBusy.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val context = LocalContext.current
    val isEn = strings.langCode == "en"

    var showLanSheet by remember { mutableStateOf(false) }
    var showVietQrSheet by remember { mutableStateOf(false) }
    var showChangelogSheet by remember { mutableStateOf(false) }

    val exportSyncLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/json"),
    ) { uri ->
        if (uri != null) viewModel.exportSyncToUri(uri)
    }

    val importSyncLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri != null) viewModel.importSyncFromUri(uri)
    }

    if (showLanSheet) {
        LanSyncBottomSheet(
            isEn = isEn,
            lanState = lanSyncState,
            pairedPeer = pairedPeer,
            discoveredPeers = discoveredPeers,
            liveFollowEnabled = liveFollowEnabled,
            syncBusy = syncBusy,
            onAutoStartAndDiscover = viewModel::ensureLanSyncStartedAndDiscover,
            onDiscoverPeers = viewModel::discoverLanPeers,
            onStartServer = viewModel::startLanSyncServer,
            onStopServer = viewModel::stopLanSyncServer,
            onPairByPin = viewModel::pairLanByPin,
            onUnpair = viewModel::unpairLanPeer,
            onHandoffToPeer = viewModel::handoffPlaybackToPeer,
            onTwoWaySyncPaired = viewModel::twoWaySyncWithPairedPeer,
            onToggleLiveFollow = viewModel::setLiveFollowEnabled,
            onCopyUrl = { url ->
                copyToClipboard(context, "Mussy LAN Sync", url)
                viewModel.emitToast(if (isEn) "Copied LAN Sync URL" else "Đã sao chép đường dẫn đồng bộ LAN")
            },
            onDismiss = { showLanSheet = false },
        )
    }

    if (showVietQrSheet) {
        VietQrBottomSheet(
            isEn = isEn,
            onCopyAccount = {
                copyToClipboard(context, "TPBank Mussy", "10005025333")
                viewModel.emitToast(if (isEn) "Copied TPBank 10005025333" else "Đã sao chép STK TPBank 10005025333")
            },
            onDismiss = { showVietQrSheet = false },
        )
    }

    if (showChangelogSheet) {
        ChangelogBottomSheet(
            isEn = isEn,
            onDismiss = { showChangelogSheet = false },
        )
    }

    LaunchedEffect(Unit) {
        viewModel.refreshCacheStats()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas),
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Quay lại",
                    tint = colors.textPrimary,
                )
            }
            Text(
                text = strings.settingsTitle,
                style = MaterialTheme.typography.titleLarge,
                color = colors.textPrimary,
                modifier = Modifier.weight(1f),
            )
            if (appearance != AppearanceSettings()) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(onClick = viewModel::resetAppearance)
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(Icons.Rounded.RestartAlt, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                    Text(
                        text = strings.resetDefault,
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.accent,
                    )
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // 0. Sound Studio Flagship Entry Card
            item(key = "sec_sound_studio") {
                val isEn = strings.langCode == "en"
                val dspActive = !dsp.isPcmBypassable()
                val statusParts = buildList {
                    if (dspActive) {
                        add(if (isEn) "32-bit PCM DSP active" else "PCM DSP 32-bit đang bật")
                    } else {
                        add(if (isEn) "10-Band EQ · AutoEQ · 8D · Reverb" else "EQ 10 băng tần · AutoEQ · 8D · Reverb")
                    }
                    if (smart.crossfadeDurationSec > 0) add("Crossfade ${smart.crossfadeDurationSec}s")
                    if (smart.sponsorBlockEnabled) add("SponsorBlock")
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.bgCard)
                        .border(
                            1.dp,
                            if (dspActive) colors.accent.copy(alpha = 0.45f) else colors.borderHairline,
                            RoundedCornerShape(16.dp),
                        )
                        .clickable(onClick = onOpenSoundStudio)
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(42.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(colors.accent.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.GraphicEq,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Sound Studio",
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.textPrimary,
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = statusParts.joinToString(" · "),
                            style = MaterialTheme.typography.bodySmall,
                            color = if (dspActive) colors.accent else colors.textSecondary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                        contentDescription = null,
                        tint = colors.textMuted,
                        modifier = Modifier.size(22.dp),
                    )
                }
            }

            // 0b. Display Language (Live VI / EN with zero restart)
            item(key = "sec_language") {
                SettingsCard(
                    title = strings.displayLanguageTitle,
                    subtitle = strings.displayLanguageDesc,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        listOf(
                            "vi" to "Tiếng Việt",
                            "en" to "English",
                        ).forEach { (code, label) ->
                            val selected = languageCode == code
                            Text(
                                text = label,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                ),
                                color = if (selected) colors.accent else colors.textMuted,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { viewModel.setLanguageCode(code) }
                                    .padding(horizontal = 4.dp, vertical = 6.dp),
                            )
                        }
                    }
                }
            }

            // 1. Theme Mode (System Default / Dark / OLED / Light)
            item(key = "sec_theme") {
                SettingsCard(
                    title = strings.themeModeTitle,
                    subtitle = strings.themeModeDesc,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        listOf(
                            MussyThemeMode.SYSTEM to strings.themeSystem,
                            MussyThemeMode.DARK to strings.themeDark,
                            MussyThemeMode.OLED to strings.themeOled,
                            MussyThemeMode.LIGHT to strings.themeLight,
                        ).forEach { (mode, label) ->
                            val selected = appearance.themeMode == mode
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (selected) colors.accent.copy(alpha = 0.16f) else colors.bgRaised)
                                    .clickable { viewModel.setThemeMode(mode) }
                                    .padding(vertical = 10.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                    ),
                                    color = if (selected) colors.accent else colors.textSecondary,
                                    maxLines = 1,
                                    softWrap = false,
                                )
                            }
                        }
                    }
                }
            }

            // 2. Audio Stream Quality (moved from Home top bar)
            item(key = "sec_audio_quality") {
                val isEn = strings.langCode == "en"
                SettingsCard(
                    title = strings.audioQualityTitle,
                    subtitle = strings.audioQualityDesc,
                ) {
                    val options = listOf(
                        Triple(
                            StreamQuality.HIGH_OPUS,
                            "OPUS Hi-Fi",
                            if (isEn) "Prefer Opus 128–160 kbps · High detail" else "Ưu tiên Opus 128–160 kbps · Chi tiết cao",
                        ),
                        Triple(
                            StreamQuality.HIGH_AAC,
                            "AAC Hi-Fi",
                            if (isEn) "Prefer AAC M4A · Maximum compatibility" else "Ưu tiên AAC M4A · Tương thích tối đa",
                        ),
                        Triple(
                            StreamQuality.MEDIUM,
                            if (isEn) "Balanced" else "Trung bình",
                            if (isEn) "Balance audio fidelity and mobile data" else "Cân bằng chất lượng và lưu lượng 4G/5G",
                        ),
                        Triple(
                            StreamQuality.LOW,
                            if (isEn) "Data Saver" else "Tiết kiệm dữ liệu",
                            if (isEn) "Lower bitrate for weak networks" else "Bitrate thấp cho mạng yếu",
                        ),
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        options.forEach { (q, title, desc) ->
                            val selected = quality == q
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { viewModel.setStreamQuality(q) }
                                    .padding(horizontal = 8.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = title,
                                        style = MaterialTheme.typography.bodyMedium.copy(
                                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                        ),
                                        color = if (selected) colors.accent else colors.textPrimary,
                                    )
                                    Text(
                                        text = desc,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textMuted,
                                    )
                                }
                                if (selected) {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = null,
                                        tint = colors.accent,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 3. Background Studio (Dynamic / Static / Solid + Intensity)
            item(key = "sec_backdrop") {
                val isEn = strings.langCode == "en"
                SettingsCard(
                    title = strings.backdropTitle,
                    subtitle = strings.backdropDesc,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        listOf(
                            Triple(BackgroundMode.DYNAMIC, if (isEn) "Dynamic" else "Nền động", if (isEn) "Gentle drift" else "Trôi nhẹ"),
                            Triple(BackgroundMode.STATIC, if (isEn) "Static Art" else "Ảnh tĩnh", if (isEn) "Color wash" else "Ánh màu"),
                            Triple(BackgroundMode.SOLID, if (isEn) "Solid" else "Nền trơn", if (isEn) "Minimal" else "Tối giản"),
                        ).forEach { (mode, title, desc) ->
                            val selected = appearance.backgroundMode == mode
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(if (selected) colors.accent.copy(alpha = 0.14f) else colors.bgRaised)
                                    .clickable { viewModel.setBackgroundMode(mode) }
                                    .padding(10.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(34.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(
                                            when (mode) {
                                                BackgroundMode.DYNAMIC -> Brush.linearGradient(
                                                    listOf(Color(0xFFFF6B3D), Color(0xFF6366F1)),
                                                )
                                                BackgroundMode.STATIC -> Brush.linearGradient(
                                                    listOf(Color(0xCCFF6B3D), Color(0xFF1E1E24)),
                                                )
                                                BackgroundMode.SOLID -> Brush.linearGradient(
                                                    listOf(colors.bgCanvasSolid, colors.bgCanvasSolid),
                                                )
                                            },
                                        ),
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = title,
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                    ),
                                    color = if (selected) colors.accent else colors.textPrimary,
                                    maxLines = 1,
                                )
                                Text(
                                    text = desc,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.textMuted,
                                    maxLines = 1,
                                )
                            }
                        }
                    }

                    if (appearance.backgroundMode != BackgroundMode.SOLID) {
                        Spacer(Modifier.height(12.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = if (isEn) "Backdrop intensity" else "Độ đậm màu nền",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                color = colors.textSecondary,
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                listOf(
                                    BackgroundIntensity.SUBTLE to if (isEn) "Subtle" else "Nhẹ",
                                    BackgroundIntensity.BALANCED to if (isEn) "Balanced" else "Vừa",
                                    BackgroundIntensity.VIVID to if (isEn) "Vivid" else "Đậm",
                                ).forEach { (level, label) ->
                                    val selected = appearance.backgroundIntensity == level
                                    Text(
                                        text = label,
                                        style = MaterialTheme.typography.labelMedium.copy(
                                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                        ),
                                        color = if (selected) colors.accent else colors.textMuted,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .clickable { viewModel.setBackgroundIntensity(level) }
                                            .padding(horizontal = 6.dp, vertical = 4.dp),
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = strings.auroraShaderTitle,
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.textPrimary,
                                )
                                Text(
                                    text = strings.auroraShaderDesc,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.textMuted,
                                )
                            }
                            Switch(
                                checked = appearance.auroraShaderEnabled,
                                onCheckedChange = viewModel::setAuroraShaderEnabled,
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = colors.accentInk,
                                    checkedTrackColor = colors.accent,
                                ),
                            )
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(18.dp)
                                .clip(CircleShape)
                                .background(colors.accent)
                                .border(1.dp, colors.textPrimary.copy(alpha = 0.25f), CircleShape),
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = strings.dynamicAccentTitle,
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                            Text(
                                text = strings.dynamicAccentDesc,
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textMuted,
                            )
                        }
                        Switch(
                            checked = appearance.dynamicAccentEnabled,
                            onCheckedChange = viewModel::setDynamicAccentEnabled,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.accentInk,
                                checkedTrackColor = colors.accent,
                            ),
                        )
                    }
                }
            }

            // 4. Glass & Transparency Studio (Live Preview + 4 Styles + Opacity & Blur Circular Dials)
            item(key = "sec_transparency") {
                val isEn = strings.langCode == "en"
                SettingsCard(
                    title = strings.transparencyTitle,
                    subtitle = strings.transparencyDesc,
                ) {
                    // Live Surface Preview (port of Desktop SettingsAppearanceSection live preview)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(
                                Brush.linearGradient(
                                    colors = if (colors.isDark) {
                                        listOf(Color(0xFF8C2512), Color(0xFF2B1328), Color(0xFF2D1B69))
                                    } else {
                                        listOf(Color(0xFFFFB296), Color(0xFFF3D8E6), Color(0xFFC5D5FF))
                                    },
                                ),
                            )
                            .padding(12.dp),
                    ) {
                        val previewCardAlpha = colors.surfaceAlpha
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.bgCardSolid.copy(alpha = previewCardAlpha))
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Icon(Icons.Rounded.Layers, null, tint = colors.accent, modifier = Modifier.size(18.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (isEn) "Live surface preview" else "Khung thẻ xem trước",
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.textPrimary,
                                )
                                Text(
                                    text = if (isEn) "Opacity ${appearance.surfaceOpacity}% · Blur ${colors.effectiveBlurDp}dp" else "Đục ${appearance.surfaceOpacity}% · Blur ${colors.effectiveBlurDp}dp",
                                    style = MussyMonoStyle,
                                    color = colors.textSecondary,
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .width(22.dp)
                                    .height(8.dp)
                                    .clip(CircleShape)
                                    .background(colors.accent),
                            )
                        }
                    }

                    Spacer(Modifier.height(12.dp))

                    // 4 Surface Styles (2x2 clean grid)
                    val styles = listOf(
                        SurfaceStyle.GLASS to if (isEn) "Glass" else "Kính trong",
                        SurfaceStyle.FROSTED to if (isEn) "Frosted" else "Kính mờ nổi",
                        SurfaceStyle.OUTLINE to if (isEn) "Outline" else "Viền nét nhẹ",
                        SurfaceStyle.MATTE to if (isEn) "Matte" else "Phẳng đặc",
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        styles.forEach { (style, label) ->
                            val selected = appearance.surfaceStyle == style
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(if (selected) colors.accent.copy(alpha = 0.16f) else colors.bgRaised)
                                    .clickable { viewModel.setSurfaceStyle(style) }
                                    .padding(vertical = 8.dp, horizontal = 4.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelSmall.copy(
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                    ),
                                    color = if (selected) colors.accent else colors.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }

                    Spacer(Modifier.height(14.dp))

                    // Interactive 270-degree Circular Rotary Dials for Opacity & Blur (zero linear sliders)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        MussyCircularDial(
                            label = if (isEn) "Surface opacity" else "Độ đục bề mặt",
                            value = appearance.surfaceOpacity,
                            valueRange = 15..100,
                            valueText = "${appearance.surfaceOpacity}%",
                            step = 5,
                            onValueChange = viewModel::setSurfaceOpacity,
                            modifier = Modifier.weight(1f),
                        )
                        MussyCircularDial(
                            label = if (isEn) "Glass blur" else "Độ nhòe kính",
                            value = appearance.surfaceBlur,
                            valueRange = 0..32,
                            valueText = "${appearance.surfaceBlur} dp",
                            step = 2,
                            onValueChange = viewModel::setSurfaceBlur,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            // 4b. Offline Downloads & Bounded LRU Stream Cache
            item(key = "sec_offline_cache") {
                SettingsCard(
                    title = strings.offlineCacheTitle,
                    subtitle = strings.offlineCacheDesc,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column {
                            Text(
                                text = "${strings.tabDownloads}: ${cacheStats.downloadedCount}",
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.textSecondary,
                            )
                            Text(
                                text = OfflineDownloadManager.formatBytes(cacheStats.downloadedBytes),
                                style = MussyMonoStyle.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = "LRU Stream Cache",
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.textSecondary,
                            )
                            Text(
                                text = "${OfflineDownloadManager.formatBytes(cacheStats.streamCacheBytes)} / $cacheLimitMb MB",
                                style = MussyMonoStyle.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accent,
                            )
                        }
                    }

                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = strings.streamCacheLimit,
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textMuted,
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        listOf(256 to "256 MB", 512 to "512 MB", 1024 to "1 GB", 2048 to "2 GB").forEach { (mb, label) ->
                            val selected = cacheLimitMb == mb
                            Text(
                                text = label,
                                style = MussyMonoStyle.copy(
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                ),
                                color = if (selected) colors.accent else colors.textMuted,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { viewModel.setStreamCacheLimitMb(mb) }
                                    .padding(horizontal = 4.dp, vertical = 4.dp),
                            )
                        }
                    }

                    Spacer(Modifier.height(12.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.bgRaised)
                                .clickable(onClick = viewModel::clearStreamCache)
                                .padding(horizontal = 10.dp, vertical = 9.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.DeleteOutline, null, tint = colors.textSecondary, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = strings.clearStreamCache,
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        if (cacheStats.downloadedCount > 0) {
                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.statusNegative.copy(alpha = 0.12f))
                                    .clickable(onClick = viewModel::clearAllDownloads)
                                    .padding(horizontal = 10.dp, vertical = 9.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Rounded.DeleteOutline, null, tint = colors.statusNegative, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(5.dp))
                                Text(
                                    text = strings.clearDownloads,
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.statusNegative,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }
            }

            // 4c. Car Mode, Android Auto, Glance Widgets & Hardware Controls
            item(key = "sec_driving_hardware") {
                val isEn = strings.langCode == "en"
                SettingsCard(
                    title = if (isEn) "Car Mode & Hardware Controls" else "Chế độ Lái xe & Phím cứng",
                    subtitle = if (isEn) {
                        "Oversized driver UI, Android Auto media library, 4 Glance Home Widgets, volume-key skip & Bluetooth Auto-Play."
                    } else {
                        "Giao diện lái xe nút lớn, Android Auto, 4 mẫu Widget màn hình chính, nhấn giữ phím âm lượng chuyển bài & tự phát Bluetooth."
                    },
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(colors.accent.copy(alpha = 0.14f))
                            .clickable(onClick = onOpenCarMode)
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(Icons.Rounded.DirectionsCar, null, tint = colors.accent, modifier = Modifier.size(22.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isEn) "Launch Car Mode" else "Mở Chế độ Lái xe (Car Mode)",
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accent,
                            )
                            Text(
                                text = if (isEn) "High-contrast 96dp controls · Keep screen awake" else "Nút bấm lớn 96dp tương phản cao · Giữ sáng màn hình",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textSecondary,
                            )
                        }
                        Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = colors.accent, modifier = Modifier.size(20.dp))
                    }

                    Spacer(Modifier.height(12.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isEn) "Volume-Key Long-Press Track Skip" else "Nhấn giữ phím âm lượng để chuyển bài",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                            Text(
                                text = if (isEn) "Hold Vol+ for Next, Vol- for Previous (tap still adjusts volume)." else "Giữ Tăng âm để bài tiếp, Giảm âm để bài trước (bấm nhanh vẫn chỉnh âm lượng).",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textMuted,
                            )
                        }
                        Switch(
                            checked = volumeKeySkip,
                            onCheckedChange = viewModel::setVolumeKeySkipEnabled,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.accentInk,
                                checkedTrackColor = colors.accent,
                            ),
                        )
                    }

                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isEn) "Bluetooth Auto-Play" else "Tự động phát khi kết nối Bluetooth",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                            Text(
                                text = if (isEn) "Automatically resume playback when Bluetooth headphones or car audio connect." else "Tự động phát tiếp nhạc ngay khi tai nghe hoặc loa xe Bluetooth kết nối.",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textMuted,
                            )
                        }
                        Switch(
                            checked = btAutoPlay,
                            onCheckedChange = viewModel::setBtAutoPlayEnabled,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.accentInk,
                                checkedTrackColor = colors.accent,
                            ),
                        )
                    }

                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isEn) "Bluetooth Lyrics Latency Sync" else "Tự bù trễ lời bài hát Bluetooth",
                                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                            )
                            Text(
                                text = if (isEn) {
                                    "Automatically offsets synced lyrics by −${lyricsBtOffsetMs}ms when listening on Bluetooth headphones."
                                } else {
                                    "Tự lùi nhẹ lời bài hát −${lyricsBtOffsetMs}ms khi đeo tai nghe/loa Bluetooth để khớp khít nhịp."
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.textMuted,
                            )
                        }
                        Switch(
                            checked = lyricsBtAutoSync,
                            onCheckedChange = viewModel::setLyricsBtAutoSyncEnabled,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.accentInk,
                                checkedTrackColor = colors.accent,
                            ),
                        )
                    }

                    if (lyricsBtAutoSync) {
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            listOf(100, 150, 180, 220, 280, 350).forEach { ms ->
                                val selected = lyricsBtOffsetMs == ms
                                Text(
                                    text = "${ms}ms",
                                    style = MussyMonoStyle.copy(
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    ),
                                    color = if (selected) colors.accent else colors.textMuted,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { viewModel.setLyricsBtOffsetMs(ms) }
                                        .padding(horizontal = 4.dp, vertical = 3.dp),
                                )
                            }
                        }
                    }
                }
            }

            // 5. YouTube Music Account
            item(key = "sec_account") {
                val isEn = strings.langCode == "en"
                SettingsCard(
                    title = strings.ytmAccountTitle,
                    subtitle = if (account.authenticated) {
                        account.email ?: account.name ?: if (isEn) "Connected to YouTube Music session." else "Đã kết nối phiên YouTube Music."
                    } else {
                        if (isEn) "Sign in for 2-way Liked Songs, Playlists & History sync." else "Đăng nhập để đồng bộ Bài đã thích, Playlist và Lịch sử 2 chiều."
                    },
                ) {
                    if (account.authenticated) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.statusNegative.copy(alpha = 0.12f))
                                .clickable(onClick = viewModel::logout)
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.AutoMirrored.Rounded.Logout, null, tint = colors.statusNegative, modifier = Modifier.size(17.dp))
                            Text(
                                text = strings.signOutYtm,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.statusNegative,
                            )
                        }
                    } else {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.ctaPrimaryBg)
                                .clickable(onClick = onOpenLogin)
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.AutoMirrored.Rounded.Login, null, tint = colors.ctaPrimaryInk, modifier = Modifier.size(17.dp))
                            Text(
                                text = strings.signInYtm,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.ctaPrimaryInk,
                            )
                        }
                    }
                }
            }

            // 5b. Recap Studio & Sound DNA
            item(key = "sec_recap") {
                SettingsRecapCard(
                    isEn = isEn,
                    onOpenRecap = onOpenRecap,
                )
            }

            // 5c. Sync & Backup (.mussy-sync.json + Wi-Fi LAN QR Bridge)
            item(key = "sec_sync_backup") {
                SettingsSyncBackupCard(
                    isEn = isEn,
                    syncBusy = syncBusy,
                    lanRunning = lanSyncState.running,
                    pairedPeerName = pairedPeer?.deviceName,
                    onExportJson = { exportSyncLauncher.launch("mussy-backup.mussy-sync.json") },
                    onImportJson = { importSyncLauncher.launch(arrayOf("application/json", "*/*")) },
                    onOpenLanSync = { showLanSheet = true },
                )
            }

            // 6. About, GitHub Releases APK Updater, Bilingual Changelog & VietQR Support
            item(key = "sec_about_updater_support") {
                SettingsAboutUpdaterSupportCard(
                    isEn = isEn,
                    updateState = apkUpdateState,
                    autoUpdateEnabled = autoUpdateEnabled,
                    onToggleAutoUpdate = viewModel::setAutoUpdateCheckEnabled,
                    onCheckUpdate = { viewModel.checkForAppUpdate() },
                    onDownloadUpdate = viewModel::downloadAppUpdate,
                    onInstallUpdate = viewModel::installDownloadedApk,
                    onOpenChangelog = { showChangelogSheet = true },
                    onOpenVietQr = { showVietQrSheet = true },
                    onCopyText = { text, toast ->
                        copyToClipboard(context, "Mussy", text)
                        viewModel.emitToast(toast)
                    },
                )
            }

            item(key = "settings_bottom_spacer") {
                Spacer(Modifier.height(contentBottomPadding + 24.dp))
            }
        }
    }
}

@Composable
private fun SettingsCard(
    title: String,
    subtitle: String,
    content: @Composable () -> Unit,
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
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )
        Spacer(Modifier.height(12.dp))
        content()
    }
}
