package com.nguyentaiphat.mussy.feature.soundstudio

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.BluetoothAudio
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nguyentaiphat.mussy.core.designsystem.component.MussyCircularDial
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.TrackListSkeleton
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.ALL_SPONSORBLOCK_CATEGORIES
import com.nguyentaiphat.mussy.core.model.EQ_BAND_LABELS
import com.nguyentaiphat.mussy.core.model.SleepTimerMode
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SoundStudioScreen(
    onBack: () -> Unit,
    initialTab: SoundStudioTab = SoundStudioTab.FX,
    contentBottomPadding: Dp = 0.dp,
    viewModel: SoundStudioViewModel = hiltViewModel(),
) {
    val dsp by viewModel.dspSettings.collectAsStateWithLifecycle()
    val smart by viewModel.smartAudio.collectAsStateWithLifecycle()
    val btProfiles by viewModel.bluetoothProfiles.collectAsStateWithLifecycle()
    val activeDevice by viewModel.activeDevice.collectAsStateWithLifecycle()
    val sleepTimer by viewModel.sleepTimer.collectAsStateWithLifecycle()
    val autoEqQuery by viewModel.autoEqQuery.collectAsStateWithLifecycle()
    val autoEqResults by viewModel.autoEqResults.collectAsStateWithLifecycle()
    val autoEqLoading by viewModel.autoEqLoading.collectAsStateWithLifecycle()
    val autoEqApplyingPath by viewModel.autoEqApplyingPath.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current

    var selectedTab by rememberSaveable(initialTab) { mutableStateOf(initialTab) }
    val listState = rememberLazyListState()

    LaunchedEffect(selectedTab) {
        listState.scrollToItem(0)
    }

    val activeChainTags = buildList {
        if (dsp.eqEnabled) add("EQ")
        if (dsp.spatialEnabled) add("3D")
        if (abs(dsp.balance) > 0.02f) add("L/R")
        if (dsp.eightDEnabled) add("8D")
        if (dsp.reverbEnabled) add("Reverb")
        if (dsp.delayEnabled) add("Delay")
        if (dsp.loudnessEnabled) add("Loudness")
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas),
    ) {
        // Top Console Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Quay lại", tint = colors.textPrimary)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Sound Studio",
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(if (activeChainTags.isEmpty()) colors.textMuted.copy(alpha = 0.5f) else colors.accent),
                    )
                    Text(
                        text = if (activeChainTags.isEmpty()) {
                            "Bit-Exact Bypass · Âm thanh thuần khiết"
                        } else {
                            "PCM 32-bit · ${activeChainTags.joinToString(" → ")}"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = if (activeChainTags.isEmpty()) colors.textMuted else colors.accent,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(onClick = viewModel::resetAllDsp)
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Icon(Icons.Rounded.RestartAlt, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                Text(
                    text = "Đặt lại",
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.accent,
                )
            }
        }

        // Borderless Orange-Text Studio Tab Bar (zero frames!)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SoundStudioTab.entries.forEach { tab ->
                val active = selectedTab == tab
                Column(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { selectedTab = tab }
                        .padding(vertical = 6.dp, horizontal = 2.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = tab.label,
                        style = MaterialTheme.typography.bodyMedium.copy(
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        ),
                        color = if (active) colors.accent else colors.textMuted,
                    )
                }
            }
        }

        HorizontalDivider(thickness = 1.dp, color = colors.borderHairline)

        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            when (selectedTab) {
                SoundStudioTab.FX -> {
                    // 1. Spatial 3D & Stereo Balance (2 spacious frameless dials side-by-side)
                    item(key = "fx_spatial") {
                        StudioRackCard(
                            title = "Không gian 3D & Cân bằng",
                            subtitle = "Mở rộng trường âm Mid/Side và cân bằng kênh Trái/Phải.",
                            checked = dsp.spatialEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(spatialEnabled = on) } },
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                            ) {
                                MussyCircularDial(
                                    label = "Độ rộng 3D",
                                    value = (dsp.spatialWidth * 100f).roundToInt(),
                                    valueRange = 0..200,
                                    valueText = "${(dsp.spatialWidth * 100f).roundToInt()}%",
                                    step = 10,
                                    dialSize = 116.dp,
                                    showCardFrame = false,
                                    enabled = dsp.spatialEnabled,
                                    onValueChange = { pct ->
                                        viewModel.updateDsp { it.copy(spatialEnabled = true, spatialWidth = pct / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                MussyCircularDial(
                                    label = "Cân bằng L/R",
                                    value = (dsp.balance * 100f).roundToInt(),
                                    valueRange = -100..100,
                                    valueText = when {
                                        dsp.balance < -0.02f -> "L ${(-dsp.balance * 100).roundToInt()}"
                                        dsp.balance > 0.02f -> "R ${(dsp.balance * 100).roundToInt()}"
                                        else -> "Giữa"
                                    },
                                    step = 10,
                                    dialSize = 116.dp,
                                    bipolar = true,
                                    showCardFrame = false,
                                    enabled = dsp.spatialEnabled || abs(dsp.balance) > 0.005f,
                                    onValueChange = { b ->
                                        viewModel.updateDsp { it.copy(balance = b / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }

                    // 2. 8D Binaural (Balanced 2-column split: spacious dial left + direction & speed picks right)
                    item(key = "fx_8d") {
                        StudioRackCard(
                            title = "Âm thanh 8D Binaural",
                            subtitle = "Xoay vòng 360° theo đầu Brown & Duda (tối ưu với tai nghe).",
                            checked = dsp.eightDEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(eightDEnabled = on) } },
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                MussyCircularDial(
                                    label = "Chu kỳ xoay",
                                    value = dsp.eightDPeriodSec.roundToInt(),
                                    valueRange = 3..30,
                                    valueText = "${dsp.eightDPeriodSec.roundToInt()}s",
                                    step = 1,
                                    dialSize = 112.dp,
                                    showCardFrame = false,
                                    enabled = dsp.eightDEnabled,
                                    onValueChange = { sec ->
                                        viewModel.updateDsp { it.copy(eightDEnabled = true, eightDPeriodSec = sec.toFloat()) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Text("Chiều xoay", style = MussyBadgeStyle, color = colors.textMuted)
                                    listOf(
                                        "left_to_right" to "Trái → Phải",
                                        "right_to_left" to "Phải → Trái",
                                    ).forEach { (id, label) ->
                                        StudioPresetRow(
                                            label = label,
                                            meta = null,
                                            selected = dsp.eightDDirection == id,
                                            moduleEnabled = dsp.eightDEnabled,
                                            onClick = {
                                                viewModel.updateDsp { it.copy(eightDEnabled = true, eightDDirection = id) }
                                            },
                                        )
                                    }
                                    Spacer(Modifier.height(2.dp))
                                    Text("Tốc độ nhanh", style = MussyBadgeStyle, color = colors.textMuted)
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        listOf(6 to "6s", 10 to "10s", 18 to "18s").forEach { (sec, lbl) ->
                                            StudioPadChip(
                                                label = lbl,
                                                selected = dsp.eightDPeriodSec.roundToInt() == sec,
                                                moduleEnabled = dsp.eightDEnabled,
                                                mono = true,
                                                onClick = {
                                                    viewModel.updateDsp { it.copy(eightDEnabled = true, eightDPeriodSec = sec.toFloat()) }
                                                },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 3. Schroeder 4-Preset Reverb (Balanced 2-column split: dial left + 4 room acoustics right)
                    item(key = "fx_reverb") {
                        StudioRackCard(
                            title = "Reverb (Tiếng vang không gian)",
                            subtitle = "Thuật toán Schroeder/Freeverb 4 phòng vang chuẩn phòng thu.",
                            checked = dsp.reverbEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(reverbEnabled = on) } },
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                MussyCircularDial(
                                    label = "Độ vang (Mix)",
                                    value = (dsp.reverbMix * 100f).roundToInt(),
                                    valueRange = 0..100,
                                    valueText = "${(dsp.reverbMix * 100f).roundToInt()}%",
                                    step = 5,
                                    dialSize = 112.dp,
                                    showCardFrame = false,
                                    enabled = dsp.reverbEnabled,
                                    onValueChange = { pct ->
                                        viewModel.updateDsp { it.copy(reverbEnabled = true, reverbMix = pct / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Text("Không gian phòng", style = MussyBadgeStyle, color = colors.textMuted)
                                    listOf(
                                        Triple("room", "Phòng thu", "0.9s"),
                                        Triple("hall", "Hội trường", "2.4s"),
                                        Triple("plate", "Plate Studio", "1.8s"),
                                        Triple("cathedral", "Nhà thờ lớn", "4.2s"),
                                    ).forEach { (id, label, decay) ->
                                        StudioPresetRow(
                                            label = label,
                                            meta = decay,
                                            selected = dsp.reverbPreset == id,
                                            moduleEnabled = dsp.reverbEnabled,
                                            onClick = {
                                                viewModel.updateDsp { it.copy(reverbEnabled = true, reverbPreset = id) }
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // 4. Stereo Feedback Delay (Spacious 2-col Row 1 + Balanced Row 2 with musical delay presets — ZERO squashing!)
                    item(key = "fx_delay") {
                        StudioRackCard(
                            title = "Stereo Delay (Tiếng vọng)",
                            subtitle = "Bộ lọc ấm 3.2 kHz trong vòng hồi tiếp analog.",
                            checked = dsp.delayEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(delayEnabled = on) } },
                        ) {
                            // Row 1: Time + Feedback (2 generous 112dp dials — zero cramping!)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                            ) {
                                MussyCircularDial(
                                    label = "Thời gian trễ",
                                    value = dsp.delayTimeMs.roundToInt(),
                                    valueRange = 40..1000,
                                    valueText = "${dsp.delayTimeMs.roundToInt()}ms",
                                    step = 20,
                                    dialSize = 112.dp,
                                    showCardFrame = false,
                                    enabled = dsp.delayEnabled,
                                    onValueChange = { ms ->
                                        viewModel.updateDsp { it.copy(delayEnabled = true, delayTimeMs = ms.toFloat()) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                MussyCircularDial(
                                    label = "Hồi tiếp",
                                    value = (dsp.delayFeedback * 100f).roundToInt(),
                                    valueRange = 0..85,
                                    valueText = "${(dsp.delayFeedback * 100f).roundToInt()}%",
                                    step = 5,
                                    dialSize = 112.dp,
                                    showCardFrame = false,
                                    enabled = dsp.delayEnabled,
                                    onValueChange = { fb ->
                                        viewModel.updateDsp { it.copy(delayEnabled = true, delayFeedback = fb / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                            }

                            Spacer(Modifier.height(10.dp))
                            HorizontalDivider(thickness = 1.dp, color = colors.borderHairline.copy(alpha = 0.6f))
                            Spacer(Modifier.height(10.dp))

                            // Row 2: Mix dial on left + 4 musical studio presets on right
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                MussyCircularDial(
                                    label = "Độ trộn (Mix)",
                                    value = (dsp.delayMix * 100f).roundToInt(),
                                    valueRange = 0..100,
                                    valueText = "${(dsp.delayMix * 100f).roundToInt()}%",
                                    step = 5,
                                    dialSize = 108.dp,
                                    showCardFrame = false,
                                    enabled = dsp.delayEnabled,
                                    onValueChange = { mix ->
                                        viewModel.updateDsp { it.copy(delayEnabled = true, delayMix = mix / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Text("Preset nhanh", style = MussyBadgeStyle, color = colors.textMuted)
                                    data class DelayPreset(val label: String, val ms: Float, val fb: Float, val mix: Float)
                                    listOf(
                                        DelayPreset("Slapback", 120f, 0.22f, 0.22f),
                                        DelayPreset("Echo nhẹ", 240f, 0.34f, 0.26f),
                                        DelayPreset("Ambient", 380f, 0.48f, 0.32f),
                                        DelayPreset("Dub Hall", 520f, 0.62f, 0.38f),
                                    ).forEach { p ->
                                        StudioPresetRow(
                                            label = p.label,
                                            meta = "${p.ms.roundToInt()}ms",
                                            selected = abs(dsp.delayTimeMs - p.ms) <= 15f,
                                            moduleEnabled = dsp.delayEnabled,
                                            onClick = {
                                                viewModel.updateDsp {
                                                    it.copy(
                                                        delayEnabled = true,
                                                        delayTimeMs = p.ms,
                                                        delayFeedback = p.fb,
                                                        delayMix = p.mix,
                                                    )
                                                }
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // 5. Loudness Compressor + Soft-Clipper (compact toggle card, zero empty gap)
                    item(key = "fx_dynamics") {
                        StudioRackCard(
                            title = "Cân bằng âm lượng (Loudness)",
                            subtitle = "Nén mềm -16 dBFS + chống méo C¹ Soft-Clipper giúp âm lượng đồng đều.",
                            checked = dsp.loudnessEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(loudnessEnabled = on) } },
                            content = null,
                        )
                    }
                }

                SoundStudioTab.EQ -> {
                    // 1. 10-Band Equalizer with live glowing response curve + 7 presets + balanced Preamp row
                    item(key = "eq_main") {
                        StudioRackCard(
                            title = "10-Band Equalizer (RBJ Biquad)",
                            subtitle = dsp.autoeqProfileName?.let { "AutoEQ: $it" }
                                ?: "31 Hz – 16 kHz · Xử lý PCM 32-bit trực tiếp.",
                            checked = dsp.eqEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(eqEnabled = on) } },
                        ) {
                            // 7 tactile console preset pads
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(7.dp),
                                verticalArrangement = Arrangement.spacedBy(7.dp),
                            ) {
                                listOf(
                                    "flat" to "Phẳng",
                                    "bass_boost" to "Tăng Bass",
                                    "vocal" to "Giọng hát",
                                    "acoustic" to "Acoustic",
                                    "electronic" to "Electronic",
                                    "rock" to "Rock",
                                    "late_night" to "Đêm muộn",
                                ).forEach { (id, label) ->
                                    StudioPadChip(
                                        label = label,
                                        selected = dsp.presetId == id,
                                        moduleEnabled = dsp.eqEnabled,
                                        onClick = { viewModel.applyEqPreset(id) },
                                    )
                                }
                            }

                            Spacer(Modifier.height(14.dp))

                            // 10-band interactive vertical EQ sliders with live smooth frequency curve behind
                            val bands = dsp.normalizedBands()
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(192.dp),
                            ) {
                                EqCurveOverlay(
                                    bands = bands,
                                    enabled = dsp.eqEnabled,
                                    accent = colors.accent,
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .padding(top = 18.dp, bottom = 18.dp),
                                )
                                Row(
                                    modifier = Modifier.fillMaxSize(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    for (i in 0 until 10) {
                                        VerticalEqBandFader(
                                            freqLabel = EQ_BAND_LABELS[i],
                                            gainDb = bands[i],
                                            enabled = dsp.eqEnabled,
                                            onGainChange = { g -> viewModel.setEqBand(i, g) },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                            }

                            Spacer(Modifier.height(12.dp))
                            HorizontalDivider(thickness = 1.dp, color = colors.borderHairline.copy(alpha = 0.6f))
                            Spacer(Modifier.height(10.dp))

                            // Balanced Preamp split row (dial left + gain info & reset flat right)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                val preampTenths = (dsp.preampDb * 10f).roundToInt()
                                MussyCircularDial(
                                    label = "Preamp (dB)",
                                    value = preampTenths,
                                    valueRange = -120..120,
                                    valueText = String.format(Locale.US, "%+.1f", preampTenths / 10f),
                                    step = 5,
                                    dialSize = 104.dp,
                                    bipolar = true,
                                    showCardFrame = false,
                                    enabled = dsp.eqEnabled,
                                    onValueChange = { t ->
                                        viewModel.updateDsp { it.copy(eqEnabled = true, preampDb = t / 10f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Text("Headroom & Preamp", style = MussyBadgeStyle, color = colors.textMuted)
                                    Text(
                                        text = "Giảm nhẹ Preamp khi tăng Bass mạnh để giữ độ trong trẻo tối đa.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                    )
                                    Text(
                                        text = "Đưa về 0.0 dB · Phẳng",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.accent,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .clickable { viewModel.applyEqPreset("flat") }
                                            .padding(vertical = 4.dp),
                                    )
                                }
                            }
                        }
                    }

                    // 2. AutoEQ Online Headphone Calibration
                    item(key = "eq_autoeq") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(18.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(18.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Rounded.Headphones, null, tint = colors.accent, modifier = Modifier.size(20.dp))
                                Column {
                                    Text("AutoEQ Tai nghe (Online)", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                                    Text(
                                        text = "Kho hiệu chỉnh >5.000 mẫu tai nghe từ jaakkopasanen/AutoEq.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(42.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.bgRaised)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp))
                                    .padding(horizontal = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(Icons.Rounded.Search, null, tint = colors.textMuted, modifier = Modifier.size(18.dp))
                                Box(modifier = Modifier.weight(1f)) {
                                    if (autoEqQuery.isEmpty()) {
                                        Text(
                                            text = "VD: AirPods Pro, WH-1000XM5, Moondrop…",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.textMuted,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    BasicTextField(
                                        value = autoEqQuery,
                                        onValueChange = viewModel::onAutoEqQueryChange,
                                        singleLine = true,
                                        textStyle = MaterialTheme.typography.bodySmall.copy(color = colors.textPrimary),
                                        cursorBrush = SolidColor(colors.accent),
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                if (autoEqQuery.isNotEmpty()) {
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = "Xóa",
                                        tint = colors.textMuted,
                                        modifier = Modifier.size(18.dp).clickable { viewModel.onAutoEqQueryChange("") },
                                    )
                                }
                            }

                            if (autoEqLoading) {
                                TrackListSkeleton(count = 3)
                            } else if (autoEqResults.isNotEmpty()) {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    autoEqResults.take(8).forEach { item ->
                                        val isApplying = autoEqApplyingPath == item.path
                                        val isActive = dsp.autoeqProfileName == item.name
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(if (isActive) colors.accent.copy(alpha = 0.12f) else colors.bgRaised)
                                                .clickable(enabled = !isApplying) { viewModel.applyAutoEqResult(item) }
                                                .padding(horizontal = 12.dp, vertical = 9.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = item.name,
                                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                                    color = if (isActive) colors.accent else colors.textPrimary,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                                Text(
                                                    text = item.source,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = colors.textMuted,
                                                    maxLines = 1,
                                                )
                                            }
                                            if (isApplying) {
                                                MussyPulseLoader(color = colors.accent, barWidth = 2.5.dp, maxHeight = 14.dp)
                                            } else if (isActive) {
                                                Text("Đang dùng", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 3. Bluetooth Auto-Profile
                    item(key = "eq_bt_profile") {
                        StudioRackCard(
                            title = "Bluetooth Auto-Profile",
                            subtitle = "Tự động nạp bộ EQ / AutoEQ riêng ngay khi kết nối tai nghe Bluetooth hoặc có dây.",
                            checked = smart.btAutoProfileEnabled,
                            onCheckedChange = { on -> viewModel.updateSmartAudio { it.copy(btAutoProfileEnabled = on) } },
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgRaised)
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.BluetoothAudio,
                                    contentDescription = null,
                                    tint = if (activeDevice != null) colors.accent else colors.textMuted,
                                    modifier = Modifier.size(22.dp),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = activeDevice?.displayName ?: "Chưa kết nối tai nghe ngoài",
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = if (activeDevice != null) {
                                            if (activeDevice!!.isBluetooth) "Thiết bị Bluetooth đang hoạt động" else "Tai nghe có dây / USB-DAC"
                                        } else {
                                            "Gắn tai nghe Bluetooth hoặc USB-C để gán profile EQ hiện tại."
                                        },
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.textMuted,
                                    )
                                }
                                if (activeDevice != null) {
                                    Text(
                                        text = "Gán EQ này",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.accent,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable(onClick = viewModel::bindCurrentProfileToActiveDevice)
                                            .padding(horizontal = 8.dp, vertical = 6.dp),
                                    )
                                }
                            }

                            if (btProfiles.isNotEmpty()) {
                                Spacer(Modifier.height(8.dp))
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    btProfiles.values.forEach { bound ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(colors.bgRaised)
                                                .padding(horizontal = 12.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = bound.deviceName,
                                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                                    color = colors.textPrimary,
                                                )
                                                Text(
                                                    text = "Profile: ${bound.profileLabel}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = colors.accent,
                                                )
                                            }
                                            IconButton(
                                                onClick = { viewModel.removeBluetoothProfile(bound.deviceKey) },
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(Icons.Rounded.DeleteOutline, "Gỡ", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                SoundStudioTab.SMART -> {
                    // 1. Dual-Deck Crossfade (Spacious 2-col split: 112dp dial left + quick presets right!)
                    item(key = "smart_crossfade") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(18.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(18.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column {
                                Text("Chồng âm chuyển bài (Crossfade)", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                                Text(
                                    text = "Hòa trộn đồng công suất 2 kênh (Dual-Deck) mượt mà giữa hai bài hát.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                MussyCircularDial(
                                    label = "Crossfade",
                                    value = smart.crossfadeDurationSec,
                                    valueRange = 0..12,
                                    valueText = if (smart.crossfadeDurationSec == 0) "Tắt" else "${smart.crossfadeDurationSec}s",
                                    step = 1,
                                    dialSize = 112.dp,
                                    showCardFrame = false,
                                    enabled = smart.crossfadeDurationSec > 0,
                                    onValueChange = { sec ->
                                        viewModel.updateSmartAudio { it.copy(crossfadeDurationSec = sec) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Text("Chọn nhanh", style = MussyBadgeStyle, color = colors.textMuted)
                                    // Clean 2-row balanced grid (Tắt/3s/5s + 8s/12s) — zero orphan single item
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        ) {
                                            listOf(0 to "Tắt", 3 to "3s", 5 to "5s").forEach { (sec, lbl) ->
                                                StudioPadChip(
                                                    label = lbl,
                                                    selected = smart.crossfadeDurationSec == sec,
                                                    moduleEnabled = true,
                                                    mono = sec > 0,
                                                    onClick = { viewModel.updateSmartAudio { it.copy(crossfadeDurationSec = sec) } },
                                                    modifier = Modifier.weight(1f),
                                                )
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        ) {
                                            listOf(8 to "8s", 12 to "12s").forEach { (sec, lbl) ->
                                                StudioPadChip(
                                                    label = lbl,
                                                    selected = smart.crossfadeDurationSec == sec,
                                                    moduleEnabled = true,
                                                    mono = true,
                                                    onClick = { viewModel.updateSmartAudio { it.copy(crossfadeDurationSec = sec) } },
                                                    modifier = Modifier.weight(1f),
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 2. Speed & Pitch (2 generous 112dp dials side-by-side + 1-tap Slowed / Nightcore moods!)
                    item(key = "smart_speed_pitch") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(18.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(18.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column {
                                Text("Tốc độ & Cao độ", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                                Text(
                                    text = "Tinh chỉnh tốc độ và cao độ độc lập (hỗ trợ Slowed & Nightcore).",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                            ) {
                                MussyCircularDial(
                                    label = "Tốc độ",
                                    value = (dsp.playbackSpeed * 100f).roundToInt(),
                                    valueRange = 50..150,
                                    valueText = String.format(Locale.US, "%.2fx", dsp.playbackSpeed),
                                    step = 5,
                                    dialSize = 112.dp,
                                    bipolar = true,
                                    showCardFrame = false,
                                    onValueChange = { pct ->
                                        viewModel.updateDsp { it.copy(playbackSpeed = pct / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                                MussyCircularDial(
                                    label = "Cao độ",
                                    value = (dsp.playbackPitch * 100f).roundToInt(),
                                    valueRange = 50..150,
                                    valueText = String.format(Locale.US, "%.2fx", dsp.playbackPitch),
                                    step = 5,
                                    dialSize = 112.dp,
                                    bipolar = true,
                                    showCardFrame = false,
                                    onValueChange = { pct ->
                                        viewModel.updateDsp { it.copy(playbackPitch = pct / 100f) }
                                    },
                                    modifier = Modifier.weight(1f),
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                listOf(
                                    Triple("Chuẩn", 1.0f, 1.0f),
                                    Triple("Slowed", 0.85f, 0.90f),
                                    Triple("Nightcore", 1.25f, 1.15f),
                                ).forEach { (label, spd, ptc) ->
                                    val active = abs(dsp.playbackSpeed - spd) < 0.02f && abs(dsp.playbackPitch - ptc) < 0.02f
                                    StudioPadChip(
                                        label = label,
                                        selected = active,
                                        moduleEnabled = true,
                                        onClick = {
                                            viewModel.updateDsp { it.copy(playbackSpeed = spd, playbackPitch = ptc) }
                                        },
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                        }
                    }

                    // 3. Skip Silence (compact toggle card, zero empty bottom gap)
                    item(key = "smart_skip_silence") {
                        StudioRackCard(
                            title = "Bỏ qua khoảng lặng (Skip Silence)",
                            subtitle = "Tự động lướt nhanh qua các đoạn im lặng kéo dài trong podcast hoặc MV.",
                            checked = dsp.skipSilenceEnabled,
                            onCheckedChange = { on -> viewModel.updateDsp { it.copy(skipSilenceEnabled = on) } },
                            content = null,
                        )
                    }

                    // 4. SponsorBlock Auto-Skip
                    item(key = "smart_sponsorblock") {
                        StudioRackCard(
                            title = "SponsorBlock tự động",
                            subtitle = if (smart.sponsorBlockSkippedSec > 0) {
                                "Đã bỏ qua ${smart.sponsorBlockSkipCount} đoạn · Tiết kiệm ${smart.sponsorBlockSkippedSec}s."
                            } else {
                                "Tự động nhảy qua đoạn quảng cáo, intro/outro dài và đoạn nói chuyện không phải nhạc."
                            },
                            checked = smart.sponsorBlockEnabled,
                            onCheckedChange = { on -> viewModel.updateSmartAudio { it.copy(sponsorBlockEnabled = on) } },
                        ) {
                            // Symmetrical 2-row 4+4 SponsorBlock grid (zero single-item orphan)
                            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                ALL_SPONSORBLOCK_CATEGORIES.chunked(4).forEach { rowCats ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        rowCats.forEach { cat ->
                                            StudioPadChip(
                                                label = sponsorCategoryLabel(cat),
                                                selected = cat in smart.sponsorBlockCategories,
                                                moduleEnabled = smart.sponsorBlockEnabled,
                                                onClick = { viewModel.toggleSponsorBlockCategory(cat) },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 5. Sleep Timer
                    item(key = "smart_sleep_timer") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(18.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(18.dp))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Icon(Icons.Rounded.Bedtime, null, tint = colors.accent, modifier = Modifier.size(20.dp))
                                    Column {
                                        Text("Hẹn giờ tắt nhạc", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                                        Text(
                                            text = when (sleepTimer.mode) {
                                                SleepTimerMode.OFF -> "Nhỏ dần âm lượng 5 giây cuối rồi tạm dừng êm."
                                                SleepTimerMode.END_OF_TRACK -> "Đang bật: dừng ngay khi hết bài hiện tại"
                                                SleepTimerMode.MINUTES -> {
                                                    val m = sleepTimer.remainingSec / 60
                                                    val s = sleepTimer.remainingSec % 60
                                                    String.format(Locale.US, "Còn lại %02d:%02d trước khi tắt", m, s)
                                                }
                                            },
                                            style = if (sleepTimer.mode == SleepTimerMode.MINUTES) MussyMonoStyle else MaterialTheme.typography.bodySmall,
                                            color = if (sleepTimer.mode != SleepTimerMode.OFF) colors.accent else colors.textSecondary,
                                        )
                                    }
                                }
                                if (sleepTimer.mode != SleepTimerMode.OFF) {
                                    Text(
                                        text = "Hủy",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.statusNegative,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .clickable(onClick = viewModel::cancelSleepTimer)
                                            .padding(horizontal = 8.dp, vertical = 4.dp),
                                    )
                                }
                            }

                            // Symmetrical 3x2 console grid — zero orphan wrapping!
                            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                                ) {
                                    listOf(15, 30, 45).forEach { min ->
                                        StudioPadChip(
                                            label = "$min phút",
                                            selected = sleepTimer.mode == SleepTimerMode.MINUTES && sleepTimer.totalMinutes == min,
                                            moduleEnabled = true,
                                            onClick = { viewModel.setSleepTimerMinutes(min) },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                                ) {
                                    listOf(60, 90).forEach { min ->
                                        StudioPadChip(
                                            label = "$min phút",
                                            selected = sleepTimer.mode == SleepTimerMode.MINUTES && sleepTimer.totalMinutes == min,
                                            moduleEnabled = true,
                                            onClick = { viewModel.setSleepTimerMinutes(min) },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                    StudioPadChip(
                                        label = "Hết bài",
                                        selected = sleepTimer.mode == SleepTimerMode.END_OF_TRACK,
                                        moduleEnabled = true,
                                        onClick = viewModel::setSleepTimerEndOfTrack,
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            item(key = "studio_bottom_spacer") {
                Spacer(Modifier.height(contentBottomPadding + 24.dp))
            }
        }
    }
}

@Composable
private fun StudioPadChip(
    label: String,
    selected: Boolean,
    moduleEnabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    mono: Boolean = false,
) {
    val colors = LocalMussyColors.current
    val fill = when {
        selected && moduleEnabled -> colors.accent.copy(alpha = 0.16f)
        selected -> colors.accent.copy(alpha = 0.08f)
        else -> colors.textPrimary.copy(alpha = if (colors.isDark) 0.055f else 0.045f)
    }
    val border = when {
        selected && moduleEnabled -> colors.accent.copy(alpha = 0.55f)
        selected -> colors.accent.copy(alpha = 0.28f)
        else -> colors.borderHairline.copy(alpha = 0.65f)
    }
    val textColor = when {
        selected && moduleEnabled -> colors.accent
        selected -> colors.accent.copy(alpha = 0.72f)
        moduleEnabled -> colors.textSecondary
        else -> colors.textMuted
    }
    val baseStyle = if (mono) MussyMonoStyle.copy(fontSize = 12.sp) else MaterialTheme.typography.labelMedium
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(fill)
            .border(1.dp, border, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = baseStyle.copy(fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium),
            color = textColor,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun StudioPresetRow(
    label: String,
    meta: String?,
    selected: Boolean,
    moduleEnabled: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    val fill = when {
        selected && moduleEnabled -> colors.accent.copy(alpha = 0.15f)
        selected -> colors.accent.copy(alpha = 0.07f)
        else -> colors.textPrimary.copy(alpha = if (colors.isDark) 0.045f else 0.038f)
    }
    val border = when {
        selected && moduleEnabled -> colors.accent.copy(alpha = 0.48f)
        selected -> colors.accent.copy(alpha = 0.24f)
        else -> colors.borderHairline.copy(alpha = 0.55f)
    }
    val labelColor = when {
        selected && moduleEnabled -> colors.accent
        selected -> colors.accent.copy(alpha = 0.75f)
        moduleEnabled -> colors.textPrimary
        else -> colors.textSecondary
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(fill)
            .border(1.dp, border, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            modifier = Modifier.weight(1f),
        ) {
            Box(
                modifier = Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(
                        when {
                            selected && moduleEnabled -> colors.accent
                            selected -> colors.accent.copy(alpha = 0.55f)
                            else -> colors.textMuted.copy(alpha = 0.28f)
                        },
                    ),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall.copy(
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                ),
                color = labelColor,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (meta != null) {
            Text(
                text = meta,
                style = MussyMonoStyle.copy(fontSize = 11.sp),
                color = if (selected && moduleEnabled) colors.accent.copy(alpha = 0.9f) else colors.textMuted,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

@Composable
private fun StudioRackCard(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    content: (@Composable () -> Unit)? = null,
) {
    val colors = LocalMussyColors.current
    val rimColor = if (checked) colors.accent.copy(alpha = 0.36f) else colors.borderHairline
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(colors.bgCard)
            .border(1.dp, rimColor, RoundedCornerShape(18.dp))
            .padding(14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                Spacer(Modifier.height(2.dp))
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colors.textSecondary)
            }
            Switch(
                checked = checked,
                onCheckedChange = onCheckedChange,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = colors.accentInk,
                    checkedTrackColor = colors.accent,
                ),
            )
        }
        if (content != null) {
            Spacer(Modifier.height(12.dp))
            content()
        }
    }
}

@Composable
private fun EqCurveOverlay(
    bands: FloatArray,
    enabled: Boolean,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier) {
        if (bands.size < 2 || size.width <= 1f || size.height <= 1f) return@Canvas
        val padY = 8.dp.toPx()
        val usableH = (size.height - padY * 2f).coerceAtLeast(1f)
        val zeroY = padY + usableH * 0.5f
        val stepX = size.width / bands.size.toFloat()

        val pts = bands.mapIndexed { idx, gain ->
            val x = stepX * (idx + 0.5f)
            val norm = (gain.coerceIn(-12f, 12f) + 12f) / 24f
            val y = padY + usableH * (1f - norm)
            Offset(x, y)
        }

        val curvePath = Path().apply {
            moveTo(pts.first().x, pts.first().y)
            for (i in 0 until pts.lastIndex) {
                val p0 = pts[i]
                val p1 = pts[i + 1]
                val midX = (p0.x + p1.x) * 0.5f
                cubicTo(midX, p0.y, midX, p1.y, p1.x, p1.y)
            }
        }

        val fillPath = Path().apply {
            addPath(curvePath)
            lineTo(pts.last().x, zeroY)
            lineTo(pts.first().x, zeroY)
            close()
        }

        val curveColor = if (enabled) accent else Color.Gray
        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                colors = listOf(
                    curveColor.copy(alpha = if (enabled) 0.20f else 0.06f),
                    curveColor.copy(alpha = 0.02f),
                ),
            ),
        )
        drawPath(
            path = curvePath,
            color = curveColor.copy(alpha = if (enabled) 0.72f else 0.22f),
            style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round),
        )
    }
}

@Composable
private fun VerticalEqBandFader(
    freqLabel: String,
    gainDb: Float,
    enabled: Boolean,
    onGainChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    val activeColor = if (enabled) colors.accent else colors.textMuted.copy(alpha = 0.45f)

    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = String.format(Locale.US, "%+.0f", gainDb),
            style = MussyMonoStyle.copy(fontSize = 9.5.sp),
            color = if (enabled && abs(gainDb) >= 0.5f) colors.accent else colors.textMuted,
            maxLines = 1,
            softWrap = false,
        )
        Spacer(Modifier.height(4.dp))
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .pointerInput(enabled) {
                    detectTapGestures { offset ->
                        val frac = 1f - (offset.y / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                        onGainChange((frac * 24f) - 12f)
                    }
                }
                .pointerInput(enabled) {
                    detectVerticalDragGestures { change, _ ->
                        change.consume()
                        val frac = 1f - (change.position.y / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                        onGainChange((frac * 24f) - 12f)
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val cx = size.width / 2f
                val trackW = 3.5.dp.toPx()
                val padY = 8.dp.toPx()
                val usableH = (size.height - padY * 2f).coerceAtLeast(1f)
                val zeroY = padY + usableH * 0.5f
                val norm = ((gainDb.coerceIn(-12f, 12f) + 12f) / 24f)
                val thumbY = padY + usableH * (1f - norm)

                drawRoundRect(
                    color = colors.textPrimary.copy(alpha = if (colors.isDark) 0.14f else 0.10f),
                    topLeft = Offset(cx - trackW / 2f, padY),
                    size = Size(trackW, usableH),
                    cornerRadius = CornerRadius(trackW / 2f, trackW / 2f),
                )
                drawLine(
                    color = colors.textMuted.copy(alpha = 0.35f),
                    start = Offset(cx - 5.dp.toPx(), zeroY),
                    end = Offset(cx + 5.dp.toPx(), zeroY),
                    strokeWidth = 1.dp.toPx(),
                )
                val topY = minOf(zeroY, thumbY)
                val fillH = abs(thumbY - zeroY)
                if (fillH > 1f) {
                    drawRoundRect(
                        color = activeColor,
                        topLeft = Offset(cx - trackW / 2f, topY),
                        size = Size(trackW, fillH),
                        cornerRadius = CornerRadius(trackW / 2f, trackW / 2f),
                    )
                }
                drawCircle(color = Color.White, radius = 5.5.dp.toPx(), center = Offset(cx, thumbY))
                drawCircle(color = activeColor, radius = 3.5.dp.toPx(), center = Offset(cx, thumbY))
            }
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = freqLabel,
            style = MussyMonoStyle.copy(fontSize = 9.5.sp),
            color = colors.textSecondary,
            maxLines = 1,
            softWrap = false,
        )
    }
}

private fun sponsorCategoryLabel(cat: String): String = when (cat) {
    "sponsor" -> "Tài trợ"
    "selfpromo" -> "Quảng cáo"
    "interaction" -> "Like/Sub"
    "intro" -> "Intro"
    "outro" -> "Outro"
    "preview" -> "Xem trước"
    "music_offtopic" -> "Phi nhạc"
    "filler" -> "Đoạn thừa"
    else -> cat
}
