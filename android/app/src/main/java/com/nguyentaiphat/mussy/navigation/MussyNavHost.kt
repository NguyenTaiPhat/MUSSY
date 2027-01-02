package com.nguyentaiphat.mussy.navigation

import android.net.Uri
import android.os.SystemClock
import androidx.activity.compose.PredictiveBackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.designsystem.component.AmbientTrackBackdrop
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.model.TrackHandoffCalculator
import com.nguyentaiphat.mussy.core.sync.MussyApkUpdater
import com.nguyentaiphat.mussy.core.ytmusic.NetworkStatusMonitor
import com.nguyentaiphat.mussy.core.ytmusic.NetworkTransport
import com.nguyentaiphat.mussy.feature.artist.AlbumDetailScreen
import com.nguyentaiphat.mussy.feature.artist.ArtistScreen
import com.nguyentaiphat.mussy.feature.artist.PlaylistDetailScreen
import com.nguyentaiphat.mussy.feature.explore.ExploreScreen
import com.nguyentaiphat.mussy.feature.home.HomeScreen
import com.nguyentaiphat.mussy.feature.home.SettingsScreen
import com.nguyentaiphat.mussy.feature.home.TasteOnboardingScreen
import com.nguyentaiphat.mussy.feature.home.YtmLoginScreen
import com.nguyentaiphat.mussy.feature.library.ImportLinkScreen
import com.nguyentaiphat.mussy.feature.library.LibraryScreen
import com.nguyentaiphat.mussy.feature.player.CarModeScreen
import com.nguyentaiphat.mussy.feature.player.ExpandedPlayerSheet
import com.nguyentaiphat.mussy.feature.player.MiniPlayerDock
import com.nguyentaiphat.mussy.feature.recap.RecapScreen
import com.nguyentaiphat.mussy.feature.search.SearchScreen
import com.nguyentaiphat.mussy.feature.soundstudio.SoundStudioScreen
import com.nguyentaiphat.mussy.feature.soundstudio.SoundStudioTab
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private object MussyRoutes {
    const val HOME = "home"
    const val EXPLORE = "explore"
    const val SEARCH_BASE = "search"
    const val SEARCH = "search?q={q}"
    const val LIBRARY = "library"
    const val SETTINGS = "settings"
    const val SOUND_STUDIO_BASE = "sound_studio"
    const val SOUND_STUDIO = "sound_studio?tab={tab}"
    const val CAR_MODE = "car_mode"
    const val RECAP = "recap"
    const val TASTE_ONBOARDING = "taste_onboarding"
    const val YTM_LOGIN = "ytm_login"
    const val IMPORT_LINK = "import_link"
    const val ARTIST = "artist/{artistId}?name={name}"
    const val ALBUM = "album/{browseId}?title={title}&artist={artist}&cover={cover}"
    const val PLAYLIST = "playlist/{playlistId}?isLocal={isLocal}&title={title}&cover={cover}"

    fun searchWithQuery(query: String?): String =
        if (query.isNullOrBlank()) SEARCH_BASE else "$SEARCH_BASE?q=${Uri.encode(query)}"

    fun artistRoute(idOrName: String, fallbackName: String? = null): String {
        val cleanId = idOrName.trim()
        val cleanName = fallbackName?.trim().orEmpty()
        return if (cleanName.isNotEmpty() && cleanName != cleanId) {
            "artist/${Uri.encode(cleanId)}?name=${Uri.encode(cleanName)}"
        } else {
            "artist/${Uri.encode(cleanId)}"
        }
    }

    fun albumRoute(browseId: String, title: String?, artist: String?, cover: String?): String =
        "album/${Uri.encode(browseId)}?title=${Uri.encode(title.orEmpty())}&artist=${Uri.encode(artist.orEmpty())}&cover=${Uri.encode(cover.orEmpty())}"

    fun playlistRoute(playlistId: String, isLocal: Boolean, title: String?, cover: String?): String =
        "playlist/${Uri.encode(playlistId)}?isLocal=$isLocal&title=${Uri.encode(title.orEmpty())}&cover=${Uri.encode(cover.orEmpty())}"

    fun soundStudioRoute(tab: String = "fx"): String = "$SOUND_STUDIO_BASE?tab=${Uri.encode(tab)}"
}

