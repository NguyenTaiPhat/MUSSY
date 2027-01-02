package com.nguyentaiphat.mussy.feature.artist

import android.view.TextureView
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Sort
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material.icons.rounded.VideocamOff
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.ArtistSkeletonLoader
import com.nguyentaiphat.mussy.core.designsystem.component.ClickableArtistCreditsText
import com.nguyentaiphat.mussy.core.designsystem.component.ClickableTrackTitleText
import com.nguyentaiphat.mussy.core.designsystem.component.MussySheetSystemBars
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.ArtistDurationBucket
import com.nguyentaiphat.mussy.core.model.ArtistTrackCategory
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.ArtistTrackSortBy
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.YtmArtistRelease

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ArtistScreen(
    onBack: () -> Unit,
    onOpenAlbum: (browseId: String, title: String?, artist: String?, cover: String?) -> Unit,
    onOpenArtist: (idOrName: String) -> Unit,
    onOpenArtistWithName: ((browseId: String?, name: String) -> Unit)? = null,
    contentBottomPadding: Dp = 0.dp,
    viewModel: ArtistViewModel = hiltViewModel(),
) {
    val ui by viewModel.uiState.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val playlists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current

    var showFilterSheet by remember { mutableStateOf(false) }
    var bioExpanded by remember { mutableStateOf(false) }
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
            onOpenArtist = null,
            onOpenArtistTarget = onOpenArtist,
            onOpenAlbum = selected.albumId?.let { aid ->
                { onOpenAlbum(aid, selected.albumTitle, selected.artistName, selected.coverUrl) }
            },
            onDismiss = { actionTrack = null },
        )
    }

    if (showFilterSheet) {
        ModalBottomSheet(
            onDismissRequest = { showFilterSheet = false },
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
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Sắp xếp & Bộ lọc",
                        style = MaterialTheme.typography.titleLarge,
                        color = colors.textPrimary,
                    )
                    if (ui.activeFilterCount > 0) {
                        TextButton(onClick = viewModel::resetFilters) {
                            Text("Đặt lại", color = colors.accent)
                        }
                    }
                }

                // 8 Sort Modes
                Text("Sắp xếp theo (8 chế độ)", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    ArtistTrackSortBy.entries.forEach { mode ->
                        FilterOptionChip(
                            label = sortModeLabel(mode),
                            selected = ui.filter.sortBy == mode,
                            onClick = { viewModel.setSortBy(mode) },
                        )
                    }
                }

                // Duration Bucket
                Text("Thời lượng", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FilterOptionChip("Tất cả", ui.filter.durationBucket == ArtistDurationBucket.ALL) {
                        viewModel.setDurationBucket(ArtistDurationBucket.ALL)
                    }
                    FilterOptionChip("< 3 phút", ui.filter.durationBucket == ArtistDurationBucket.SHORT) {
                        viewModel.setDurationBucket(ArtistDurationBucket.SHORT)
                    }
                    FilterOptionChip("3 – 5 phút", ui.filter.durationBucket == ArtistDurationBucket.MEDIUM) {
                        viewModel.setDurationBucket(ArtistDurationBucket.MEDIUM)
                    }
                    FilterOptionChip("> 5 phút", ui.filter.durationBucket == ArtistDurationBucket.LONG) {
                        viewModel.setDurationBucket(ArtistDurationBucket.LONG)
                    }
                }

                // Year Filter
                if (ui.availableYears.isNotEmpty()) {
                    Text("Năm phát hành", style = MaterialTheme.typography.labelMedium, color = colors.textSecondary)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        item {
                            FilterOptionChip("Tất cả năm", ui.filter.year == "all") {
                                viewModel.setYear("all")
                            }
                        }
                        items(ui.availableYears) { yr ->
                            FilterOptionChip(yr, ui.filter.year == yr) {
                                viewModel.setYear(yr)
                            }
                        }
                        item {
                            FilterOptionChip("Chưa rõ", ui.filter.year == "unknown") {
                                viewModel.setYear("unknown")
                            }
                        }
                    }
                }

                // Liked Only — clean borderless row, selected turns orange text + icon (no frame)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { viewModel.toggleLikedOnly() }
                        .padding(horizontal = 4.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Icon(
                            imageVector = if (ui.filter.likedOnly) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                            contentDescription = null,
                            tint = if (ui.filter.likedOnly) colors.accent else colors.textSecondary,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = "Chỉ hiển thị bài đã thích",
                            style = MaterialTheme.typography.bodyMedium.copy(
                                fontWeight = if (ui.filter.likedOnly) FontWeight.SemiBold else FontWeight.Normal,
                            ),
                            color = if (ui.filter.likedOnly) colors.accent else colors.textPrimary,
                        )
                    }
                    if (ui.filter.likedOnly) {
                        Icon(Icons.Rounded.Check, contentDescription = null, tint = colors.accent)
                    }
                }

                Spacer(Modifier.height(6.dp))
            }
        }
    }

    when {
        ui.isLoading -> {
            ArtistSkeletonLoader(
                modifier = Modifier
                    .fillMaxSize()
                    .background(colors.bgCanvas),
            )
        }
        ui.detail == null -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(colors.bgCanvas)
                    .padding(24.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        text = ui.error ?: "Không tải được trang nghệ sĩ",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        TextButton(onClick = onBack) { Text("Quay lại", color = colors.textSecondary) }
                        TextButton(onClick = viewModel::load) { Text("Thử lại", color = colors.accent) }
                    }
                }
            }
        }
        else -> {
            val artist = ui.detail!!
            var visibleTrackCount by remember(artist.browseId, ui.filter) {
                mutableIntStateOf(INITIAL_VISIBLE_ARTIST_TRACKS)
            }
            val visibleTracks = remember(ui.filteredTracks, visibleTrackCount) {
                ui.filteredTracks.take(visibleTrackCount)
            }
            val remainingTracks = (ui.filteredTracks.size - visibleTracks.size).coerceAtLeast(0)

            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .background(colors.bgCanvas),
                contentPadding = PaddingValues(bottom = contentBottomPadding + 24.dp),
            ) {
                // Hero Banner (Image + Optional Silent Looping Hero Video)
                item(key = "artist_hero") {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(265.dp),
                    ) {
                        if (!artist.bannerUrl.isNullOrBlank()) {
                            AsyncImage(
                                model = artist.bannerUrl,
                                contentDescription = artist.name,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(colors.bgRaised),
                            )
                        }

                        if (!ui.heroVideoUrl.isNullOrBlank() && ui.heroVideoEnabled) {
                            MutedHeroVideoBanner(
                                videoUrl = ui.heroVideoUrl!!,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }

                        // Scrim gradient into canvas
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(
                                    Brush.verticalGradient(
                                        colorStops = arrayOf(
                                            0.0f to Color.Black.copy(alpha = 0.42f),
                                            0.55f to Color.Black.copy(alpha = 0.25f),
                                            1.0f to colors.bgCanvasSolid,
                                        ),
                                    ),
                                ),
                        )

                        // Top controls: Back + optional Hero Video toggle
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            IconButton(
                                onClick = onBack,
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(CircleShape)
                                    .background(Color.Black.copy(alpha = 0.50f)),
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                    contentDescription = "Quay lại",
                                    tint = Color.White,
                                )
                            }

                            if (!ui.heroVideoUrl.isNullOrBlank()) {
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(Color.Black.copy(alpha = 0.52f))
                                        .clickable(onClick = viewModel::toggleHeroVideo)
                                        .padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        imageVector = if (ui.heroVideoEnabled) Icons.Rounded.Videocam else Icons.Rounded.VideocamOff,
                                        contentDescription = "Video nền",
                                        tint = if (ui.heroVideoEnabled) colors.accent else Color.White.copy(alpha = 0.7f),
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Text(
                                        text = if (ui.heroVideoEnabled) "MV nền" else "Ảnh tĩnh",
                                        style = MussyBadgeStyle,
                                        color = Color.White,
                                    )
                                }
                            }
                        }

                        // Bottom Artist Identity Row
                        Row(
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            if (!artist.avatarUrl.isNullOrBlank()) {
                                AsyncImage(
                                    model = artist.avatarUrl,
                                    contentDescription = artist.name,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(68.dp)
                                        .clip(CircleShape)
                                        .border(2.dp, colors.accent.copy(alpha = 0.75f), CircleShape),
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = artist.name,
                                    style = MaterialTheme.typography.headlineMedium,
                                    color = colors.textPrimary,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                val subLine = buildString {
                                    artist.subscriberCount?.let { append(it) }
                                    if (isNotEmpty()) append(" • ")
                                    append("${artist.tracks.size} bài hát")
                                }
                                Text(
                                    text = subLine,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.textSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }

                // Action Row: Play / Shuffle / Radio / Follow
                item(key = "artist_actions") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.ctaPrimaryBg)
                                .clickable { viewModel.playFiltered(0) }
                                .padding(horizontal = 16.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Rounded.PlayArrow, null, tint = colors.ctaPrimaryInk, modifier = Modifier.size(18.dp))
                            Text(
                                text = "Phát",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.ctaPrimaryInk,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }

                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .clickable(onClick = viewModel::shuffleFiltered)
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(Icons.Rounded.Shuffle, null, tint = colors.textPrimary, modifier = Modifier.size(17.dp))
                            Text(
                                text = "Trộn",
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.textPrimary,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }

                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .clickable(onClick = viewModel::startArtistRadio)
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(Icons.Rounded.Radio, null, tint = colors.accent, modifier = Modifier.size(17.dp))
                            Text(
                                text = "Radio",
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.textPrimary,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }

                        Spacer(Modifier.weight(1f))

                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (ui.isFollowed) colors.accent.copy(alpha = 0.16f) else colors.bgCard)
                                .border(
                                    1.dp,
                                    if (ui.isFollowed) colors.accent else colors.borderHairline,
                                    RoundedCornerShape(12.dp),
                                )
                                .clickable(onClick = viewModel::toggleFollow)
                                .padding(horizontal = 11.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                imageVector = if (ui.isFollowed) Icons.Rounded.Check else Icons.Rounded.PersonAdd,
                                contentDescription = "Theo dõi",
                                tint = if (ui.isFollowed) colors.accent else colors.textPrimary,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = if (ui.isFollowed) "Đang theo dõi" else "Theo dõi",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = if (ui.isFollowed) colors.accent else colors.textPrimary,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }
                }

                // Collapsible Bio
                if (!artist.bio.isNullOrBlank()) {
                    item(key = "artist_bio") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 4.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .clickable { bioExpanded = !bioExpanded }
                                .padding(12.dp),
                        ) {
                            Text(
                                text = artist.bio!!,
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textSecondary,
                                maxLines = if (bioExpanded) 20 else 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = if (bioExpanded) "Thu gọn" else "Xem tiểu sử",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accent,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                        }
                    }
                }

                // Track Filter / Search / 8-Sort Toolbar
                item(key = "artist_filter_bar") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "Bài hát (${ui.filteredTracks.size})",
                                style = MaterialTheme.typography.titleLarge,
                                color = colors.textPrimary,
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                // Borderless Sort & Filter trigger — active turns coral-orange text + icon (no frame)
                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable { showFilterSheet = true }
                                        .padding(horizontal = 6.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        imageVector = if (ui.activeFilterCount > 0) Icons.Rounded.FilterList else Icons.AutoMirrored.Rounded.Sort,
                                        contentDescription = "Lọc & Sắp xếp",
                                        tint = if (ui.activeFilterCount > 0) colors.accent else colors.textSecondary,
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Text(
                                        text = if (ui.activeFilterCount > 0) {
                                            "${sortModeLabel(ui.filter.sortBy)} · ${ui.activeFilterCount}"
                                        } else {
                                            sortModeLabel(ui.filter.sortBy)
                                        },
                                        style = MaterialTheme.typography.labelMedium.copy(
                                            fontWeight = if (ui.activeFilterCount > 0) FontWeight.SemiBold else FontWeight.Medium,
                                        ),
                                        color = if (ui.activeFilterCount > 0) colors.accent else colors.textSecondary,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }
                        }

                        // Category Tabs (All / Solo / Collabs) + Search inside artist
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            FilterOptionChip("Tất cả", ui.filter.category == ArtistTrackCategory.ALL) {
                                viewModel.setCategory(ArtistTrackCategory.ALL)
                            }
                            FilterOptionChip("Solo", ui.filter.category == ArtistTrackCategory.SOLO) {
                                viewModel.setCategory(ArtistTrackCategory.SOLO)
                            }
                            FilterOptionChip("Collab", ui.filter.category == ArtistTrackCategory.COLLABS) {
                                viewModel.setCategory(ArtistTrackCategory.COLLABS)
                            }
                        }

                        // In-artist quick search box
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(40.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp))
                                .padding(horizontal = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Search,
                                contentDescription = null,
                                tint = colors.textMuted,
                                modifier = Modifier.size(18.dp),
                            )
                            Box(modifier = Modifier.weight(1f)) {
                                if (ui.filter.query.isEmpty()) {
                                    Text(
                                        text = "Lọc nhanh bài hát của ${artist.name}…",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                BasicTextField(
                                    value = ui.filter.query,
                                    onValueChange = viewModel::setQuery,
                                    singleLine = true,
                                    textStyle = MaterialTheme.typography.bodySmall.copy(color = colors.textPrimary),
                                    cursorBrush = SolidColor(colors.accent),
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                            if (ui.filter.query.isNotEmpty()) {
                                Icon(
                                    imageVector = Icons.Rounded.Close,
                                    contentDescription = "Xóa",
                                    tint = colors.textMuted,
                                    modifier = Modifier
                                        .size(18.dp)
                                        .clickable { viewModel.setQuery("") },
                                )
                            }
                        }
                    }
                }

                // Filtered Tracks List
                if (ui.filteredTracks.isEmpty()) {
                    item(key = "artist_no_tracks") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 24.dp, vertical = 24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = "Không có bài hát khớp bộ lọc hiện tại",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.textSecondary,
                            )
                            if (ui.activeFilterCount > 0 || ui.filter.query.isNotEmpty() || ui.filter.category != ArtistTrackCategory.ALL) {
                                TextButton(onClick = viewModel::resetFilters) {
                                    Text("Xóa toàn bộ bộ lọc", color = colors.accent)
                                }
                            }
                        }
                    }
                } else {
                    itemsIndexed(
                        items = visibleTracks,
                        key = { idx, t -> "artist_track_${t.id}_$idx" },
                    ) { idx, track ->
                        ArtistTrackRow(
                            rank = idx + 1,
                            track = track,
                            currentArtistName = artist.name,
                            isActive = playback.currentTrack?.id == track.id,
                            isLiked = track.id in likedIds,
                            onClick = { viewModel.playFiltered(idx) },
                            onOpenArtist = onOpenArtist,
                            onToggleLike = { viewModel.toggleLike(track) },
                            onMore = { actionTrack = track },
                        )
                    }

                    if (remainingTracks > 0 || visibleTracks.size > INITIAL_VISIBLE_ARTIST_TRACKS) {
                        item(key = "artist_load_more") {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 12.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                if (remainingTracks > 0) {
                                    val nextStep = minOf(LOAD_MORE_ARTIST_TRACKS_STEP, remainingTracks)
                                    Row(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(colors.bgCard)
                                            .border(1.dp, colors.borderHairline, CircleShape)
                                            .clickable { visibleTrackCount += LOAD_MORE_ARTIST_TRACKS_STEP }
                                            .padding(horizontal = 16.dp, vertical = 9.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.ExpandMore,
                                            contentDescription = null,
                                            tint = colors.accent,
                                            modifier = Modifier.size(18.dp),
                                        )
                                        Text(
                                            text = "Tải thêm (+$nextStep · còn $remainingTracks bài)",
                                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                            color = colors.textPrimary,
                                        )
                                    }
                                }
                                if (visibleTracks.size > INITIAL_VISIBLE_ARTIST_TRACKS) {
                                    Text(
                                        text = "Thu gọn",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
                                        color = colors.textMuted,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .clickable { visibleTrackCount = INITIAL_VISIBLE_ARTIST_TRACKS }
                                            .padding(horizontal = 10.dp, vertical = 9.dp),
                                    )
                                }
                            }
                        }
                    }
                }

                // Albums Shelf
                if (artist.albums.isNotEmpty()) {
                    item(key = "artist_albums") {
                        Spacer(Modifier.height(18.dp))
                        Text(
                            text = "Album",
                            style = MaterialTheme.typography.titleLarge,
                            color = colors.textPrimary,
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            items(artist.albums, key = { it.id }) { release ->
                                ReleaseCard(
                                    release = release,
                                    onClick = {
                                        onOpenAlbum(
                                            release.browseId ?: release.id,
                                            release.title,
                                            artist.name,
                                            release.coverUrl,
                                        )
                                    },
                                )
                            }
                        }
                    }
                }

                // Singles & EPs Shelf
                if (artist.singles.isNotEmpty()) {
                    item(key = "artist_singles") {
                        Spacer(Modifier.height(18.dp))
                        Text(
                            text = "Đĩa đơn & EP",
                            style = MaterialTheme.typography.titleLarge,
                            color = colors.textPrimary,
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            items(artist.singles, key = { it.id }) { release ->
                                ReleaseCard(
                                    release = release,
                                    onClick = {
                                        onOpenAlbum(
                                            release.browseId ?: release.id,
                                            release.title,
                                            artist.name,
                                            release.coverUrl,
                                        )
                                    },
                                )
                            }
                        }
                    }
                }

                // Related Artists Shelf
                if (artist.relatedArtists.isNotEmpty()) {
                    item(key = "artist_related") {
                        Spacer(Modifier.height(18.dp))
                        Text(
                            text = "Nghệ sĩ tương tự",
                            style = MaterialTheme.typography.titleLarge,
                            color = colors.textPrimary,
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            itemsIndexed(
                                items = artist.relatedArtists,
                                key = { idx, rel -> "rel_${rel.id}_$idx" },
                            ) { _, rel ->
                                Column(
                                    modifier = Modifier
                                        .width(98.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable {
                                            if (onOpenArtistWithName != null) {
                                                onOpenArtistWithName(rel.browseId, rel.name)
                                            } else {
                                                onOpenArtist(rel.browseId?.takeIf { it.isNotBlank() } ?: rel.name)
                                            }
                                        }
                                        .padding(vertical = 4.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(84.dp)
                                            .clip(CircleShape)
                                            .background(colors.bgCard)
                                            .border(1.dp, colors.borderHairline, CircleShape),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        if (!rel.avatarUrl.isNullOrBlank()) {
                                            AsyncImage(
                                                model = rel.avatarUrl,
                                                contentDescription = rel.name,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxSize(),
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Rounded.Person,
                                                contentDescription = null,
                                                tint = colors.textMuted,
                                                modifier = Modifier.size(34.dp),
                                            )
                                        }
                                    }
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        text = rel.name,
                                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    rel.subtitle?.let { sub ->
                                        Text(
                                            text = sub,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.textMuted,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MutedHeroVideoBanner(
    videoUrl: String,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val heroPlayer = remember(videoUrl) {
        ExoPlayer.Builder(context).build().apply {
            volume = 0f
            repeatMode = Player.REPEAT_MODE_ONE
            setMediaItem(MediaItem.fromUri(videoUrl))
            prepare()
            playWhenReady = true
        }
    }

    DisposableEffect(lifecycleOwner, heroPlayer) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> heroPlayer.pause()
                Lifecycle.Event.ON_START -> heroPlayer.play()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            heroPlayer.release()
        }
    }

    AndroidView(
        factory = { ctx ->
            TextureView(ctx).also { tv ->
                heroPlayer.setVideoTextureView(tv)
            }
        },
        modifier = modifier,
    )
}

private const val INITIAL_VISIBLE_ARTIST_TRACKS = 8
private const val LOAD_MORE_ARTIST_TRACKS_STEP = 12

@Composable
private fun ArtistTrackRow(
    rank: Int,
    track: Track,
    currentArtistName: String,
    isActive: Boolean,
    isLiked: Boolean,
    onClick: () -> Unit,
    onOpenArtist: (idOrName: String) -> Unit,
    onToggleLike: () -> Unit,
    onMore: () -> Unit,
) {
    val colors = LocalMussyColors.current
    val formattedPlays = remember(track.playCount, track.playCountText) {
        ArtistTrackFilters.formatPlayCount(track.playCount, track.playCountText, vi = true)
    }
    val year = remember(track.releaseYear, track.releaseDate) {
        ArtistTrackFilters.getTrackReleaseYear(track)
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp, vertical = 2.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (isActive) colors.bgRaised else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = "$rank",
            style = MussyMonoStyle,
            color = if (isActive) colors.accent else colors.textMuted,
            modifier = Modifier.width(24.dp),
        )
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(colors.bgCard),
            contentAlignment = Alignment.Center,
        ) {
            if (!track.coverUrl.isNullOrBlank()) {
                AsyncImage(
                    model = track.coverUrl,
                    contentDescription = track.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Icon(Icons.Rounded.MusicNote, null, tint = colors.textMuted, modifier = Modifier.size(20.dp))
            }
        }
        Spacer(Modifier.width(10.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            ClickableTrackTitleText(
                title = track.title,
                style = MaterialTheme.typography.bodyMedium.copy(
                    fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Medium,
                ),
                color = if (isActive) colors.accent else colors.textPrimary,
                onOpenArtist = onOpenArtist,
            )
            val metaLine = buildList {
                if (!track.albumTitle.isNullOrBlank()) add(track.albumTitle!!)
                if (formattedPlays != null) add("$formattedPlays lượt phát")
                if (year != null) add(year)
            }.joinToString(" • ")
            ClickableArtistCreditsText(
                artistName = track.artistName,
                albumTitle = track.albumTitle,
                trackTitle = track.title,
                primaryArtistId = track.artistId,
                trailingMeta = metaLine.ifBlank { null },
                omitArtistName = currentArtistName,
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
                .clickable(onClick = onToggleLike),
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
                .clickable(onClick = onMore),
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

@Composable
private fun ReleaseCard(
    release: YtmArtistRelease,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .width(134.dp)
            .clickable(onClick = onClick),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(12.dp))
                .background(colors.bgCard)
                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp)),
            contentAlignment = Alignment.Center,
        ) {
            if (!release.coverUrl.isNullOrBlank()) {
                AsyncImage(
                    model = release.coverUrl,
                    contentDescription = release.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Icon(Icons.Rounded.Album, null, tint = colors.textMuted, modifier = Modifier.size(32.dp))
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(
            text = release.title,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            color = colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        val sub = listOfNotNull(
            when (release.releaseType) {
                "ep" -> "EP"
                "single" -> "Đĩa đơn"
                else -> "Album"
            },
            release.year,
        ).joinToString(" • ")
        Text(
            text = sub,
            style = MaterialTheme.typography.bodySmall,
            color = colors.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun FilterOptionChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall.copy(
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            ),
            color = if (selected) colors.accent else colors.textSecondary,
            maxLines = 1,
            softWrap = false,
        )
    }
}

private fun sortModeLabel(mode: ArtistTrackSortBy): String = when (mode) {
    ArtistTrackSortBy.POPULAR -> "Phổ biến"
    ArtistTrackSortBy.VIEWS_DESC -> "Lượt nghe ↓"
    ArtistTrackSortBy.VIEWS_ASC -> "Lượt nghe ↑"
    ArtistTrackSortBy.RELEASE_DESC -> "Mới nhất"
    ArtistTrackSortBy.RELEASE_ASC -> "Cũ nhất"
    ArtistTrackSortBy.DURATION_DESC -> "Dài nhất"
    ArtistTrackSortBy.DURATION_ASC -> "Ngắn nhất"
    ArtistTrackSortBy.TITLE_ASC -> "Tên A–Z"
}
