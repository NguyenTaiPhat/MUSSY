package com.nguyentaiphat.mussy.feature.artist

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.PlaylistAdd
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.RemoveCircleOutline
import androidx.compose.material.icons.rounded.Reorder
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nguyentaiphat.mussy.core.designsystem.component.AlbumOrPlaylistSkeletonLoader
import com.nguyentaiphat.mussy.core.designsystem.component.PlaylistMosaicCover
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.TrackRowItem
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.model.Track

@Composable
fun PlaylistDetailScreen(
    onBack: () -> Unit,
    onOpenArtist: (idOrName: String) -> Unit,
    onOpenAlbum: (browseId: String, title: String?, artist: String?, cover: String?) -> Unit,
    contentBottomPadding: Dp = 0.dp,
    viewModel: PlaylistDetailViewModel = hiltViewModel(),
) {
    val ui by viewModel.uiState.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val playlists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current

    var editMode by remember { mutableStateOf(false) }
    var showRenameDialog by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var renameInput by remember(ui.title) { mutableStateOf(ui.title) }
    var actionTrack by remember { mutableStateOf<Track?>(null) }

    actionTrack?.let { selected ->
        TrackActionSheet(
            track = selected,
            isLiked = selected.id in likedIds,
            playlists = playlists,
            onToggleLike = { viewModel.toggleLike(selected) },
            onPlayNext = { viewModel.playNext(selected) },
            onAddToQueue = { viewModel.addToQueue(selected) },
            onStartRadio = if (!selected.videoId.isNullOrBlank()) {
                { viewModel.startRadio(selected) }
            } else null,
            onAddToPlaylist = { pid -> viewModel.addTrackToPlaylist(pid, selected) },
            onCreatePlaylistWithTrack = { name -> viewModel.createPlaylistWithTrack(name, selected) },
            onOpenArtist = { onOpenArtist(selected.artistId ?: selected.artistName) },
            onOpenArtistTarget = onOpenArtist,
            onOpenAlbum = selected.albumId?.let { aid ->
                { onOpenAlbum(aid, selected.albumTitle, selected.artistName, selected.coverUrl) }
            },
            onDismiss = { actionTrack = null },
        )
    }

    if (showRenameDialog) {
        AlertDialog(
            onDismissRequest = { showRenameDialog = false },
            containerColor = colors.bgRail,
            title = { Text("Đổi tên playlist", color = colors.textPrimary) },
            text = {
                OutlinedTextField(
                    value = renameInput,
                    onValueChange = { renameInput = it },
                    singleLine = true,
                    placeholder = { Text("Nhập tên mới…") },
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.renameLocalPlaylist(renameInput)
                        showRenameDialog = false
                    },
                ) {
                    Text("Lưu", color = colors.accent)
                }
            },
            dismissButton = {
                TextButton(onClick = { showRenameDialog = false }) {
                    Text("Hủy", color = colors.textSecondary)
                }
            },
        )
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            containerColor = colors.bgRail,
            title = { Text("Xóa playlist?", color = colors.textPrimary) },
            text = { Text("Playlist \"${ui.title}\" sẽ bị xóa khỏi thiết bị.", color = colors.textSecondary) },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteDialog = false
                        viewModel.deleteLocalPlaylist(onDeleted = onBack)
                    },
                ) {
                    Text("Xóa", color = colors.statusNegative)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) {
                    Text("Hủy", color = colors.textSecondary)
                }
            },
        )
    }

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
                text = ui.title,
                style = MaterialTheme.typography.titleMedium,
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            if (ui.isLocal) {
                IconButton(onClick = { editMode = !editMode }) {
                    Icon(
                        imageVector = Icons.Rounded.Reorder,
                        contentDescription = "Sắp xếp",
                        tint = if (editMode) colors.accent else colors.textSecondary,
                    )
                }
                IconButton(onClick = { showRenameDialog = true }) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Đổi tên", tint = colors.textSecondary)
                }
                IconButton(onClick = { showDeleteDialog = true }) {
                    Icon(Icons.Rounded.DeleteOutline, contentDescription = "Xóa", tint = colors.statusNegative)
                }
            }
        }

        when {
            ui.isLoading -> {
                AlbumOrPlaylistSkeletonLoader(modifier = Modifier.fillMaxSize())
            }
            ui.error != null && ui.tracks.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(ui.error!!, color = colors.textSecondary)
                        if (!ui.isLocal) {
                            TextButton(onClick = viewModel::loadRemote) { Text("Thử lại", color = colors.accent) }
                        }
                    }
                }
            }
            else -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = contentBottomPadding + 20.dp),
                ) {
                    item(key = "pl_header") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp, vertical = 10.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            PlaylistMosaicCover(
                                coverUrls = ui.coverUrls,
                                contentDescription = ui.title,
                                modifier = Modifier.size(196.dp),
                                cornerRadius = 18.dp,
                            )
                            Spacer(Modifier.height(14.dp))
                            Text(
                                text = ui.title,
                                style = MaterialTheme.typography.headlineMedium,
                                color = colors.textPrimary,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                            ui.subtitle?.let { sub ->
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = sub,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                )
                            }
                            Spacer(Modifier.height(14.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(colors.ctaPrimaryBg)
                                        .clickable { viewModel.playAll(0) }
                                        .padding(horizontal = 18.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Icon(Icons.Rounded.PlayArrow, null, tint = colors.ctaPrimaryInk, modifier = Modifier.size(18.dp))
                                    Text("Phát", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold), color = colors.ctaPrimaryInk)
                                }
                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(colors.bgCard)
                                        .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                        .clickable(onClick = viewModel::shuffleAll)
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Icon(Icons.Rounded.Shuffle, null, tint = colors.textPrimary, modifier = Modifier.size(18.dp))
                                    Text("Trộn bài", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
                                }
                                if (!ui.isLocal && ui.tracks.isNotEmpty()) {
                                    Row(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(colors.bgCard)
                                            .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                            .clickable(onClick = viewModel::saveRemoteAsLocalPlaylist)
                                            .padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                                    ) {
                                        Icon(Icons.AutoMirrored.Rounded.PlaylistAdd, null, tint = colors.accent, modifier = Modifier.size(18.dp))
                                        Text("Lưu", style = MaterialTheme.typography.labelMedium, color = colors.textPrimary)
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                    }

                    if (ui.tracks.isEmpty()) {
                        item(key = "pl_empty") {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(32.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = "Playlist chưa có bài hát nào. Nhấn ⋮ ở bất kỳ bài nào để thêm vào.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textMuted,
                                )
                            }
                        }
                    } else {
                        itemsIndexed(ui.tracks, key = { idx, t -> "pl_${t.id}_$idx" }) { idx, track ->
                            TrackRowItem(
                                track = track,
                                isActive = playback.currentTrack?.id == track.id,
                                isLiked = track.id in likedIds,
                                onClick = { viewModel.playAll(idx) },
                                onSwipePlayNext = if (!editMode) ({ viewModel.playNext(track) }) else null,
                                onSwipeToggleLike = if (!editMode) ({ viewModel.toggleLike(track) }) else null,
                                onOpenArtist = if (!editMode) onOpenArtist else null,
                                modifier = Modifier.padding(horizontal = 8.dp),
                                trailingContent = {
                                    if (ui.isLocal && editMode) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            IconButton(
                                                onClick = { viewModel.moveTrack(idx, idx - 1) },
                                                enabled = idx > 0,
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.ArrowUpward,
                                                    contentDescription = "Lên",
                                                    tint = if (idx > 0) colors.textPrimary else colors.textMuted.copy(alpha = 0.3f),
                                                    modifier = Modifier.size(16.dp),
                                                )
                                            }
                                            IconButton(
                                                onClick = { viewModel.moveTrack(idx, idx + 1) },
                                                enabled = idx < ui.tracks.lastIndex,
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.ArrowDownward,
                                                    contentDescription = "Xuống",
                                                    tint = if (idx < ui.tracks.lastIndex) colors.textPrimary else colors.textMuted.copy(alpha = 0.3f),
                                                    modifier = Modifier.size(16.dp),
                                                )
                                            }
                                            IconButton(
                                                onClick = { viewModel.removeTrack(track.id) },
                                                modifier = Modifier.size(30.dp),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.RemoveCircleOutline,
                                                    contentDescription = "Gỡ bài",
                                                    tint = colors.statusNegative,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                        }
                                    } else {
                                        IconButton(
                                            onClick = { actionTrack = track },
                                            modifier = Modifier.size(32.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.MoreVert,
                                                contentDescription = "Tùy chọn",
                                                tint = colors.textMuted,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}
