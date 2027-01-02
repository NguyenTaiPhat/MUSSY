package com.nguyentaiphat.mussy.feature.home

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.rounded.AutoGraph
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.HomeSkeletonLoader
import com.nguyentaiphat.mussy.core.designsystem.component.MussyLogo
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.model.TasteQuickPicksRanker
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.YtmHomeSection
import com.nguyentaiphat.mussy.core.ytmusic.CuratedFallbackCatalog
import com.nguyentaiphat.mussy.core.ytmusic.FeaturedArtistItem

private enum class HomeFilter(val label: String) {
    ALL("Tất cả"),
    VPOP("V-Pop"),
    GLOBAL("Quốc tế"),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onOpenLogin: () -> Unit,
    onOpenSearch: (String?) -> Unit,
    onOpenArtist: (String) -> Unit = { onOpenSearch(it) },
    onOpenSettings: () -> Unit = {},
    onOpenRecap: () -> Unit = {},
    onOpenTasteOnboarding: () -> Unit = {},
    contentBottomPadding: Dp = 0.dp,
    viewModel: HomeViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val playback by viewModel.playbackState.collectAsStateWithLifecycle()
    val networkStatus by viewModel.networkStatus.collectAsStateWithLifecycle()
    val lanSyncState by viewModel.lanSyncState.collectAsStateWithLifecycle()
    val pairedPeer by viewModel.pairedPeer.collectAsStateWithLifecycle()
    val discoveredPeers by viewModel.discoveredPeers.collectAsStateWithLifecycle()
    val liveFollowEnabled by viewModel.liveFollowEnabled.collectAsStateWithLifecycle()
    val lanBusy by viewModel.lanBusy.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val context = LocalContext.current
    val isEn = strings.langCode == "en"
    var showAccountDialog by remember { mutableStateOf(false) }
    var showConnectSheet by remember { mutableStateOf(false) }
    var activeFilter by remember { mutableStateOf(HomeFilter.ALL) }

