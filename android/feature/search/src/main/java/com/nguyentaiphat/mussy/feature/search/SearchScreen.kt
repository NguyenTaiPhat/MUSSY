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
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.NorthWest
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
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
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.MussyFloatingGenreCard
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.TrackListSkeleton
import com.nguyentaiphat.mussy.core.designsystem.component.TrackRowItem
import com.nguyentaiphat.mussy.core.designsystem.component.rememberGenreFloatPhase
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
    onOpenTasteOnboarding: (() -> Unit)? = null,
    contentBottomPadding: Dp = 0.dp,
    viewModel: SearchViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val history by viewModel.history.collectAsStateWithLifecycle()
    val recentlyPlayed by viewModel.recentlyPlayed.collectAsStateWithLifecycle()
    val discoveryArtists by viewModel.discoveryArtists.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val playlists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    var isSearchFocused by remember { mutableStateOf(false) }
    var actionTrack by remember { mutableStateOf<Track?>(null) }

    val dismissKeyboard: () -> Unit = {
        focusManager.clearFocus()
        keyboardController?.hide()
    }

    val runSearch: (String) -> Unit = { q ->
        dismissKeyboard()
        viewModel.submitSearch(q)
    }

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
            onOpenArtistTarget = onOpenArtist,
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
        dismissKeyboard()
        onOpenArtist?.invoke(artist.browseId?.takeIf { it.isNotBlank() } ?: artist.name)
    }

    val hasAnyResults = uiState.artists.isNotEmpty() || uiState.tracks.isNotEmpty()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas)
            .padding(top = 12.dp),
    ) {
        Column(modifier = Modifier.padding(horizontal = 16.dp)) {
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
                    .onFocusChanged { isSearchFocused = it.isFocused }
                    .clip(RoundedCornerShape(14.dp))
                    .border(
                        width = 1.dp,
                        color = if (isSearchFocused) colors.accent else colors.borderHairline,
                        shape = RoundedCornerShape(14.dp),
                    ),
                singleLine = true,
                placeholder = {
                    Text(
                        text = if (isEn) "Search songs, artists, moods..." else "Tìm bài hát, nghệ sĩ, tâm trạng...",
                        color = colors.textMuted,
                    )
                },
                leadingIcon = {
                    Icon(
                        Icons.Rounded.Search,
                        contentDescription = null,
                        tint = if (isSearchFocused) colors.accent else colors.textMuted,
                    )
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
                keyboardActions = KeyboardActions(onSearch = { runSearch(uiState.query) }),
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
        }

        // Real-time YouTube Music autocomplete refinement pills while typing
        if (uiState.query.isNotBlank() && uiState.suggestions.isNotEmpty()) {
            LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp),
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(
                    items = uiState.suggestions,
                    key = { "suggest_$it" },
                ) { suggestion ->
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(20.dp))
                            .background(colors.bgCard)
                            .border(1.dp, colors.borderHairline, RoundedCornerShape(20.dp))
                            .clickable { runSearch(suggestion) }
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.NorthWest,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(14.dp),
                        )
                        Text(
                            text = suggestion,
                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                            color = colors.textPrimary,
                            maxLines = 1,
                        )
                    }
                }
            }
        }

        if (!uiState.isLoading && uiState.errorMessage == null && uiState.query.isNotBlank() && hasAnyResults) {
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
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
            Spacer(Modifier.height(12.dp))
        }

        when {
            uiState.isLoading -> {
                TrackListSkeleton(
                    count = 7,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 16.dp),
                )
            }
            uiState.errorMessage != null -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = uiState.errorMessage!!,
                            color = colors.statusNegative,
                            textAlign = TextAlign.Center,
                        )
                        Spacer(Modifier.height(10.dp))
                        TextButton(onClick = { runSearch(uiState.query) }) {
                            Text(strings.retry, color = colors.accent)
                        }
                    }
                }
            }
            uiState.query.isBlank() -> {
                SearchIdleDiscoveryHub(
                    history = history,
                    trendingKeywords = uiState.trendingKeywords,
                    recentlyPlayed = recentlyPlayed,
                    discoveryArtists = discoveryArtists,
                    browseGenres = uiState.browseGenres,
                    quickPlayTracks = uiState.quickPlayTracks,
                    hasPersonalTaste = uiState.hasPersonalTaste,
                    activeTrackId = playback.currentTrack?.id,
                    likedIds = likedIds,
                    isEn = isEn,
                    clearLabel = strings.clear,
                    contentBottomPadding = contentBottomPadding,
                    onRunSearch = runSearch,
                    onRemoveHistory = viewModel::deleteHistoryItem,
                    onClearHistory = viewModel::clearHistory,
                    onOpenArtist = { target ->
                        dismissKeyboard()
                        onOpenArtist?.invoke(target)
                    },
                    onOpenTasteOnboarding = onOpenTasteOnboarding?.let { cb ->
                        {
                            dismissKeyboard()
                            cb()
                        }
                    },
                    onPlayTracks = { list, idx ->
                        dismissKeyboard()
                        viewModel.playTracks(list, idx)
                    },
                    onPlayNext = viewModel::playNext,
                    onToggleLike = viewModel::toggleLike,
                    onOpenTrackMenu = { actionTrack = it },
                )
            }
            !hasAnyResults -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(
                            text = if (isEn) {
                                "No matching artists or songs found for \"${uiState.query}\"."
                            } else {
                                "Không tìm thấy nghệ sĩ hoặc bài hát cho \"${uiState.query}\"."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.textSecondary,
                            textAlign = TextAlign.Center,
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            uiState.trendingKeywords.take(4).forEach { hint ->
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(20.dp))
                                        .background(colors.bgCard)
                                        .border(1.dp, colors.borderHairline, RoundedCornerShape(20.dp))
                                        .clickable { runSearch(hint) }
                                        .padding(horizontal = 12.dp, vertical = 7.dp),
                                ) {
                                    Text(
                                        text = hint,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textPrimary,
                                    )
                                }
                            }
                        }
                        TextButton(onClick = { viewModel.onQueryChanged("") }) {
                            Text(
                                text = if (isEn) "Clear search" else "Xóa từ khóa",
                                color = colors.accent,
                            )
                        }
                    }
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
                        contentPadding = PaddingValues(
                            start = 16.dp,
                            end = 16.dp,
                            bottom = contentBottomPadding + 24.dp,
                        ),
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
                    contentPadding = PaddingValues(
                        start = 16.dp,
                        end = 16.dp,
                        bottom = contentBottomPadding + 24.dp,
                    ),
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
                            onClick = {
                                dismissKeyboard()
                                viewModel.playResultAt(idx)
                            },
                            onSwipePlayNext = { viewModel.playNext(track) },
                            onSwipeToggleLike = { viewModel.toggleLike(track) },
                            onOpenArtist = onOpenArtist?.let { cb ->
                                { target ->
                                    dismissKeyboard()
                                    cb(target)
                                }
                            },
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SearchIdleDiscoveryHub(
    history: List<String>,
    trendingKeywords: List<String>,
    recentlyPlayed: List<Track>,
    discoveryArtists: List<SearchDiscoveryArtist>,
    browseGenres: List<com.nguyentaiphat.mussy.core.model.GenreItem>,
    quickPlayTracks: List<Track>,
    hasPersonalTaste: Boolean,
    activeTrackId: String?,
    likedIds: Set<String>,
    isEn: Boolean,
    clearLabel: String,
    contentBottomPadding: Dp,
    onRunSearch: (String) -> Unit,
    onRemoveHistory: (String) -> Unit,
    onClearHistory: () -> Unit,
    onOpenArtist: (String) -> Unit,
    onOpenTasteOnboarding: (() -> Unit)?,
    onPlayTracks: (List<Track>, Int) -> Unit,
    onPlayNext: (Track) -> Unit,
    onToggleLike: (Track) -> Unit,
    onOpenTrackMenu: (Track) -> Unit,
) {
    val colors = LocalMussyColors.current
    val floatPhase = rememberGenreFloatPhase()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = contentBottomPadding + 28.dp),
    ) {
        // 1. Recent Searches (if available)
        if (history.isNotEmpty()) {
            item(key = "idle_recent_searches") {
                Column(modifier = Modifier.padding(horizontal = 16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = if (isEn) "Recent searches" else "Tìm kiếm gần đây",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.textPrimary,
                        )
                        TextButton(
                            onClick = onClearHistory,
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                        ) {
                            Text(clearLabel, color = colors.textMuted, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        history.take(8).forEach { item ->
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(20.dp))
                                    .clickable { onRunSearch(item) }
                                    .padding(start = 12.dp, end = 6.dp, top = 7.dp, bottom = 7.dp),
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
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Spacer(Modifier.width(4.dp))
                                Icon(
                                    imageVector = Icons.Rounded.Close,
                                    contentDescription = if (isEn) "Remove history" else "Xóa lịch sử",
                                    tint = colors.textMuted,
                                    modifier = Modifier
                                        .size(16.dp)
                                        .clickable { onRemoveHistory(item) },
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.height(22.dp))
            }
        }

        // 2. Trending Search Keywords (1-tap search pills)
        if (trendingKeywords.isNotEmpty()) {
            item(key = "idle_trending_keywords") {
                Column(modifier = Modifier.padding(horizontal = 16.dp)) {
                    Text(
                        text = if (isEn) "Trending searches" else "Xu hướng tìm kiếm",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.textPrimary,
                    )
                    Spacer(Modifier.height(10.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        trendingKeywords.forEachIndexed { idx, keyword ->
                            val isHot = idx < 3
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(
                                        if (isHot) colors.accent.copy(alpha = 0.12f) else colors.bgCard,
                                    )
                                    .border(
                                        width = 1.dp,
                                        color = if (isHot) colors.accent.copy(alpha = 0.34f) else colors.borderHairline,
                                        shape = RoundedCornerShape(20.dp),
                                    )
                                    .clickable { onRunSearch(keyword) }
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                if (isHot) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.TrendingUp,
                                        contentDescription = null,
                                        tint = colors.accent,
                                        modifier = Modifier.size(14.dp),
                                    )
                                }
                                Text(
                                    text = keyword,
                                    style = MaterialTheme.typography.bodySmall.copy(
                                        fontWeight = if (isHot) FontWeight.SemiBold else FontWeight.Medium,
                                    ),
                                    color = if (isHot) colors.accent else colors.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.height(22.dp))
            }
        }

        // 3. Jump Back In — Recently Played Horizontal Strip (only when user has listening history)
        if (recentlyPlayed.isNotEmpty()) {
            item(key = "idle_recent_plays") {
                Text(
                    text = if (isEn) "Jump back in" else "Nghe lại gần đây",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    modifier = Modifier.padding(horizontal = 16.dp),
                )
                Spacer(Modifier.height(10.dp))
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    itemsIndexed(
                        items = recentlyPlayed.take(10),
                        key = { idx, t -> "recent_play_${t.id}_$idx" },
                    ) { idx, track ->
                        SearchRecentPlayCard(
                            track = track,
                            isActive = activeTrackId == track.id,
                            onClick = { onPlayTracks(recentlyPlayed, idx) },
                        )
                    }
                }
                Spacer(Modifier.height(22.dp))
            }
        }

        // 4. Featured & Followed Artists Strip
        if (discoveryArtists.isNotEmpty()) {
            item(key = "idle_artists") {
                Text(
                    text = if (isEn) "Artists to explore" else "Nghệ sĩ nổi bật",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    modifier = Modifier.padding(horizontal = 16.dp),
                )
                Spacer(Modifier.height(10.dp))
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    items(
                        items = discoveryArtists,
                        key = { it.id },
                    ) { artist ->
                        Column(
                            modifier = Modifier
                                .width(78.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { onOpenArtist(artist.target) }
                                .padding(vertical = 2.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(70.dp)
                                    .clip(CircleShape)
                                    .background(colors.bgCard)
                                    .border(
                                        width = if (artist.isFollowed) 1.5.dp else 1.dp,
                                        color = if (artist.isFollowed) colors.accent else colors.borderHairline,
                                        shape = CircleShape,
                                    ),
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
                                text = artist.subtitle,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (artist.isFollowed) colors.accent else colors.textMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
                Spacer(Modifier.height(22.dp))
            }
        }

        // 5. Browse by Mood & Genre (2-column Mussy floating genre cards)
        if (browseGenres.isNotEmpty()) {
            item(key = "idle_genres_header") {
                Text(
                    text = if (isEn) "Browse by genre & mood" else "Duyệt theo thể loại & tâm trạng",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    modifier = Modifier.padding(horizontal = 16.dp),
                )
                Spacer(Modifier.height(10.dp))
            }

            item(key = "idle_genres_grid") {
                val rows = browseGenres.chunked(2)
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    rows.forEachIndexed { rowIdx, pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            pair.forEachIndexed { colIdx, genre ->
                                MussyFloatingGenreCard(
                                    genre = genre,
                                    phaseState = floatPhase,
                                    phaseOffsetRad = (rowIdx * 2 + colIdx) * 0.85f,
                                    cardHeight = 104.dp,
                                    onClick = { onRunSearch(genre.searchQuery) },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            if (pair.size == 1) {
                                Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }

        // 6. Personalized Quick Play Tracks right inside Search (driven by UserTasteProfile)
        if (quickPlayTracks.isNotEmpty()) {
            item(key = "idle_quick_play_header") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (isEn) "Quick play for you" else "Gợi ý phát ngay",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.textPrimary,
                        )
                        Text(
                            text = when {
                                hasPersonalTaste && isEn -> "Curated from your music taste"
                                hasPersonalTaste -> "Tự sắp xếp theo gu âm nhạc của bạn"
                                isEn -> "Pick your favorite artists & songs to personalize"
                                else -> "Chọn gu nhạc để gợi ý đúng sở thích của bạn"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.textMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (onOpenTasteOnboarding != null) {
                            Text(
                                text = when {
                                    hasPersonalTaste && isEn -> "Edit taste"
                                    hasPersonalTaste -> "Chọn lại gu"
                                    isEn -> "Pick taste"
                                    else -> "Chọn gu"
                                },
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
                                color = colors.textSecondary,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable(onClick = onOpenTasteOnboarding)
                                    .padding(horizontal = 6.dp, vertical = 4.dp),
                            )
                        }
                        Text(
                            text = if (isEn) "Play all" else "Phát tất cả",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.accent,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { onPlayTracks(quickPlayTracks, 0) }
                                .padding(horizontal = 6.dp, vertical = 4.dp),
                        )
                    }
                }
                Spacer(Modifier.height(6.dp))
            }

            itemsIndexed(
                items = quickPlayTracks,
                key = { idx, t -> "quick_play_${t.id}_$idx" },
            ) { idx, track ->
                TrackRowItem(
                    track = track,
                    isActive = activeTrackId == track.id,
                    isLiked = track.id in likedIds,
                    onClick = { onPlayTracks(quickPlayTracks, idx) },
                    onSwipePlayNext = { onPlayNext(track) },
                    onSwipeToggleLike = { onToggleLike(track) },
                    onOpenArtist = onOpenArtist,
                    modifier = Modifier.padding(horizontal = 8.dp),
                    trailingContent = {
                        IconButton(
                            onClick = { onOpenTrackMenu(track) },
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
        }
    }
}

@Composable
private fun SearchRecentPlayCard(
    track: Track,
    isActive: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .width(114.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(12.dp))
                .background(colors.bgCard)
                .border(
                    width = if (isActive) 1.5.dp else 1.dp,
                    color = if (isActive) colors.accent else colors.borderHairline,
                    shape = RoundedCornerShape(12.dp),
                ),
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
                Icon(
                    imageVector = Icons.Rounded.MusicNote,
                    contentDescription = null,
                    tint = colors.textMuted,
                    modifier = Modifier.size(28.dp),
                )
            }
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(7.dp)
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(if (isActive) colors.accent else Color.Black.copy(alpha = 0.62f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.PlayArrow,
                    contentDescription = null,
                    tint = if (isActive) colors.accentInk else Color.White,
                    modifier = Modifier.size(16.dp),
                )
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(
            text = track.title,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
            color = if (isActive) colors.accent else colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = track.artistName,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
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
