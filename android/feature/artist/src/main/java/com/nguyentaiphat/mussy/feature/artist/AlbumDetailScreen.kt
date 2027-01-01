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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.BookmarkBorder
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Shuffle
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.AlbumOrPlaylistSkeletonLoader
import com.nguyentaiphat.mussy.core.designsystem.component.ClickableArtistCreditsText
import com.nguyentaiphat.mussy.core.designsystem.component.ClickableTrackTitleText
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.Track

@Composable
fun AlbumDetailScreen(
    onBack: () -> Unit,
    onOpenArtist: (idOrName: String) -> Unit,
    contentBottomPadding: Dp = 0.dp,
    viewModel: AlbumDetailViewModel = hiltViewModel(),
) {
    val ui by viewModel.uiState.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val isSaved by viewModel.isSaved.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val playlists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current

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
            onOpenAlbum = null,
            onDismiss = { actionTrack = null },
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
                text = ui.detail?.title ?: "Album",
                style = MaterialTheme.typography.titleMedium,
                color = colors.textPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
        }

        when {
            ui.isLoading -> {
                AlbumOrPlaylistSkeletonLoader(modifier = Modifier.fillMaxSize())
            }
            ui.detail == null -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(ui.error ?: "Không tải được album", color = colors.textSecondary)
                        TextButton(onClick = viewModel::load) { Text("Thử lại", color = colors.accent) }
                    }
                }
            }
            else -> {
                val album = ui.detail!!
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = contentBottomPadding + 20.dp),
                ) {
                    item(key = "album_header") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp, vertical = 8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(210.dp)
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(18.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (!album.coverUrl.isNullOrBlank()) {
                                    AsyncImage(
                                        model = album.coverUrl,
                                        contentDescription = album.title,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                } else {
                                    Icon(Icons.Rounded.Album, null, tint = colors.textMuted, modifier = Modifier.size(56.dp))
                                }
                            }

                            Spacer(Modifier.height(14.dp))

                            val typeLabel = when (album.releaseType) {
                                "ep" -> "EP"
                                "single" -> "Đĩa đơn"
                                else -> "Album"
                            }
                            Text(
                                text = listOfNotNull(typeLabel, album.year, "${album.tracks.size} bài hát").joinToString(" • "),
                                style = MussyBadgeStyle,
                                color = colors.accent,
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = album.title,
                                style = MaterialTheme.typography.headlineMedium,
                                color = colors.textPrimary,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = album.artistName,
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Normal),
                                color = colors.textSecondary,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { onOpenArtist(album.artistId ?: album.artistName) }
                                    .padding(horizontal = 8.dp, vertical = 2.dp),
                            )

                            Spacer(Modifier.height(14.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
                            ) {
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

                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(if (isSaved) colors.accent.copy(alpha = 0.16f) else colors.bgCard)
                                        .border(
                                            1.dp,
                                            if (isSaved) colors.accent else colors.borderHairline,
                                            RoundedCornerShape(12.dp),
                                        )
                                        .clickable(onClick = viewModel::toggleSaveAlbum)
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        imageVector = if (isSaved) Icons.Rounded.Bookmark else Icons.Rounded.BookmarkBorder,
                                        contentDescription = "Lưu album",
                                        tint = if (isSaved) colors.accent else colors.textPrimary,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Text(
                                        text = if (isSaved) "Đã lưu" else "Lưu",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (isSaved) colors.accent else colors.textPrimary,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                    }

                    itemsIndexed(album.tracks, key = { idx, t -> "alb_${t.id}_$idx" }) { idx, track ->
                        val isActive = playback.currentTrack?.id == track.id
                        val isLiked = track.id in likedIds
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 2.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (isActive) colors.bgRaised else Color.Transparent)
                                .clickable { viewModel.playAll(idx) }
                                .padding(horizontal = 10.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "${idx + 1}",
                                style = MussyMonoStyle,
                                color = if (isActive) colors.accent else colors.textMuted,
                                modifier = Modifier.width(26.dp),
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                ClickableTrackTitleText(
                                    title = track.title,
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Medium,
                                    ),
                                    color = if (isActive) colors.accent else colors.textPrimary,
                                    onOpenArtist = onOpenArtist,
                                )
                                ClickableArtistCreditsText(
                                    artistName = track.artistName,
                                    albumTitle = track.albumTitle,
                                    trackTitle = track.title,
                                    primaryArtistId = track.artistId,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                    onOpenArtist = onOpenArtist,
                                )
                            }
                            if (track.durationSec > 0) {
                                Text(
                                    text = formatDurationMs(track.durationSec * 1000L),
                                    style = MussyMonoStyle,
                                    color = colors.textMuted,
                                    modifier = Modifier.padding(horizontal = 4.dp),
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .clickable { viewModel.toggleLike(track) },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = if (isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                                    contentDescription = "Thích",
                                    tint = if (isLiked) colors.accent else colors.textMuted,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                            Spacer(Modifier.width(4.dp))
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .clickable { actionTrack = track },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.MoreVert,
                                    contentDescription = "Tùy chọn",
                                    tint = colors.textMuted,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
