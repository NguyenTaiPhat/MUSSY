package com.nguyentaiphat.mussy.feature.library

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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAdd
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.audio.OfflineDownloadManager
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.MussySheetSystemBars
import com.nguyentaiphat.mussy.core.designsystem.component.PlaylistMosaicCover
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.TrackListSkeleton
import com.nguyentaiphat.mussy.core.designsystem.component.TrackRowItem
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.DownloadStatus
import com.nguyentaiphat.mussy.core.model.Track

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryScreen(
    onOpenArtist: (idOrName: String) -> Unit,
    onOpenAlbum: (browseId: String, title: String?, artist: String?, cover: String?) -> Unit,
    onOpenPlaylist: (playlistId: String, isLocal: Boolean, title: String?, cover: String?) -> Unit,
    onOpenImportLink: () -> Unit,
    onOpenLogin: () -> Unit,
    contentBottomPadding: Dp = 0.dp,
    viewModel: LibraryViewModel = hiltViewModel(),
) {
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val likedTracks by viewModel.likedTracks.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val activeDownloads by viewModel.activeDownloads.collectAsStateWithLifecycle()
    val localPlaylists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val ytmPlaylists by viewModel.ytmPlaylists.collectAsStateWithLifecycle()
    val savedAlbums by viewModel.savedAlbums.collectAsStateWithLifecycle()
    val followedArtists by viewModel.followedArtists.collectAsStateWithLifecycle()
    val recentHistory by viewModel.recentHistory.collectAsStateWithLifecycle()
    val ytmHistory by viewModel.ytmHistory.collectAsStateWithLifecycle()
    val importedTracks by viewModel.importedTracks.collectAsStateWithLifecycle()
    val localTracks by viewModel.localTracks.collectAsStateWithLifecycle()
    val localFolders by viewModel.localFolders.collectAsStateWithLifecycle()
    val isAuthed by viewModel.isAuthenticated.collectAsStateWithLifecycle()
    val isSyncing by viewModel.isSyncingYtm.collectAsStateWithLifecycle()
    val isScanningLocal by viewModel.isScanningLocal.collectAsStateWithLifecycle()
    val hasLocalPermission by viewModel.hasLocalPermission.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current

    var selectedTab by rememberSaveable { mutableStateOf(LibraryTab.LIKED) }
    var showCreatePlaylistDialog by remember { mutableStateOf(false) }
    var newPlaylistName by remember { mutableStateOf("") }
    var showFolderSheet by remember { mutableStateOf(false) }
    var actionTrack by remember { mutableStateOf<Track?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        viewModel.onPermissionResult(granted)
    }

    LaunchedEffect(Unit) {
        viewModel.refreshLocalPermissionState()
    }

    actionTrack?.let { selected ->
        TrackActionSheet(
            track = selected,
            isLiked = selected.id in likedIds,
            playlists = localPlaylists,
            onToggleLike = { viewModel.toggleLike(selected) },
            onPlayNext = { viewModel.playNext(selected) },
            onAddToQueue = { viewModel.addToQueue(selected) },
            onStartRadio = if (!selected.videoId.isNullOrBlank()) {
                { viewModel.startRadio(selected) }
            } else null,
            onAddToPlaylist = { pid -> viewModel.addTrackToPlaylist(pid, selected) },
            onCreatePlaylistWithTrack = { name -> viewModel.createPlaylistWithTrack(name, selected) },
            onOpenArtist = if (selected.videoId != null) {
                { onOpenArtist(selected.artistId ?: selected.artistName) }
            } else null,
            onOpenArtistTarget = if (selected.videoId != null) onOpenArtist else null,
            onOpenAlbum = selected.albumId?.let { aid ->
                { onOpenAlbum(aid, selected.albumTitle, selected.artistName, selected.coverUrl) }
            },
            onDismiss = { actionTrack = null },
        )
    }

    if (showCreatePlaylistDialog) {
        AlertDialog(
            onDismissRequest = { showCreatePlaylistDialog = false },
            containerColor = colors.bgCardSolid,
            title = { Text("Tạo playlist mới", color = colors.textPrimary) },
            text = {
                OutlinedTextField(
                    value = newPlaylistName,
                    onValueChange = { newPlaylistName = it },
                    placeholder = { Text("VD: Chill đêm khuya…") },
                    singleLine = true,
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.createPlaylist(newPlaylistName)
                        newPlaylistName = ""
                        showCreatePlaylistDialog = false
                    },
                ) {
                    Text("Tạo", color = colors.accent)
                }
            },
            dismissButton = {
                TextButton(onClick = { showCreatePlaylistDialog = false }) {
                    Text("Hủy", color = colors.textSecondary)
                }
            },
        )
    }

    if (showFolderSheet) {
        ModalBottomSheet(
            onDismissRequest = { showFolderSheet = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = colors.bgCardSolid,
            contentColor = colors.textPrimary,
            scrimColor = Color.Black.copy(alpha = 0.62f),
        ) {
            MussySheetSystemBars()
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 20.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = "Thư mục nhạc máy",
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
                Text(
                    text = "Bật hoặc tắt các thư mục hiển thị trong danh sách Nhạc máy.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textSecondary,
                )
                if (localFolders.isEmpty()) {
                    Text(
                        text = "Chưa tìm thấy thư mục nhạc nào. Nhấn Quét lại để cập nhật.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textMuted,
                        modifier = Modifier.padding(vertical = 12.dp),
                    )
                } else {
                    localFolders.forEach { folder ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.Folder, null, tint = colors.accent, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = folder.displayName,
                                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                                    color = colors.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = "${folder.bucketPath} • ${folder.trackCount} bài",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.textMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Switch(
                                checked = folder.enabled,
                                onCheckedChange = { enabled ->
                                    viewModel.setLocalFolderEnabled(folder.bucketPath, enabled)
                                },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = colors.accentInk,
                                    checkedTrackColor = colors.accent,
                                ),
                            )
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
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
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = strings.navLibrary,
                style = MaterialTheme.typography.headlineMedium,
                color = colors.textPrimary,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.bgCard)
                        .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp))
                        .clickable(onClick = onOpenImportLink)
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Icon(Icons.Rounded.Link, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                    Text(
                        text = "Nhập link",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.textPrimary,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.accent)
                        .clickable { showCreatePlaylistDialog = true }
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(Icons.Rounded.Add, null, tint = colors.accentInk, modifier = Modifier.size(16.dp))
                    Text(
                        text = "Playlist",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.accentInk,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }
        }

        // Category Tabs
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(bottom = 10.dp),
        ) {
            items(LibraryTab.entries) { tab ->
                val active = selectedTab == tab
                val tabLabel = when (tab) {
                    LibraryTab.LIKED -> strings.tabLiked
                    LibraryTab.DOWNLOADS -> strings.tabDownloads
                    LibraryTab.PLAYLISTS -> strings.tabPlaylists
                    LibraryTab.ALBUMS -> strings.tabAlbums
                    LibraryTab.ARTISTS -> strings.tabArtists
                    LibraryTab.HISTORY -> strings.tabHistory
                    LibraryTab.IMPORTED -> strings.tabImported
                    LibraryTab.LOCAL -> strings.tabLocal
                }
                val badgeCount = when (tab) {
                    LibraryTab.LIKED -> likedTracks.size
                    LibraryTab.DOWNLOADS -> downloadedTracks.size + activeDownloads.values.count { it.status != DownloadStatus.FAILED }
                    LibraryTab.PLAYLISTS -> localPlaylists.size + ytmPlaylists.size
                    LibraryTab.ALBUMS -> savedAlbums.size
                    LibraryTab.ARTISTS -> followedArtists.size
                    LibraryTab.HISTORY -> recentHistory.size
                    LibraryTab.IMPORTED -> importedTracks.size
                    LibraryTab.LOCAL -> localTracks.size
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) colors.accent else colors.bgCard)
                        .border(
                            1.dp,
                            if (active) colors.accent else colors.borderHairline,
                            RoundedCornerShape(10.dp),
                        )
                        .clickable { selectedTab = tab }
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Text(
                        text = if (badgeCount > 0) "$tabLabel ($badgeCount)" else tabLabel,
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                        ),
                        color = if (active) colors.accentInk else colors.textSecondary,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }
        }

        // Active Tab Body
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = contentBottomPadding + 20.dp),
        ) {
            when (selectedTab) {
                LibraryTab.LIKED -> {
                    item(key = "liked_bar") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            if (likedTracks.isNotEmpty()) {
                                CompactCtaButton(
                                    icon = Icons.Rounded.PlayArrow,
                                    label = "Phát",
                                    primary = true,
                                    onClick = { viewModel.playTracks(likedTracks, 0) },
                                )
                                CompactCtaButton(
                                    icon = Icons.Rounded.Shuffle,
                                    label = "Trộn",
                                    primary = false,
                                    onClick = { viewModel.shuffleTracks(likedTracks) },
                                )
                            }
                            Spacer(Modifier.weight(1f))
                            CompactCtaButton(
                                icon = Icons.Rounded.Sync,
                                label = if (isSyncing) "Đang đồng bộ…" else if (isAuthed) "Đồng bộ YTM" else "Đăng nhập YTM",
                                primary = false,
                                onClick = {
                                    if (isAuthed) viewModel.syncLikedSongsFromYtm() else onOpenLogin()
                                },
                            )
                        }
                    }

                    if (likedTracks.isEmpty()) {
                        item(key = "liked_empty") {
                            LibraryEmptyState(
                                icon = Icons.Rounded.Favorite,
                                title = "Chưa có bài hát đã thích",
                                subtitle = "Nhấn biểu tượng trái tim ở bất kỳ bài hát nào hoặc đồng bộ từ tài khoản YouTube Music.",
                            )
                        }
                    } else {
                        itemsIndexed(likedTracks, key = { idx, t -> "liked_${t.id}_$idx" }) { idx, track ->
                            TrackRowItem(
                                track = track,
                                isActive = playback.currentTrack?.id == track.id,
                                isLiked = true,
                                onClick = { viewModel.playTracks(likedTracks, idx) },
                                onSwipePlayNext = { viewModel.playNext(track) },
                                onSwipeToggleLike = { viewModel.toggleLike(track) },
                                modifier = Modifier.padding(horizontal = 8.dp),
                                trailingContent = {
                                    IconButton(onClick = { actionTrack = track }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Rounded.MoreVert, "Tùy chọn", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                                    }
                                },
                            )
                        }
                    }
                }

                LibraryTab.PLAYLISTS -> {
                    item(key = "pl_local_hdr") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Playlist cá nhân", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                            Text(
                                text = "+ Tạo mới",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { showCreatePlaylistDialog = true }
                                    .padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }

                    if (localPlaylists.isEmpty()) {
                        item(key = "pl_local_empty") {
                            LibraryEmptyState(
                                icon = Icons.AutoMirrored.Rounded.PlaylistAdd,
                                title = "Chưa có playlist cá nhân",
                                subtitle = "Tạo playlist mới để gom các bài hát yêu thích của bạn với ảnh ghép 4 ô.",
                            )
                        }
                    } else {
                        items(localPlaylists, key = { it.id }) { pl ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                    .clickable {
                                        onOpenPlaylist(pl.id, true, pl.name, pl.coverUrls.firstOrNull())
                                    }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                PlaylistMosaicCover(
                                    coverUrls = pl.coverUrls,
                                    contentDescription = pl.name,
                                    modifier = Modifier.size(56.dp),
                                    cornerRadius = 10.dp,
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = pl.name,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = "${pl.trackCount} bài hát",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                    )
                                }
                            }
                        }
                    }

                    if (isAuthed) {
                        item(key = "pl_ytm_hdr") {
                            Spacer(Modifier.height(14.dp))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("YouTube Music", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                                IconButton(onClick = viewModel::refreshYtmSections, modifier = Modifier.size(32.dp)) {
                                    Icon(Icons.Rounded.Refresh, "Làm mới", tint = colors.textSecondary, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                        items(ytmPlaylists, key = { "ytm_${it.id}" }) { ypl ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                    .clickable {
                                        onOpenPlaylist(ypl.id, false, ypl.title, ypl.coverUrl)
                                    }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                PlaylistMosaicCover(
                                    coverUrls = listOfNotNull(ypl.coverUrl),
                                    contentDescription = ypl.title,
                                    modifier = Modifier.size(56.dp),
                                    cornerRadius = 10.dp,
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = ypl.title,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = ypl.subtitle ?: "YouTube Music",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }

                LibraryTab.ALBUMS -> {
                    if (savedAlbums.isEmpty()) {
                        item(key = "albums_empty") {
                            LibraryEmptyState(
                                icon = Icons.Rounded.Album,
                                title = "Chưa lưu album nào",
                                subtitle = "Mở một album từ trang Nghệ sĩ và nhấn Lưu để xem nhanh tại đây.",
                            )
                        }
                    } else {
                        items(savedAlbums, key = { it.albumId }) { alb ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                    .clickable {
                                        onOpenAlbum(alb.albumId, alb.title, alb.artistName, alb.coverUrl)
                                    }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                AsyncImage(
                                    model = alb.coverUrl,
                                    contentDescription = alb.title,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(56.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(colors.bgRaised),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = alb.title,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = listOfNotNull(alb.artistName, alb.year).joinToString(" • "),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }

                LibraryTab.ARTISTS -> {
                    if (followedArtists.isEmpty()) {
                        item(key = "artists_empty") {
                            LibraryEmptyState(
                                icon = Icons.Rounded.Person,
                                title = "Chưa theo dõi nghệ sĩ nào",
                                subtitle = "Nhấn Theo dõi trên trang Nghệ sĩ để ghim nghệ sĩ yêu thích vào thư viện.",
                            )
                        }
                    } else {
                        items(followedArtists, key = { it.artistId }) { artist ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                    .clickable { onOpenArtist(artist.artistId) }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                AsyncImage(
                                    model = artist.avatarUrl,
                                    contentDescription = artist.name,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(52.dp)
                                        .clip(CircleShape)
                                        .background(colors.bgRaised),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = artist.name,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    artist.subtitle?.let { sub ->
                                        Text(
                                            text = sub,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.textSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                LibraryTab.HISTORY -> {
                    item(key = "hist_hdr") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Nghe gần đây", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                            if (recentHistory.isNotEmpty()) {
                                Text(
                                    text = "Xóa lịch sử",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.textMuted,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable(onClick = viewModel::clearLocalHistory)
                                        .padding(horizontal = 8.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                    if (recentHistory.isEmpty() && ytmHistory.isEmpty()) {
                        item(key = "hist_empty") {
                            LibraryEmptyState(
                                icon = Icons.Rounded.History,
                                title = "Chưa có lịch sử nghe",
                                subtitle = "Những bài bạn phát trên Mussy sẽ tự động lưu lại ở đây.",
                            )
                        }
                    } else {
                        itemsIndexed(recentHistory, key = { idx, t -> "hist_${t.id}_$idx" }) { idx, track ->
                            TrackRowItem(
                                track = track,
                                isActive = playback.currentTrack?.id == track.id,
                                isLiked = track.id in likedIds,
                                onClick = { viewModel.playTracks(recentHistory, idx) },
                                onSwipePlayNext = { viewModel.playNext(track) },
                                onSwipeToggleLike = { viewModel.toggleLike(track) },
                                modifier = Modifier.padding(horizontal = 8.dp),
                                trailingContent = {
                                    IconButton(onClick = { actionTrack = track }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Rounded.MoreVert, "Tùy chọn", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                                    }
                                },
                            )
                        }
                        if (ytmHistory.isNotEmpty()) {
                            item(key = "ytm_hist_hdr") {
                                Spacer(Modifier.height(14.dp))
                                Text(
                                    text = "Lịch sử YouTube Music",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.textPrimary,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                                )
                            }
                            itemsIndexed(ytmHistory, key = { idx, t -> "yhist_${t.id}_$idx" }) { idx, track ->
                                TrackRowItem(
                                    track = track,
                                    isActive = playback.currentTrack?.id == track.id,
                                    isLiked = track.id in likedIds,
                                    onClick = { viewModel.playTracks(ytmHistory, idx) },
                                    onSwipePlayNext = { viewModel.playNext(track) },
                                    onSwipeToggleLike = { viewModel.toggleLike(track) },
                                    modifier = Modifier.padding(horizontal = 8.dp),
                                    trailingContent = {
                                        IconButton(onClick = { actionTrack = track }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Rounded.MoreVert, "Tùy chọn", tint = colors.textMuted, modifier = Modifier.size(18.dp))
                                        }
                                    },
                                )
                            }
                        }
                    }
                }

                LibraryTab.IMPORTED -> {
                    item(key = "imp_bar") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Bài hát đã nhập từ link", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
                            CompactCtaButton(
                                icon = Icons.Rounded.Link,
                                label = "Nhập thêm",
                                primary = true,
                                onClick = onOpenImportLink,
                            )
                        }
                    }
                    if (importedTracks.isEmpty()) {
                        item(key = "imp_empty") {
                            LibraryEmptyState(
                                icon = Icons.Rounded.Link,
                                title = "Chưa nhập liên kết nào",
                                subtitle = "Dán link YouTube, YouTube Music hoặc file audio trực tiếp để phát và lưu vào thư viện.",
                            )
                        }
                    } else {
                        itemsIndexed(importedTracks, key = { idx, t -> "imp_${t.id}_$idx" }) { idx, track ->
                            TrackRowItem(
                                track = track,
                                isActive = playback.currentTrack?.id == track.id,
                                isLiked = track.id in likedIds,
                                onClick = { viewModel.playTracks(importedTracks, idx) },
                                onSwipePlayNext = { viewModel.playNext(track) },
                                onSwipeToggleLike = { viewModel.toggleLike(track) },
                                modifier = Modifier.padding(horizontal = 8.dp),
                                trailingContent = {
                                    IconButton(
                                        onClick = { viewModel.deleteImportedTrack(track.id) },
                                        modifier = Modifier.size(32.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.DeleteOutline,
                                            contentDescription = "Xóa",
                                            tint = colors.textMuted,
                                            modifier = Modifier.size(18.dp),
                                        )
                                    }
                                },
                            )
                        }
                    }
                }

                LibraryTab.DOWNLOADS -> {
                    val activeList = activeDownloads.values.toList()
                    val dlTrackList = downloadedTracks.map { it.track }
                    val totalSizeBytes = downloadedTracks.sumOf { it.fileSizeBytes }

                    if (downloadedTracks.isNotEmpty()) {
                        item(key = "dl_actions") {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                CompactCtaButton(
                                    icon = Icons.Rounded.PlayArrow,
                                    label = strings.playAll,
                                    primary = true,
                                    onClick = { viewModel.playTracks(dlTrackList, 0) },
                                )
                                CompactCtaButton(
                                    icon = Icons.Rounded.Shuffle,
                                    label = strings.shuffle,
                                    primary = false,
                                    onClick = { viewModel.shuffleTracks(dlTrackList) },
                                )
                                Spacer(Modifier.weight(1f))
                                Text(
                                    text = OfflineDownloadManager.formatBytes(totalSizeBytes),
                                    style = MussyMonoStyle,
                                    color = colors.textMuted,
                                )
                            }
                        }
                    }

                    if (activeList.isNotEmpty()) {
                        items(activeList, key = { "act_dl_${it.trackId}" }) { dl ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.accent.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = dl.title,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = when (dl.status) {
                                            DownloadStatus.FAILED -> dl.errorMessage ?: "Lỗi tải xuống"
                                            else -> "${strings.downloading} ${(dl.progressFraction * 100).toInt()}%"
                                        },
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (dl.status == DownloadStatus.FAILED) colors.statusNegative else colors.accent,
                                    )
                                }
                                IconButton(
                                    onClick = { viewModel.cancelDownload(dl.trackId) },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(Icons.Rounded.Close, contentDescription = strings.cancel, tint = colors.textMuted, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }

                    if (downloadedTracks.isEmpty() && activeList.isEmpty()) {
                        item(key = "dl_empty") {
                            LibraryEmptyState(
                                icon = Icons.Rounded.CloudDone,
                                title = strings.downloadsEmptyTitle,
                                subtitle = strings.downloadsEmptyDesc,
                            )
                        }
                    } else {
                        itemsIndexed(downloadedTracks, key = { _, info -> "dl_${info.trackId}" }) { idx, info ->
                            TrackRowItem(
                                track = info.track.copy(
                                    artistName = "${info.track.artistName} · ${info.qualityLabel} · ${OfflineDownloadManager.formatBytes(info.fileSizeBytes)}",
                                ),
                                isActive = playback.currentTrack?.id == info.trackId,
                                isLiked = info.track.id in likedIds,
                                onClick = { viewModel.playTracks(dlTrackList, idx) },
                                onSwipePlayNext = { viewModel.playNext(info.track) },
                                onSwipeToggleLike = { viewModel.toggleLike(info.track) },
                                modifier = Modifier.padding(horizontal = 8.dp),
                                trailingContent = {
                                    IconButton(
                                        onClick = { viewModel.deleteDownload(info.trackId) },
                                        modifier = Modifier.size(32.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.DeleteOutline,
                                            contentDescription = strings.delete,
                                            tint = colors.textMuted,
                                            modifier = Modifier.size(18.dp),
                                        )
                                    }
                                },
                            )
                        }
                    }
                }

                LibraryTab.LOCAL -> {
                    if (!hasLocalPermission) {
                        item(key = "local_perm") {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 20.dp, vertical = 28.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(16.dp))
                                    .padding(20.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(Icons.Rounded.LibraryMusic, null, tint = colors.accent, modifier = Modifier.size(40.dp))
                                Text(
                                    text = "Cấp quyền đọc nhạc trong máy",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.textPrimary,
                                )
                                Text(
                                    text = "Mussy sử dụng Android MediaStore để quét file MP3, FLAC, M4A, WAV ngoại tuyến và cho phép lọc theo thư mục.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                )
                                Spacer(Modifier.height(4.dp))
                                CompactCtaButton(
                                    icon = Icons.Rounded.Folder,
                                    label = "Cho phép & Quét nhạc máy",
                                    primary = true,
                                    onClick = { permissionLauncher.launch(viewModel.requiredLocalPermission) },
                                )
                            }
                        }
                    } else {
                        item(key = "local_bar") {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                if (localTracks.isNotEmpty()) {
                                    CompactCtaButton(
                                        icon = Icons.Rounded.PlayArrow,
                                        label = "Phát",
                                        primary = true,
                                        onClick = { viewModel.playTracks(localTracks, 0) },
                                    )
                                }
                                CompactCtaButton(
                                    icon = Icons.Rounded.Folder,
                                    label = "Thư mục (${localFolders.size})",
                                    primary = false,
                                    onClick = { showFolderSheet = true },
                                )
                                Spacer(Modifier.weight(1f))
                                if (isScanningLocal) {
                                    MussyPulseLoader(
                                        color = colors.accent,
                                        barWidth = 3.dp,
                                        maxHeight = 16.dp,
                                    )
                                } else {
                                    CompactCtaButton(
                                        icon = Icons.Rounded.Refresh,
                                        label = "Quét lại",
                                        primary = false,
                                        onClick = { viewModel.scanLocalMusic(silent = false) },
                                    )
                                }
                            }
                        }

                        if (isScanningLocal && localTracks.isEmpty()) {
                            item(key = "local_scanning_skeleton") {
                                TrackListSkeleton(count = 5)
                            }
                        } else if (localTracks.isEmpty()) {
                            item(key = "local_empty") {
                                LibraryEmptyState(
                                    icon = Icons.Rounded.LibraryMusic,
                                    title = "Không có file nhạc ngoại tuyến",
                                    subtitle = "Hãy copy file MP3/FLAC/M4A vào thư mục Music hoặc bật thêm thư mục trong mục Thư mục.",
                                )
                            }
                        } else {
                            itemsIndexed(localTracks, key = { idx, t -> "loc_${t.id}_$idx" }) { idx, track ->
                                TrackRowItem(
                                    track = track,
                                    isActive = playback.currentTrack?.id == track.id,
                                    isLiked = track.id in likedIds,
                                    onClick = { viewModel.playTracks(localTracks, idx) },
                                    onSwipePlayNext = { viewModel.playNext(track) },
                                    onSwipeToggleLike = { viewModel.toggleLike(track) },
                                    modifier = Modifier.padding(horizontal = 8.dp),
                                    trailingContent = {
                                        IconButton(onClick = { actionTrack = track }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Rounded.MoreVert, "Tùy chọn", tint = colors.textMuted, modifier = Modifier.size(18.dp))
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
}

@Composable
private fun CompactCtaButton(
    icon: ImageVector,
    label: String,
    primary: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (primary) colors.ctaPrimaryBg else colors.bgCard)
            .border(
                1.dp,
                if (primary) colors.ctaPrimaryBg else colors.borderHairline,
                RoundedCornerShape(10.dp),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = if (primary) colors.ctaPrimaryInk else colors.textPrimary,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
            color = if (primary) colors.ctaPrimaryInk else colors.textPrimary,
            maxLines = 1,
            softWrap = false,
        )
    }
}

@Composable
private fun LibraryEmptyState(
    icon: ImageVector,
    title: String,
    subtitle: String,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 28.dp, vertical = 40.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = colors.textMuted.copy(alpha = 0.65f),
            modifier = Modifier.size(38.dp),
        )
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
        )
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )
    }
}