    if (showConnectSheet) {
        LanSyncBottomSheet(
            isEn = isEn,
            lanState = lanSyncState,
            pairedPeer = pairedPeer,
            discoveredPeers = discoveredPeers,
            liveFollowEnabled = liveFollowEnabled,
            syncBusy = lanBusy,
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
                copyToClipboard(context, "Mussy Connect", url)
                viewModel.emitToast(if (isEn) "Copied LAN URL" else "Đã sao chép đường dẫn LAN")
            },
            onDismiss = { showConnectSheet = false },
        )
    }

    if (showAccountDialog) {
        AlertDialog(
            onDismissRequest = { showAccountDialog = false },
            containerColor = colors.bgCard,
            titleContentColor = colors.textPrimary,
            textContentColor = colors.textSecondary,
            title = {
                Text(uiState.account.name ?: "Tài khoản YouTube Music")
            },
            text = {
                Text(
                    uiState.account.email
                        ?: uiState.account.channelHandle
                        ?: "Đã kết nối phiên YouTube Music bằng cookie mã hóa.",
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showAccountDialog = false
                        viewModel.logout()
                    },
                ) {
                    Icon(
                        Icons.AutoMirrored.Rounded.Logout,
                        contentDescription = null,
                        tint = colors.statusNegative,
                    )
                    Spacer(Modifier.width(6.dp))
                    Text("Đăng xuất", color = colors.statusNegative)
                }
            },
            dismissButton = {
                TextButton(onClick = { showAccountDialog = false }) {
                    Text("Đóng", color = colors.textSecondary)
                }
            },
        )
    }

    val filteredSections = remember(uiState.sections, activeFilter) {
        when (activeFilter) {
            HomeFilter.ALL -> uiState.sections
            HomeFilter.VPOP -> uiState.sections.filter { s ->
                val t = s.title.lowercase()
                t.contains("v-pop") || t.contains("việt") || t.contains("tuyển tập") || !t.contains("quốc tế")
            }.ifEmpty { listOf(CuratedFallbackCatalog.vietnameseSection) }
            HomeFilter.GLOBAL -> uiState.sections.filter { s ->
                s.title.lowercase().contains("quốc tế") || s.title.lowercase().contains("global")
            }.ifEmpty { listOf(CuratedFallbackCatalog.globalSection) }
        }
    }

    val filteredArtists = remember(activeFilter, uiState.tasteProfile) {
        val base = when (activeFilter) {
            HomeFilter.ALL -> CuratedFallbackCatalog.featuredArtists
            HomeFilter.VPOP -> CuratedFallbackCatalog.featuredArtists.filter { it.isVietnamese }
            HomeFilter.GLOBAL -> CuratedFallbackCatalog.featuredArtists.filter { !it.isVietnamese }
        }
        TasteQuickPicksRanker.rankArtistsForProfile(
            profile = uiState.tasteProfile,
            artists = base,
            getId = { it.browseId },
            getName = { it.name },
        )
    }

    val quickPlayTracks = remember(filteredSections, uiState.quickPicks, activeFilter) {
        if (activeFilter == HomeFilter.ALL && uiState.quickPicks.isNotEmpty()) {
            uiState.quickPicks
        } else {
            val seen = HashSet<String>()
            filteredSections
                .flatMap { it.tracks }
                .filter { seen.add(it.id) }
                .take(6)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas),
    ) {
        // Clean, zero-overflow Top Brand Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                MussyLogo(iconSize = 32.dp)
                val statusColor = if (networkStatus.isOnline) colors.statusPositive else colors.statusNegative
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(statusColor.copy(alpha = 0.14f))
                        .border(1.dp, statusColor.copy(alpha = 0.32f), CircleShape)
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(statusColor),
                    )
                    Text(
                        text = if (networkStatus.isOnline) {
                            "Online"
                        } else {
                            "Offline"
                        },
                        style = MussyBadgeStyle,
                        color = statusColor,
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                // Quick Mussy Connect shortcut (QR scan / 6-digit PIN / Live PC Handoff)
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .clickable { showConnectSheet = true },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Devices,
                        contentDescription = if (isEn) "Mussy Connect" else "Kết nối nhanh PC",
                        tint = if (pairedPeer != null) colors.statusPositive else colors.textPrimary.copy(alpha = 0.86f),
                        modifier = Modifier.size(21.dp),
                    )
                    if (pairedPeer != null) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(top = 8.dp, end = 8.dp)
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(colors.statusPositive),
                        )
                    }
                }

                // Frameless Recap Studio shortcut (Sound DNA & Listening Stats)
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .clickable(onClick = onOpenRecap),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.AutoGraph,
                        contentDescription = "Recap Studio",
                        tint = colors.accent,
                        modifier = Modifier.size(22.dp),
                    )
                }

                // Frameless minimalist Settings icon (stroke outline, zero box/border)
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .clickable(onClick = onOpenSettings),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Settings,
                        contentDescription = "Cài đặt",
                        tint = colors.textPrimary.copy(alpha = 0.86f),
                        modifier = Modifier.size(23.dp),
                    )
                }

                Spacer(Modifier.width(4.dp))

                // Account / YTM Login Pill (strictly 1-line, never wraps)
                if (uiState.account.authenticated) {
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .background(colors.bgRaised)
                            .border(1.dp, colors.accent.copy(alpha = 0.65f), CircleShape)
                            .clickable { showAccountDialog = true },
                        contentAlignment = Alignment.Center,
                    ) {
                        if (!uiState.account.avatarUrl.isNullOrBlank()) {
                            AsyncImage(
                                model = uiState.account.avatarUrl,
                                contentDescription = "Tài khoản",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        } else {
                            Text(
                                text = (uiState.account.name?.firstOrNull() ?: 'M').uppercase(),
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                                color = colors.accent,
                            )
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(colors.bgCard)
                            .border(1.dp, colors.borderHairline, RoundedCornerShape(8.dp))
                            .clickable(onClick = onOpenLogin)
                            .padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.Login,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(15.dp),
                        )
                        Spacer(Modifier.width(5.dp))
                        Text(
                            text = "YTM",
                            style = MussyBadgeStyle,
                            color = colors.textPrimary,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }
        }

        if (uiState.isLoading) {
            HomeSkeletonLoader(modifier = Modifier.fillMaxSize())
        } else {
            val pullRefreshState = rememberPullToRefreshState()
            PullToRefreshBox(
                isRefreshing = uiState.isRefreshing,
                onRefresh = { viewModel.refresh(initial = false) },
                state = pullRefreshState,
                indicator = {
                    PullToRefreshDefaults.Indicator(
                        state = pullRefreshState,
                        isRefreshing = uiState.isRefreshing,
                        containerColor = colors.bgCardSolid,
                        color = colors.accent,
                        modifier = Modifier.align(Alignment.TopCenter),
                    )
                },
                modifier = Modifier.fillMaxSize(),
            ) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(top = 4.dp, bottom = contentBottomPadding + 20.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                // Search Bar + Filter Pills
                item(key = "home_controls") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .clickable { onOpenSearch(null) }
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Search,
                                contentDescription = null,
                                tint = colors.textMuted,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(
                                text = "Tìm bài hát, nghệ sĩ, album...",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.textMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            HomeFilter.entries.forEach { chip ->
                                val selected = activeFilter == chip
                                Box(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(if (selected) colors.ctaPrimaryBg else colors.bgCard)
                                        .border(
                                            width = 1.dp,
                                            color = if (selected) colors.ctaPrimaryBg else colors.borderHairline,
                                            shape = CircleShape,
                                        )
                                        .clickable { activeFilter = chip }
                                        .padding(horizontal = 14.dp, vertical = 7.dp),
                                ) {
                                    Text(
                                        text = chip.label,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (selected) colors.ctaPrimaryInk else colors.textSecondary,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }
                        }
                    }
                }

                // 2-Column Personalized Quick-Play Grid ("Nghe nhanh")
                if (quickPlayTracks.isNotEmpty()) {
                    item(key = "quick_play_grid") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column {
                                    Text(
                                        text = if (isEn) "Quick Picks" else "Nghe nhanh",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = colors.textPrimary,
                                    )
                                    if (uiState.tasteProfile.hasPreferences()) {
                                        Text(
                                            text = if (isEn) "Arranged for your taste" else "Tự sắp xếp theo gu của bạn",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.textMuted,
                                        )
                                    }
                                }
                                Text(
                                    text = if (isEn) "Tune taste" else "Chọn lại gu",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.accent,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable(onClick = onOpenTasteOnboarding)
                                        .padding(horizontal = 6.dp, vertical = 4.dp),
                                )
                            }
                            val rows = quickPlayTracks.chunked(2)
                            rows.forEachIndexed { rowIdx, pair ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    pair.forEachIndexed { colIdx, track ->
                                        val globalIdx = rowIdx * 2 + colIdx
                                        QuickPlayTile(
                                            track = track,
                                            isActive = track.id == playback.currentTrack?.id,
                                            onClick = {
                                                viewModel.playSectionTrack(
                                                    YtmHomeSection("Nghe nhanh", quickPlayTracks),
                                                    globalIdx,
                                                )
                                            },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                    if (pair.size == 1) {
                                        Spacer(Modifier.weight(1f))
                                    }
                                }
                            }
                        }
                    }
                }

                // Horizontal Track Shelves (YouTube Music Live + Curated V-Pop & Global)
                items(
                    count = filteredSections.size,
                    key = { idx -> "${filteredSections[idx].title}_$idx" },
                ) { sectionIdx ->
                    val section = filteredSections[sectionIdx]
                    HomeShelfRow(
                        section = section,
                        activeTrackId = playback.currentTrack?.id,
                        onTrackClick = { idx -> viewModel.playSectionTrack(section, idx) },
                    )
                }

                // Featured Artists Row
                if (filteredArtists.isNotEmpty()) {
                    item(key = "featured_artists") {
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = "Nghệ sĩ nổi bật",
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.textPrimary,
                                modifier = Modifier.padding(horizontal = 16.dp),
                            )
                            Spacer(Modifier.height(10.dp))
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                items(
                                    items = filteredArtists,
                                    key = { it.name },
                                ) { artist ->
                                    FeaturedArtistCard(
                                        artist = artist,
                                        onClick = { onOpenArtist(artist.browseId) },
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
private fun QuickPlayTile(
    track: Track,
    isActive: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    Row(
        modifier = modifier
            .height(54.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(if (isActive) colors.bgRaised else colors.bgCard)
            .border(
                width = 1.dp,
                color = if (isActive) colors.accent.copy(alpha = 0.55f) else colors.borderHairline,
                shape = RoundedCornerShape(10.dp),
            )
            .clickable(onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(54.dp)
                .background(colors.bgRaised),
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
                Icon(Icons.Rounded.MusicNote, contentDescription = null, tint = colors.textMuted)
            }
        }
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 9.dp),
            verticalArrangement = Arrangement.spacedBy(1.dp),
        ) {
            Text(
                text = track.title,
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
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
}

@Composable
private fun FeaturedArtistCard(
    artist: FeaturedArtistItem,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = Modifier
            .width(104.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(colors.bgCard)
            .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .size(72.dp)
                .clip(CircleShape)
                .background(colors.bgRaised)
                .border(1.dp, colors.borderHairline, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            AsyncImage(
                model = artist.avatarUrl,
                contentDescription = artist.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            if (artist.avatarUrl.isBlank()) {
                Icon(Icons.Rounded.Person, contentDescription = null, tint = colors.textMuted)
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = artist.name,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
            color = colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
        )
        Text(
            text = artist.subtitle,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun HomeShelfRow(
    section: YtmHomeSection,
    activeTrackId: String?,
    onTrackClick: (Int) -> Unit,
) {
    val colors = LocalMussyColors.current
    Column(modifier = Modifier.fillMaxWidth()) {
        Text(
            text = section.title,
            style = MaterialTheme.typography.titleMedium,
            color = colors.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 16.dp),
        )
        Spacer(Modifier.height(10.dp))
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            itemsIndexed(
                items = section.tracks,
                key = { idx, t -> "${t.id}_$idx" },
            ) { idx, track ->
                HomeTrackCard(
                    track = track,
                    isActive = track.id == activeTrackId,
                    onClick = { onTrackClick(idx) },
                )
            }
        }
    }
}

@Composable
private fun HomeTrackCard(
    track: Track,
    isActive: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalMussyColors.current
    val borderColor = if (isActive) colors.accent else colors.borderHairline

    Column(
        modifier = Modifier
            .width(148.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(colors.bgCard)
            .border(1.dp, borderColor, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(8.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(8.dp))
                .background(colors.bgRaised),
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
                    modifier = Modifier.size(32.dp),
                )
            }
            if (isActive) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(6.dp)
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(colors.accent),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.GraphicEq,
                        contentDescription = null,
                        tint = colors.accentInk,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = track.title,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            color = if (isActive) colors.accent else colors.textPrimary,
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
