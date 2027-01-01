package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAdd
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.QueuePlayNext
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.model.ArtistCreditsParser
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrackActionSheet(
    track: Track,
    isLiked: Boolean,
    playlists: List<UserPlaylist>,
    onToggleLike: () -> Unit,
    onPlayNext: () -> Unit,
    onAddToQueue: () -> Unit,
    onStartRadio: (() -> Unit)?,
    onAddToPlaylist: (playlistId: String) -> Unit,
    onCreatePlaylistWithTrack: (name: String) -> Unit,
    onOpenArtist: (() -> Unit)?,
    onOpenAlbum: (() -> Unit)?,
    onDismiss: () -> Unit,
    onOpenArtistTarget: ((idOrName: String) -> Unit)? = null,
) {
    val colors = LocalMussyColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var pickingPlaylist by remember { mutableStateOf(false) }
    var newPlaylistName by remember { mutableStateOf("") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = colors.bgCardSolid,
        contentColor = colors.textPrimary,
        scrimColor = Color.Black.copy(alpha = 0.62f),
    ) {
        MussySheetSystemBars()
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(bottom = 16.dp),
        ) {
            // Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(50.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.bgCard)
                        .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    if (!track.coverUrl.isNullOrBlank()) {
                        AsyncImage(
                            model = track.coverUrl,
                            contentDescription = track.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.matchParentSize(),
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.MusicNote,
                            contentDescription = null,
                            tint = colors.textMuted,
                        )
                    }
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = track.artistName,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            HorizontalDivider(
                modifier = Modifier.padding(vertical = 8.dp),
                color = colors.borderHairline,
            )

            if (!pickingPlaylist) {
                ActionSheetRow(
                    icon = if (isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                    label = if (isLiked) "Bỏ thích bài hát" else "Thêm vào Bài hát đã thích",
                    tint = if (isLiked) colors.accent else colors.textPrimary,
                    onClick = {
                        onToggleLike()
                        onDismiss()
                    },
                )
                ActionSheetRow(
                    icon = Icons.Rounded.QueuePlayNext,
                    label = "Phát tiếp theo",
                    onClick = {
                        onPlayNext()
                        onDismiss()
                    },
                )
                ActionSheetRow(
                    icon = Icons.AutoMirrored.Rounded.QueueMusic,
                    label = "Thêm vào danh sách chờ",
                    onClick = {
                        onAddToQueue()
                        onDismiss()
                    },
                )
                if (onStartRadio != null && !track.videoId.isNullOrBlank()) {
                    ActionSheetRow(
                        icon = Icons.Rounded.Radio,
                        label = "Bắt đầu Smart Radio",
                        tint = colors.accent,
                        onClick = {
                            onStartRadio()
                            onDismiss()
                        },
                    )
                }
                ActionSheetRow(
                    icon = Icons.AutoMirrored.Rounded.PlaylistAdd,
                    label = "Thêm vào playlist",
                    onClick = { pickingPlaylist = true },
                )
                val parsedArtists = remember(track) {
                    ArtistCreditsParser.parseTrackArtistCredits(track).artists
                }
                if (onOpenArtistTarget != null && parsedArtists.isNotEmpty()) {
                    val primaryNorm = ArtistCreditsParser.normalizeKey(track.artistName)
                    parsedArtists.forEachIndexed { idx, artistName ->
                        val target = if (idx == 0 && !track.artistId.isNullOrBlank() &&
                            primaryNorm.startsWith(ArtistCreditsParser.normalizeKey(artistName))
                        ) {
                            track.artistId!!
                        } else {
                            artistName
                        }
                        ActionSheetRow(
                            icon = Icons.Rounded.Person,
                            label = if (idx == 0) {
                                "Xem nghệ sĩ · $artistName"
                            } else {
                                "Xem nghệ sĩ feat · $artistName"
                            },
                            tint = if (idx == 0) colors.textPrimary else colors.accent,
                            onClick = {
                                onDismiss()
                                onOpenArtistTarget(target)
                            },
                        )
                    }
                } else if (onOpenArtist != null && track.artistName.isNotBlank()) {
                    ActionSheetRow(
                        icon = Icons.Rounded.Person,
                        label = "Xem nghệ sĩ · ${track.artistName}",
                        onClick = {
                            onDismiss()
                            onOpenArtist()
                        },
                    )
                }
                if (onOpenAlbum != null && !track.albumId.isNullOrBlank()) {
                    ActionSheetRow(
                        icon = Icons.Rounded.Album,
                        label = "Xem album${track.albumTitle?.let { " · $it" }.orEmpty()}",
                        onClick = {
                            onDismiss()
                            onOpenAlbum()
                        },
                    )
                }
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Chọn playlist",
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.textPrimary,
                        )
                        TextButton(onClick = { pickingPlaylist = false }) {
                            Text("Quay lại", color = colors.textSecondary)
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlinedTextField(
                            value = newPlaylistName,
                            onValueChange = { newPlaylistName = it },
                            placeholder = { Text("Tên playlist mới…") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.accent)
                                .clickable {
                                    val name = newPlaylistName.trim()
                                    if (name.isNotEmpty()) {
                                        onCreatePlaylistWithTrack(name)
                                        onDismiss()
                                    }
                                }
                                .padding(horizontal = 14.dp, vertical = 14.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Add,
                                contentDescription = "Tạo",
                                tint = colors.accentInk,
                            )
                        }
                    }

                    if (playlists.isEmpty()) {
                        Text(
                            text = "Chưa có playlist nào. Tạo mới ở trên để lưu bài hát này.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textMuted,
                            modifier = Modifier.padding(vertical = 8.dp),
                        )
                    } else {
                        playlists.forEach { pl ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.bgCard)
                                    .clickable {
                                        onAddToPlaylist(pl.id)
                                        onDismiss()
                                    }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                PlaylistMosaicCover(
                                    coverUrls = pl.coverUrls,
                                    contentDescription = pl.name,
                                    modifier = Modifier.size(40.dp),
                                    cornerRadius = 8.dp,
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = pl.name,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = "${pl.trackCount} bài hát",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textMuted,
                                    )
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                }
            }
        }
    }
}

@Composable
private fun ActionSheetRow(
    icon: ImageVector,
    label: String,
    tint: Color = LocalMussyColors.current.textPrimary,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(22.dp),
        )
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            color = tint,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
