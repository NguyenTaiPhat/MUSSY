package com.nguyentaiphat.mussy.feature.library

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.SaveAlt
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.TrackRowItem
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors

private val SupportedSources = listOf("YouTube", "YouTube Music", "youtu.be", "Playlist", ".mp3 / .m4a / .flac")

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ImportLinkScreen(
    onBack: () -> Unit,
    contentBottomPadding: Dp = 0.dp,
    viewModel: ImportLinkViewModel = hiltViewModel(),
) {
    val ui by viewModel.uiState.collectAsStateWithLifecycle()
    val imported by viewModel.importedTracks.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val clipboard = LocalClipboardManager.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Quay lại", tint = colors.textPrimary)
            }
            Text(
                text = "Nhập nhạc từ liên kết",
                style = MaterialTheme.typography.titleLarge,
                color = colors.textPrimary,
            )
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = contentBottomPadding + 20.dp),
        ) {
            item(key = "import_form") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.bgCard)
                        .border(1.dp, colors.borderHairline, RoundedCornerShape(16.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        SupportedSources.forEach { src ->
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(colors.bgRaised)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(8.dp))
                                    .padding(horizontal = 8.dp, vertical = 4.dp),
                            ) {
                                Text(src, style = MaterialTheme.typography.labelSmall, color = colors.textSecondary)
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Đường dẫn bài hát / playlist",
                            style = MaterialTheme.typography.labelMedium,
                            color = colors.textPrimary,
                        )
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable {
                                    clipboard.getText()?.text?.trim()?.takeIf { it.isNotEmpty() }?.let {
                                        viewModel.onUrlChange(it)
                                    }
                                }
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(Icons.Rounded.ContentPaste, null, tint = colors.accent, modifier = Modifier.size(15.dp))
                            Text(
                                text = "Dán nhanh",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accent,
                            )
                        }
                    }

                    OutlinedTextField(
                        value = ui.url,
                        onValueChange = viewModel::onUrlChange,
                        placeholder = {
                            Text(
                                text = "Dán link YouTube, YTM hoặc .mp3…",
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedTextField(
                            value = ui.customTitle,
                            onValueChange = viewModel::onTitleChange,
                            placeholder = {
                                Text(
                                    text = "Tên bài hát",
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = ui.customArtist,
                            onValueChange = viewModel::onArtistChange,
                            placeholder = {
                                Text(
                                    text = "Nghệ sĩ",
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Text(
                        text = "Tên bài & nghệ sĩ là tùy chọn — để trống Mussy tự lấy từ YouTube.",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textMuted,
                    )

                    ui.errorMessage?.let { err ->
                        Text(
                            text = err,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.statusNegative,
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.ctaPrimaryBg)
                                .clickable(enabled = !ui.isSubmitting) { viewModel.importLink(playImmediately = true) }
                                .padding(vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
                        ) {
                            if (ui.isSubmitting) {
                                MussyPulseLoader(
                                    color = colors.ctaPrimaryInk,
                                    barWidth = 2.5.dp,
                                    maxHeight = 14.dp,
                                )
                            } else {
                                Icon(Icons.Rounded.PlayArrow, null, tint = colors.ctaPrimaryInk, modifier = Modifier.size(18.dp))
                            }
                            Text(
                                text = "Nhập & Phát",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.ctaPrimaryInk,
                            )
                        }

                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgRaised)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .clickable(enabled = !ui.isSubmitting) { viewModel.importLink(playImmediately = false) }
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Rounded.SaveAlt, null, tint = colors.textPrimary, modifier = Modifier.size(18.dp))
                            Text(
                                text = "Chỉ lưu",
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.textPrimary,
                            )
                        }
                    }
                }
            }

            if (imported.isNotEmpty()) {
                item(key = "imp_list_hdr") {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Đã nhập gần đây (${imported.size})",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                    )
                }
                itemsIndexed(imported, key = { idx, t -> "imp_scr_${t.id}_$idx" }) { idx, track ->
                    TrackRowItem(
                        track = track,
                        isActive = playback.currentTrack?.id == track.id,
                        onClick = { viewModel.playImported(idx) },
                        modifier = Modifier.padding(horizontal = 8.dp),
                        trailingContent = {
                            IconButton(
                                onClick = { viewModel.deleteImported(track.id) },
                                modifier = Modifier.size(32.dp),
                            ) {
                                Icon(Icons.Rounded.DeleteOutline, "Xóa", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                            }
                        },
                    )
                }
            }
        }
    }
}