private data class TopTab(
    val route: String,
    val matchPrefix: String,
    val label: String,
    val icon: ImageVector,
)

private val PageSlideEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
private const val TAB_SLIDE_MS = 230
private const val PUSH_SLIDE_MS = 260

private fun topTabIndexOf(route: String?): Int = when {
    route == null -> -1
    route == MussyRoutes.HOME -> 0
    route == MussyRoutes.EXPLORE -> 1
    route.startsWith(MussyRoutes.SEARCH_BASE) -> 2
    route == MussyRoutes.LIBRARY -> 3
    else -> -1
}

private val M2Tabs = listOf(
    TopTab(MussyRoutes.HOME, MussyRoutes.HOME, "Trang chủ", Icons.Rounded.Home),
    TopTab(MussyRoutes.EXPLORE, MussyRoutes.EXPLORE, "Khám phá", Icons.Rounded.Explore),
    TopTab(MussyRoutes.SEARCH_BASE, MussyRoutes.SEARCH_BASE, "Tìm kiếm", Icons.Rounded.Search),
    TopTab(MussyRoutes.LIBRARY, MussyRoutes.LIBRARY, "Thư viện", Icons.Rounded.LibraryMusic),
)

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun MussyRootShell(
    playbackController: PlaybackController,
    userPreferencesStore: UserPreferencesStore,
    apkUpdater: MussyApkUpdater,
    networkStatusMonitor: NetworkStatusMonitor,
    openUpdateSignal: Int = 0,
) {
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: MussyRoutes.HOME
    val playbackState by playbackController.state.collectAsStateWithLifecycle()
    val statusToast by playbackController.statusToast.collectAsStateWithLifecycle()
    val networkStatus by networkStatusMonitor.status.collectAsStateWithLifecycle()
    val tasteProfile by userPreferencesStore.tasteProfile.collectAsStateWithLifecycle(initialValue = null)
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"

    // Wait cleanly (~10ms) for persisted onboarding state so fresh-install vs returning user never flashes
    if (tasteProfile == null) {
        Box(modifier = Modifier.fillMaxSize().background(colors.bgCanvasSolid))
        return
    }

    // First-run fresh install taste picker: Trending Artists -> Genres -> 3-5 Favorite Songs -> Auto-arrange Quick Picks
    if (!tasteProfile!!.completed) {
        TasteOnboardingScreen(
            isEditMode = false,
            onFinished = {},
        )
        return
    }

    var playerExpanded by rememberSaveable { mutableStateOf(false) }
    var predictiveBackProgress by remember { mutableFloatStateOf(0f) }
    var wasOffline by remember { mutableStateOf(!networkStatus.isOnline) }
    var showBackOnlineBanner by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val autoPromptRelease by apkUpdater.autoPromptRelease.collectAsStateWithLifecycle()
    val apkUpdateState by apkUpdater.state.collectAsStateWithLifecycle()

    LaunchedEffect(networkStatus.isOnline) {
        if (!networkStatus.isOnline) {
            wasOffline = true
            showBackOnlineBanner = false
        } else if (wasOffline) {
            wasOffline = false
            showBackOnlineBanner = true
            delay(2_800L)
            showBackOnlineBanner = false
        }
    }

    LaunchedEffect(Unit) {
        delay(2_200L)
        apkUpdater.checkForUpdatesOnLaunch(force = false)
    }

    LaunchedEffect(openUpdateSignal) {
        if (openUpdateSignal > 0) {
            apkUpdater.checkForUpdatesOnLaunch(force = true)
        }
    }

    // Prefetch BOTH upcoming (next) and previous track artwork into Coil3 RAM/disk cache
    // so swiping left or right reveals live peek artwork with 0ms placeholder flash.
    val adjacentCoverUrls = remember(
        playbackState.currentTrack?.id,
        playbackState.nextIndex,
        playbackState.currentIndex,
        playbackState.queue,
        playbackState.shuffleEnabled,
        playbackState.repeatMode,
    ) {
        val nextUrl = TrackHandoffCalculator.resolveUpcomingTrack(playbackState)?.coverUrl
            ?.takeIf { it.isNotBlank() }
        val prevUrl = TrackHandoffCalculator.resolvePreviousTrack(playbackState)?.coverUrl
            ?.takeIf { it.isNotBlank() }
        nextUrl to prevUrl
    }
    LaunchedEffect(adjacentCoverUrls) {
        val loader = SingletonImageLoader.get(context)
        adjacentCoverUrls.first?.let { url ->
            loader.enqueue(ImageRequest.Builder(context).data(url).build())
        }
        adjacentCoverUrls.second?.let { url ->
            if (url != adjacentCoverUrls.first) {
                loader.enqueue(ImageRequest.Builder(context).data(url).build())
            }
        }
    }

    LaunchedEffect(statusToast) {
        if (statusToast != null) {
            delay(2_400L)
            playbackController.consumeStatusToast()
        }
    }

    PredictiveBackHandler(enabled = playerExpanded) { backEvents ->
        try {
            backEvents.collect { event ->
                predictiveBackProgress = event.progress.coerceIn(0f, 1f)
            }
            predictiveBackProgress = 0f
            playerExpanded = false
        } catch (ce: CancellationException) {
            predictiveBackProgress = 0f
            throw ce
        }
    }

    val isChromeHidden = currentRoute == MussyRoutes.YTM_LOGIN ||
        currentRoute == MussyRoutes.CAR_MODE ||
        currentRoute == MussyRoutes.TASTE_ONBOARDING
    val hasActiveTrack = playbackState.currentTrack != null

    // Guard against rapid double-taps stacking duplicate routes or popping multiple backstack entries
    var lastNavTarget by remember { mutableStateOf("") }
    var lastNavElapsedMs by remember { mutableLongStateOf(0L) }

    val safeNavigate: (String) -> Unit = { targetRoute ->
        val now = SystemClock.elapsedRealtime()
        val isRapidDup = targetRoute == lastNavTarget && (now - lastNavElapsedMs) < 280L
        if (!isRapidDup) {
            lastNavTarget = targetRoute
            lastNavElapsedMs = now
            navController.navigate(targetRoute) {
                launchSingleTop = true
            }
        }
    }

    // Parameterized detail routes (Artist -> Similar Artist, Album, Playlist) MUST push a new
    // backstack entry instead of launchSingleTop = true (which reuses the same ViewModel & swallows
    // Artist A -> Artist B navigation!). Only suppress rapid double-taps.
    val pushDetailRoute: (String) -> Unit = { targetRoute ->
        val now = SystemClock.elapsedRealtime()
        val isRapidDup = targetRoute == lastNavTarget && (now - lastNavElapsedMs) < 280L
        if (!isRapidDup) {
            lastNavTarget = targetRoute
            lastNavElapsedMs = now
            navController.navigate(targetRoute)
        }
    }

    val safePopBack: () -> Unit = {
        val entry = navController.currentBackStackEntry
        val resumed = entry?.lifecycle?.currentState == Lifecycle.State.RESUMED
        if (resumed && navController.previousBackStackEntry != null) {
            lastNavTarget = ""
            navController.popBackStack()
        }
    }

    val selectTopTab: (TopTab) -> Unit = { tab ->
        if (!currentRoute.startsWith(tab.matchPrefix)) {
            val target = if (tab.route == MussyRoutes.SEARCH_BASE) {
                MussyRoutes.searchWithQuery(null)
            } else {
                tab.route
            }
            val now = SystemClock.elapsedRealtime()
            if (!(target == lastNavTarget && (now - lastNavElapsedMs) < 160L)) {
                lastNavTarget = target
                lastNavElapsedMs = now
                val startId = navController.graph.findStartDestination().id
                val onDetailScreen = topTabIndexOf(currentRoute) < 0
                when {
                    // Tapping Home from Settings / SoundStudio / Artist / Album / Playlist / Recap:
                    // Pop directly back to Home instead of popUpTo(HOME, saveState=true) + restoreState=true
                    // which immediately saved & restored Settings right back on top of Home!
                    onDetailScreen && tab.route == MussyRoutes.HOME -> {
                        val popped = navController.popBackStack(MussyRoutes.HOME, inclusive = false)
                        if (!popped) {
                            navController.navigate(MussyRoutes.HOME) {
                                popUpTo(startId) { inclusive = true }
                                launchSingleTop = true
                            }
                        }
                    }
                    // Tapping Explore / Search / Library from a detail screen:
                    // Pop directly if that tab is already under the detail screen, otherwise switch without
                    // saving the transient detail route onto Home's saved backstack.
                    onDetailScreen -> {
                        val popRoute = if (tab.route == MussyRoutes.SEARCH_BASE) MussyRoutes.SEARCH else tab.route
                        val poppedToTab = navController.popBackStack(popRoute, inclusive = false)
                        if (!poppedToTab) {
                            navController.navigate(target) {
                                popUpTo(startId) { saveState = false }
                                launchSingleTop = true
                                restoreState = true
                            }
                        }
                    }
                    // Switching from another top-level tab (Explore / Search / Library) back to Home:
                    // Save the outgoing tab's state, but never restore stale detail routes over Home.
                    tab.route == MussyRoutes.HOME -> {
                        navController.navigate(MussyRoutes.HOME) {
                            popUpTo(startId) { saveState = true }
                            launchSingleTop = true
                            restoreState = false
                        }
                    }
                    else -> {
                        navController.navigate(target) {
                            popUpTo(startId) { saveState = true }
                            launchSingleTop = true
                            restoreState = true
                        }
                    }
                }
            }
        }
    }

    val openArtistWithName: (String?, String) -> Unit = { browseId, name ->
        val targetId = browseId?.trim()?.takeIf { it.isNotEmpty() } ?: name.trim()
        if (targetId.isNotEmpty()) {
            val currentArtistArg = if (currentRoute == MussyRoutes.ARTIST) {
                backStackEntry?.arguments?.getString("artistId")?.trim()
            } else {
                null
            }
            if (currentArtistArg == null || !currentArtistArg.equals(targetId, ignoreCase = true)) {
                pushDetailRoute(MussyRoutes.artistRoute(targetId, fallbackName = name))
            }
        }
    }
    val openArtist: (String) -> Unit = { idOrName ->
        if (idOrName.isNotBlank()) {
            openArtistWithName(idOrName, idOrName)
        }
    }
    val openAlbum: (String, String?, String?, String?) -> Unit = { bid, title, artist, cover ->
        if (bid.isNotBlank()) {
            pushDetailRoute(MussyRoutes.albumRoute(bid, title, artist, cover))
        }
    }
    val openPlaylist: (String, Boolean, String?, String?) -> Unit = { pid, isLocal, title, cover ->
        if (pid.isNotBlank()) {
            pushDetailRoute(MussyRoutes.playlistRoute(pid, isLocal, title, cover))
        }
    }
    val openSearch: (String?) -> Unit = { q ->
        val target = MussyRoutes.searchWithQuery(q)
        val now = SystemClock.elapsedRealtime()
        if (!(target == lastNavTarget && (now - lastNavElapsedMs) < 220L)) {
            lastNavTarget = target
            lastNavElapsedMs = now
            val onDetailScreen = topTabIndexOf(currentRoute) < 0
            navController.navigate(target) {
                popUpTo(navController.graph.findStartDestination().id) {
                    saveState = !onDetailScreen
                }
                launchSingleTop = true
                restoreState = q.isNullOrBlank()
            }
        }
    }
    val openSoundStudio: (String) -> Unit = { tab ->
        playerExpanded = false
        safeNavigate(MussyRoutes.soundStudioRoute(tab))
    }
    val openCarMode: () -> Unit = {
        playerExpanded = false
        safeNavigate(MussyRoutes.CAR_MODE)
    }
    val openRecap: () -> Unit = {
        playerExpanded = false
        safeNavigate(MussyRoutes.RECAP)
    }

    SharedTransitionLayout(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvasSolid),
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            // Full-app Ambient Track Backdrop behind translucent surfaces (Dark & Light, configurable in Settings)
            AmbientTrackBackdrop(
                coverUrl = playbackState.currentTrack?.coverUrl,
                isPlaying = playbackState.isPlaying,
                modifier = Modifier.fillMaxSize(),
            )

            Scaffold(
                containerColor = colors.bgCanvas,
                topBar = {
                    if (!isChromeHidden) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .statusBarsPadding(),
                        ) {
                            AnimatedVisibility(
                                visible = !networkStatus.isOnline || showBackOnlineBanner,
                                enter = expandVertically(tween(200)) + fadeIn(tween(180)),
                                exit = shrinkVertically(tween(200)) + fadeOut(tween(160)),
                            ) {
                                val online = networkStatus.isOnline
                                val tint = if (online) colors.statusPositive else colors.statusNegative
                                val transportLabel = when (networkStatus.transport) {
                                    NetworkTransport.WIFI -> "Wi-Fi"
                                    NetworkTransport.CELLULAR -> if (isEn) "Mobile data" else "Di động"
                                    NetworkTransport.ETHERNET -> "Ethernet"
                                    else -> ""
                                }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(tint.copy(alpha = if (online) 0.16f else 0.18f))
                                        .padding(horizontal = 14.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Row(
                                        modifier = Modifier.weight(1f),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Icon(
                                            imageVector = if (online) Icons.Rounded.Wifi else Icons.Rounded.CloudOff,
                                            contentDescription = null,
                                            tint = tint,
                                            modifier = Modifier.size(16.dp),
                                        )
                                        Text(
                                            text = if (online) {
                                                val suffix = if (transportLabel.isNotEmpty()) " · $transportLabel" else ""
                                                if (isEn) "Back online$suffix" else "Đã trực tuyến trở lại$suffix"
                                            } else {
                                                if (isEn) {
                                                    "Offline · Downloaded & local tracks ready"
                                                } else {
                                                    "Đang ngoại tuyến · Chỉ phát nhạc đã tải & trên máy"
                                                }
                                            },
                                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                            color = colors.textPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }

                                    if (!online && currentRoute != MussyRoutes.LIBRARY) {
                                        Text(
                                            text = if (isEn) "Library" else "Thư viện",
                                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                            color = tint,
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(tint.copy(alpha = 0.16f))
                                                .clickable { selectTopTab(M2Tabs[3]) }
                                                .padding(horizontal = 10.dp, vertical = 4.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                },
                bottomBar = {
                    if (!isChromeHidden) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .navigationBarsPadding(),
                        ) {
                            if (hasActiveTrack) {
                                // Reserve dock height during player morph so background Scaffold never jumps
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .defaultMinSize(minHeight = 74.dp),
                                ) {
                                    androidx.compose.animation.AnimatedVisibility(
                                        visible = !playerExpanded,
                                        enter = fadeIn(tween(200)),
                                        exit = fadeOut(tween(140)),
                                    ) {
                                        MiniPlayerDock(
                                            onExpand = { playerExpanded = true },
                                            sharedTransitionScope = this@SharedTransitionLayout,
                                            animatedVisibilityScope = this@AnimatedVisibility,
                                        )
                                    }
                                }
                            }
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(colors.bgRail),
                        ) {
                            HorizontalDivider(thickness = 1.dp, color = colors.borderHairline)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(58.dp)
                                    .padding(horizontal = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceEvenly,
                            ) {
                                M2Tabs.forEach { tab ->
                                    val selected = currentRoute.startsWith(tab.matchPrefix)
                                    val tabLabel = when (tab.route) {
                                        MussyRoutes.HOME -> strings.navHome
                                        MussyRoutes.EXPLORE -> strings.navExplore
                                        MussyRoutes.SEARCH_BASE -> strings.navSearch
                                        else -> strings.navLibrary
                                    }
                                    Column(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable(
                                                interactionSource = remember { MutableInteractionSource() },
                                                indication = null,
                                            ) {
                                                selectTopTab(tab)
                                            }
                                            .padding(vertical = 6.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(3.dp),
                                    ) {
                                        Icon(
                                            imageVector = tab.icon,
                                            contentDescription = tabLabel,
                                            tint = if (selected) colors.accent else colors.textMuted,
                                            modifier = Modifier.size(21.dp),
                                        )
                                        Text(
                                            text = tabLabel,
                                            style = MaterialTheme.typography.labelSmall.copy(
                                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                            ),
                                            color = if (selected) colors.textPrimary else colors.textMuted,
                                            maxLines = 1,
                                            softWrap = false,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
        ) { innerPadding ->
            // Full-width edge-to-edge horizontal glide: incoming & outgoing surfaces remain spatially
            // disjoint on every frame (0px overlap over transparent AmbientTrackBackdrop) while gliding smoothly.
            NavHost(
                navController = navController,
                startDestination = MussyRoutes.HOME,
                enterTransition = {
                    val fromTab = topTabIndexOf(initialState.destination.route)
                    val toTab = topTabIndexOf(targetState.destination.route)
                    when {
                        fromTab >= 0 && fromTab == toTab -> EnterTransition.None
                        fromTab >= 0 && toTab >= 0 -> {
                            val forward = toTab > fromTab
                            slideInHorizontally(
                                animationSpec = tween(durationMillis = TAB_SLIDE_MS, easing = PageSlideEasing),
                            ) { fullWidth -> if (forward) fullWidth else -fullWidth }
                        }
                        else -> slideInHorizontally(
                            animationSpec = tween(durationMillis = PUSH_SLIDE_MS, easing = PageSlideEasing),
                        ) { fullWidth -> fullWidth }
                    }
                },
                exitTransition = {
                    val fromTab = topTabIndexOf(initialState.destination.route)
                    val toTab = topTabIndexOf(targetState.destination.route)
                    when {
                        fromTab >= 0 && fromTab == toTab -> ExitTransition.None
                        fromTab >= 0 && toTab >= 0 -> {
                            val forward = toTab > fromTab
                            slideOutHorizontally(
                                animationSpec = tween(durationMillis = TAB_SLIDE_MS, easing = PageSlideEasing),
                            ) { fullWidth -> if (forward) -fullWidth else fullWidth }
                        }
                        else -> slideOutHorizontally(
                            animationSpec = tween(durationMillis = PUSH_SLIDE_MS, easing = PageSlideEasing),
                        ) { fullWidth -> -fullWidth }
                    }
                },
                popEnterTransition = {
                    val fromTab = topTabIndexOf(initialState.destination.route)
                    val toTab = topTabIndexOf(targetState.destination.route)
                    when {
                        fromTab >= 0 && fromTab == toTab -> EnterTransition.None
                        fromTab >= 0 && toTab >= 0 -> {
                            val forward = toTab > fromTab
                            slideInHorizontally(
                                animationSpec = tween(durationMillis = TAB_SLIDE_MS, easing = PageSlideEasing),
                            ) { fullWidth -> if (forward) fullWidth else -fullWidth }
                        }
                        else -> slideInHorizontally(
                            animationSpec = tween(durationMillis = PUSH_SLIDE_MS, easing = PageSlideEasing),
                        ) { fullWidth -> -fullWidth }
                    }
                },
                popExitTransition = {
                    val fromTab = topTabIndexOf(initialState.destination.route)
                    val toTab = topTabIndexOf(targetState.destination.route)
                    when {
                        fromTab >= 0 && fromTab == toTab -> ExitTransition.None
                        fromTab >= 0 && toTab >= 0 -> {
                            val forward = toTab > fromTab
                            slideOutHorizontally(
                                animationSpec = tween(durationMillis = TAB_SLIDE_MS, easing = PageSlideEasing),
                            ) { fullWidth -> if (forward) -fullWidth else fullWidth }
                        }
                        else -> slideOutHorizontally(
                            animationSpec = tween(durationMillis = PUSH_SLIDE_MS, easing = PageSlideEasing),
                        ) { fullWidth -> fullWidth }
                    }
                },
                modifier = Modifier
                    .fillMaxSize()
                    .then(
                        if (isChromeHidden) {
                            Modifier.statusBarsPadding()
                        } else {
                            Modifier.padding(top = innerPadding.calculateTopPadding())
                        },
                    )
                    .padding(bottom = innerPadding.calculateBottomPadding())
                    .clipToBounds(),
            ) {
                composable(MussyRoutes.HOME) {
                    HomeScreen(
                        onOpenLogin = { safeNavigate(MussyRoutes.YTM_LOGIN) },
                        onOpenSearch = openSearch,
                        onOpenArtist = openArtist,
                        onOpenSettings = { safeNavigate(MussyRoutes.SETTINGS) },
                        onOpenRecap = openRecap,
                        onOpenTasteOnboarding = { safeNavigate(MussyRoutes.TASTE_ONBOARDING) },
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.TASTE_ONBOARDING) {
                    TasteOnboardingScreen(
                        isEditMode = true,
                        onFinished = safePopBack,
                        onCancelEdit = safePopBack,
                    )
                }
                composable(MussyRoutes.SETTINGS) {
                    SettingsScreen(
                        onBack = safePopBack,
                        onOpenLogin = { safeNavigate(MussyRoutes.YTM_LOGIN) },
                        onOpenSoundStudio = { openSoundStudio("fx") },
                        onOpenCarMode = openCarMode,
                        onOpenRecap = openRecap,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.RECAP) {
                    RecapScreen(
                        onBack = safePopBack,
                        onOpenArtist = openArtist,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.CAR_MODE) {
                    CarModeScreen(onExit = safePopBack)
                }
                composable(
                    route = MussyRoutes.SOUND_STUDIO,
                    arguments = listOf(
                        navArgument("tab") {
                            type = NavType.StringType
                            defaultValue = "fx"
                        },
                    ),
                ) { entry ->
                    val initialTab = when (entry.arguments?.getString("tab")?.lowercase()) {
                        "eq" -> SoundStudioTab.EQ
                        "smart" -> SoundStudioTab.SMART
                        else -> SoundStudioTab.FX
                    }
                    SoundStudioScreen(
                        onBack = safePopBack,
                        initialTab = initialTab,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.EXPLORE) {
                    ExploreScreen(
                        onOpenGenreSearch = { q -> openSearch(q) },
                        onOpenArtist = openArtist,
                        onOpenAlbum = openAlbum,
                        onOpenImportLink = { safeNavigate(MussyRoutes.IMPORT_LINK) },
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(
                    route = MussyRoutes.SEARCH,
                    arguments = listOf(
                        navArgument("q") {
                            type = NavType.StringType
                            nullable = true
                            defaultValue = null
                        },
                    ),
                ) { entry ->
                    val initialQuery = entry.arguments?.getString("q")
                    SearchScreen(
                        initialQuery = initialQuery,
                        onOpenArtist = openArtist,
                        onOpenAlbum = openAlbum,
                        onOpenTasteOnboarding = { safeNavigate(MussyRoutes.TASTE_ONBOARDING) },
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.LIBRARY) {
                    LibraryScreen(
                        onOpenArtist = openArtist,
                        onOpenAlbum = openAlbum,
                        onOpenPlaylist = openPlaylist,
                        onOpenImportLink = { safeNavigate(MussyRoutes.IMPORT_LINK) },
                        onOpenLogin = { safeNavigate(MussyRoutes.YTM_LOGIN) },
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(
                    route = MussyRoutes.ARTIST,
                    arguments = listOf(
                        navArgument("artistId") { type = NavType.StringType },
                        navArgument("name") {
                            type = NavType.StringType
                            defaultValue = ""
                        },
                    ),
                ) {
                    ArtistScreen(
                        onBack = safePopBack,
                        onOpenAlbum = openAlbum,
                        onOpenArtist = openArtist,
                        onOpenArtistWithName = openArtistWithName,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(
                    route = MussyRoutes.ALBUM,
                    arguments = listOf(
                        navArgument("browseId") { type = NavType.StringType },
                        navArgument("title") { type = NavType.StringType; defaultValue = "" },
                        navArgument("artist") { type = NavType.StringType; defaultValue = "" },
                        navArgument("cover") { type = NavType.StringType; defaultValue = "" },
                    ),
                ) {
                    AlbumDetailScreen(
                        onBack = safePopBack,
                        onOpenArtist = openArtist,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(
                    route = MussyRoutes.PLAYLIST,
                    arguments = listOf(
                        navArgument("playlistId") { type = NavType.StringType },
                        navArgument("isLocal") { type = NavType.BoolType; defaultValue = false },
                        navArgument("title") { type = NavType.StringType; defaultValue = "" },
                        navArgument("cover") { type = NavType.StringType; defaultValue = "" },
                    ),
                ) {
                    PlaylistDetailScreen(
                        onBack = safePopBack,
                        onOpenArtist = openArtist,
                        onOpenAlbum = openAlbum,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.IMPORT_LINK) {
                    ImportLinkScreen(
                        onBack = safePopBack,
                        contentBottomPadding = 8.dp,
                    )
                }
                composable(MussyRoutes.YTM_LOGIN) {
                    YtmLoginScreen(
                        onLoginSuccess = safePopBack,
                        onBack = safePopBack,
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = playerExpanded && hasActiveTrack,
            enter = fadeIn(tween(220)),
            exit = fadeOut(tween(180)),
        ) {
            ExpandedPlayerSheet(
                onDismiss = {
                    predictiveBackProgress = 0f
                    playerExpanded = false
                },
                onOpenArtist = openArtist,
                onOpenAlbum = openAlbum,
                onOpenSoundStudio = openSoundStudio,
                onOpenCarMode = openCarMode,
                sharedTransitionScope = this@SharedTransitionLayout,
                animatedVisibilityScope = this@AnimatedVisibility,
                predictiveBackProgress = predictiveBackProgress,
            )
        }

        // Subtle floating status pill toast: below top header when player expanded, above bottom controls when browsing
        AnimatedVisibility(
            visible = statusToast != null,
            enter = fadeIn() + slideInVertically { if (playerExpanded) -it / 2 else it / 2 },
            exit = fadeOut() + slideOutVertically { if (playerExpanded) -it / 2 else it / 2 },
            modifier = if (playerExpanded) {
                Modifier
                    .align(Alignment.TopCenter)
                    .statusBarsPadding()
                    .padding(top = 74.dp, start = 20.dp, end = 20.dp)
            } else {
                Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(
                        bottom = if (hasActiveTrack) 136.dp else 72.dp,
                        start = 20.dp,
                        end = 20.dp,
                    )
            },
        ) {
            statusToast?.let { msg ->
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.bgRail.copy(alpha = 0.96f))
                        .border(1.dp, colors.accent.copy(alpha = 0.55f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 14.dp, vertical = 9.dp),
                ) {
                    Text(
                        text = msg,
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
                        color = colors.textPrimary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }

        autoPromptRelease?.let { release ->
            MussyUpdatePromptSheet(
                release = release,
                updateState = apkUpdateState,
                isEn = strings.langCode == "en",
                onDownloadAndInstall = { rel ->
                    coroutineScope.launch {
                        apkUpdater.downloadApk(rel, autoLaunchInstaller = true)
                    }
                },
                onInstallReadyApk = { file ->
                    apkUpdater.launchApkInstaller(file).onFailure { err ->
                        playbackController.emitStatusToast(
                            err.localizedMessage ?: "Không mở được trình cài đặt APK",
                        )
                    }
                },
                onDismissForLater = { rel ->
                    coroutineScope.launch {
                        apkUpdater.dismissUpdateTag(rel.tagName)
                    }
                },
                onDismissOnce = { apkUpdater.clearAutoPromptOnly() },
            )
        }
        }
    }
}
