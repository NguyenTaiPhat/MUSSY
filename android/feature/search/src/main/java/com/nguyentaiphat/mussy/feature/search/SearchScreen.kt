package com.nguyentaiphat.mussy.feature.search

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Verified
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.TrackListSkeleton
import com.nguyentaiphat.mussy.core.designsystem.component.TrackRowItem
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.YtmRelatedArtist

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SearchScreen(
    initialQuery: String? = null,
    onOpenArtist: ((String) -> Unit)? = null,
    onOpenAlbum: ((browseId: String, title: String?, artist: String?, cover: String?) -> Unit)? = null,
    contentBottomPadding: Dp = 0.dp,
    viewModel: SearchViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val history by viewModel.history.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val playlists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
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
            onOpenArtist = onOpenArtist?.let { cb -> { cb(selected.artistId ?: selected.artistName) } },
            onOpenAlbum = if (onOpenAlbum != null && !selected.albumId.isNullOrBlank()) {
                { onOpenAlbum(selected.albumId!!, selected.albumTitle, selected.artistName, selected.coverUrl) }
            } else null,
            onDismiss = { actionTrack = null },
        )
    }

    LaunchedEffect(initialQuery) {
        if (!initialQuery.isNullOrBlank() && uiState.query != initialQuery) {
            viewModel.submitSearch(initialQuery)
        }
    }

    val openArtistTarget: (YtmRelatedArtist) -> Unit = { artist ->
        onOpenArtist?.invoke(artist.browseId?.takeIf { it.isNotBlank() } ?: artist.name)
    }

    val hasAnyResults = uiState.artists.isNotEmpty() || uiState.tracks.isNotEmpty()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas)
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        Text(
            text = strings.navSearch,
            style = MaterialTheme.typography.headlineMedium,
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(10.dp))

        TextField(
            value = uiState.query,
            onValueChange = viewModel::onQueryChanged,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp)),
            singleLine = true,
            placeholder = {
                Text(
                    text = if (isEn) "Search songs, artists..." else "Nhập tên bài hát, nghệ sĩ...",
                    color = colors.textMuted,
                )
            },
            leadingIcon = {
                Icon(Icons.Rounded.Search, contentDescription = null, tint = colors.textMuted)
            },
            trailingIcon = {
                if (uiState.query.isNotEmpty()) {
                    IconButton(onClick = { viewModel.onQueryChanged("") }) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = strings.delete,
                            tint = colors.textMuted,
                        )
                    }
                }
            },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { viewModel.submitSearch() }),
            colors = TextFieldDefaults.colors(
                focusedContainerColor = colors.bgCard,
                unfocusedContainerColor = colors.bgCard,
                focusedIndicatorColor = Color.Transparent,
                unfocusedIndicatorColor = Color.Transparent,
                focusedTextColor = colors.textPrimary,
                unfocusedTextColor = colors.textPrimary,
                cursorColor = colors.accent,
            ),
        )

        if (!uiState.isLoading && uiState.errorMessage == null && uiState.query.isNotBlank() && hasAnyResults) {
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SearchFilterTabText(
                    label = if (isEn) "All" else "Tất cả",
                    selected = uiState.selectedTab == SearchFilterTab.ALL,
                    onClick = { viewModel.selectTab(SearchFilterTab.ALL) },
                )
                SearchFilterTabText(
                    label = strings.tabArtists,
                    selected = uiState.selectedTab == SearchFilterTab.ARTISTS,
                    onClick = { viewModel.selectTab(SearchFilterTab.ARTISTS) },
                )
                SearchFilterTabText(
                    label = if (isEn) "Songs" else "Bài hát",
                    selected = uiState.selectedTab == SearchFilterTab.SONGS,
                    onClick = { viewModel.selectTab(SearchFilterTab.SONGS) },
                )
            }
            Spacer(Modifier.height(8.dp))
        } else {
            Spacer(Modifier.height(14.dp))
        }

        when {
            uiState.isLoading -> {
                TrackListSkeleton(count = 7, modifier = Modifier.fillMaxSize())
            }
            uiState.errorMessage != null -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(uiState.errorMessage!!, color = colors.statusNegative)
                        Spacer(Modifier.height(8.dp))
                        TextButton(onClick = { viewModel.submitSearch() }) {
                            Text(strings.retry, color = colors.accent)
                        }
                    }
                }
            }
            uiState.query.isBlank() && history.isNotEmpty() -> {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = if (isEn) "Recent searches" else "Tìm kiếm gần đây",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                    )
                    TextButton(onClick = viewModel::clearHistory) {
                        Text(strings.clear, color = colors.textMuted)
                    }
                }
                Spacer(Modifier.height(8.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    history.forEach { item ->
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(20.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(20.dp))
                                .clickable { viewModel.submitSearch(item) }
                                .padding(start = 12.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.History,
                                contentDescription = null,
                                tint = colors.textMuted,
                                modifier = Modifier.size(15.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = item,
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textPrimary,
                            )
                            Spacer(Modifier.width(4.dp))
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = if (isEn) "Remove history" else "Xóa lịch sử",
                                tint = colors.textMuted,
                                modifier = Modifier
                                    .size(16.dp)
                                    .clickable { viewModel.deleteHistoryItem(item) },
                            )
                        }
                    }
                }
            }
            !hasAnyResults && uiState.query.isNotBlank() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = if (isEn) "No matching artists or songs found." else "Không tìm thấy nghệ sĩ hoặc bài hát phù hợp.",
                        color = colors.textSecondary,
                    )
                }
            }
            uiState.selectedTab == SearchFilterTab.ARTISTS -> {
                if (uiState.tabArtists.isEmpty()) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Text(
                            text = if (isEn) "No matching artists found." else "Không tìm thấy nghệ sĩ phù hợp.",
                            color = colors.textSecondary,
                        )
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(bottom = contentBottomPadding + 24.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        items(
                            items = uiState.tabArtists,
                            key = { "artist_tab_${it.id}" },
                        ) { artist ->
                            SearchArtistRow(
                                artist = artist,
                                fallbackSubtitle = if (isEn) "Artist" else "Nghệ sĩ",
                                avatarSize = 54.dp,
                                onClick = { openArtistTarget(artist) },
                            )
                        }
                    }
                }
            }
            else -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = contentBottomPadding + 24.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    if (uiState.selectedTab == SearchFilterTab.ALL && uiState.artists.isNotEmpty()) {
                        item(key = "artists_header") {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 2.dp, bottom = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = strings.tabArtists,
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.textPrimary,
                                )
                                if (uiState.tabArtists.size > 1) {
                                    Text(
                                        text = if (isEn) "See all" else "Xem tất cả",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
                                        color = colors.accent,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable { viewModel.selectTab(SearchFilterTab.ARTISTS) }
                                            .padding(horizontal = 6.dp, vertical = 4.dp),
                                    )
                                }
                            }
                        }

                        item(key = "top_artist_${uiState.artists.first().id}") {
                            SearchArtistRow(
                                artist = uiState.artists.first(),
                                fallbackSubtitle = if (isEn) "Artist" else "Nghệ sĩ",
                                avatarSize = 60.dp,
                                emphasized = true,
                                onClick = { openArtistTarget(uiState.artists.first()) },
                            )
                        }

                        if (uiState.artists.size > 1) {
                            item(key = "more_artists_carousel") {
                                LazyRow(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 10.dp, bottom = 4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    items(
                                        items = uiState.artists.drop(1).take(8),
                                        key = { "artist_chip_${it.id}" },
                                    ) { artist ->
                                        SearchArtistMiniCard(
                                            artist = artist,
                                            fallbackSubtitle = if (isEn) "Artist" else "Nghệ sĩ",
                                            onClick = { openArtistTarget(artist) },
                                        )
                                    }
                                }
                            }
                        }

                        if (uiState.tracks.isNotEmpty()) {
                            item(key = "songs_header") {
                                Text(
                                    text = if (isEn) "Songs" else "Bài hát",
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.textPrimary,
                                    modifier = Modifier.padding(top = 14.dp, bottom = 4.dp),
                                )
                            }
                        }
                    }

                    itemsIndexed(
                        items = uiState.tracks,
                        key = { idx, t -> "${t.id}_$idx" },
                    ) { idx, track ->
                        TrackRowItem(
                            track = track,
                            isActive = playback.currentTrack?.id == track.id,
                            isLiked = track.id in likedIds,
                            onClick = { viewModel.playResultAt(idx) },
                            onSwipePlayNext = { viewModel.playNext(track) },
                            onSwipeToggleLike = { viewModel.toggleLike(track) },
                            trailingContent = {
                                IconButton(
                                    onClick = { actionTrack = track },
                                    modifier = Modifier.size(32.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.MoreVert,
                                        contentDescription = if (isEn) "Options" else "Tùy chọn",
                                        tint = colors.textMuted,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            },
                        )
                    }
                    if (uiState.continuation != null) {
                        item(key = "load_more") {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 14.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (uiState.isLoadingMore) {
                                    TrackListSkeleton(count = 2)
                                } else {
                                    OutlinedButton(onClick = viewModel::loadMore) {
                                        Text(
                                            text = if (isEn) "Load more results" else "Tải thêm kết quả",
                                            color = colors.textPrimary,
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
private fun SearchFilterTabText(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 4.dp, vertical = 6.dp),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium.copy(
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            ),
            color = if (selected) colors.accent else colors.textSecondary,
            maxLines = 1,
            softWrap = false,
        )
    }
}

@Composable
private fun SearchArtistRow(
    artist: YtmRelatedArtist,
    fallbackSubtitle: String,
    avatarSize: Dp,
    emphasized: Boolean = false,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    val shape = RoundedCornerShape(16.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.bgCard)
            .border(1.dp, colors.borderHairline, shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = if (emphasized) 12.dp else 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(avatarSize)
                .clip(CircleShape)
                .background(colors.bgRaised)
                .border(1.dp, colors.borderHairline, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            if (!artist.avatarUrl.isNullOrBlank()) {
                AsyncImage(
                    model = artist.avatarUrl,
                    contentDescription = artist.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Icon(
                    imageVector = Icons.Rounded.Person,
                    contentDescription = null,
                    tint = colors.textMuted,
                    modifier = Modifier.size(avatarSize * 0.48f),
                )
            }
        }

        Spacer(Modifier.width(14.dp))

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Text(
                    text = artist.name,
                    style = if (emphasized) {
                        MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold)
                    } else {
                        MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold)
                    },
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (emphasized && !artist.browseId.isNullOrBlank()) {
                    Icon(
                        imageVector = Icons.Rounded.Verified,
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
            Text(
                text = artist.subtitle?.takeIf { it.isNotBlank() } ?: fallbackSubtitle,
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        Spacer(Modifier.width(8.dp))

        Icon(
            imageVector = Icons.Rounded.ChevronRight,
            contentDescription = null,
            tint = colors.textMuted,
            modifier = Modifier.size(22.dp),
        )
    }
}

@Composable
private fun SearchArtistMiniCard(
    artist: YtmRelatedArtist,
    fallbackSubtitle: String,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .width(72.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .size(64.dp)
                .clip(CircleShape)
                .background(colors.bgCard)
                .border(1.dp, colors.borderHairline, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            if (!artist.avatarUrl.isNullOrBlank()) {
                AsyncImage(
                    model = artist.avatarUrl,
                    contentDescription = artist.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Icon(
                    imageVector = Icons.Rounded.Person,
                    contentDescription = null,
                    tint = colors.textMuted,
                    modifier = Modifier.size(28.dp),
                )
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(
            text = artist.name,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
            color = colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
        Text(
            text = fallbackSubtitle,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
