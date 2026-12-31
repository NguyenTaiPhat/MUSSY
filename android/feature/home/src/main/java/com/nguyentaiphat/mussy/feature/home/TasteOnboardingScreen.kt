package com.nguyentaiphat.mussy.feature.home

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.MussyFloatingGenreCard
import com.nguyentaiphat.mussy.core.designsystem.component.MussyLogo
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.TrackListSkeleton
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.component.rememberGenreFloatPhase
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.TasteQuickPicksRanker
import com.nguyentaiphat.mussy.core.model.Track

private val StepEase = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

@Composable
fun TasteOnboardingScreen(
    isEditMode: Boolean = false,
    onFinished: () -> Unit,
    onCancelEdit: (() -> Unit)? = null,
    viewModel: TasteOnboardingViewModel = hiltViewModel(),
) {
    val ui by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"

    BackHandler(enabled = ui.step != OnboardingStep.ARTISTS || isEditMode) {
        if (!viewModel.prevStep() && isEditMode) {
            onCancelEdit?.invoke()
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvasSolid),
    ) {
        // Subtle editorial top coral studio wash
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(260.dp)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            colors.accent.copy(alpha = if (colors.isDark) 0.14f else 0.08f),
                            Color.Transparent,
                        ),
                    ),
                ),
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding(),
        ) {
            // Top bar: Back / Logo + 3-segment step indicator + borderless Skip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                if (ui.step != OnboardingStep.ARTISTS || isEditMode) {
                    IconButton(
                        onClick = {
                            if (!viewModel.prevStep() && isEditMode) {
                                onCancelEdit?.invoke()
                            }
                        },
                        modifier = Modifier.size(38.dp),
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = strings.back,
                            tint = colors.textPrimary,
                        )
                    }
                } else {
                    MussyLogo(iconSize = 28.dp)
                }

                // 3-step coral progress hairline
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OnboardingStep.entries.forEach { step ->
                        val active = step.index <= ui.step.index
                        Box(
                            modifier = Modifier
                                .width(if (step == ui.step) 26.dp else 14.dp)
                                .height(4.dp)
                                .clip(CircleShape)
                                .background(
                                    if (active) colors.accent else colors.textMuted.copy(alpha = 0.25f),
                                ),
                        )
                    }
                }

                Text(
                    text = if (isEditMode) {
                        if (isEn) "Close" else "Đóng"
                    } else {
                        if (isEn) "Skip" else "Bỏ qua"
                    },
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Medium),
                    color = colors.textSecondary,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable {
                            if (isEditMode) {
                                onCancelEdit?.invoke()
                            } else {
                                viewModel.skipOnboarding(onFinished)
                            }
                        }
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                )
            }

            // Full-width edge-to-edge horizontal glide between onboarding steps (0px overlap)
            AnimatedContent(
                targetState = ui.step,
                transitionSpec = {
                    val forward = targetState.index >= initialState.index
                    slideInHorizontally(tween(240, easing = StepEase)) { w -> if (forward) w else -w }
                        .togetherWith(
                            slideOutHorizontally(tween(240, easing = StepEase)) { w -> if (forward) -w else w },
                        )
                },
                label = "onboardingStep",
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clipToBounds(),
            ) { step ->
                when (step) {
                    OnboardingStep.ARTISTS -> ArtistsStepContent(
                        ui = ui,
                        isEn = isEn,
                        onQueryChange = viewModel::onArtistQueryChange,
                        onToggleArtist = viewModel::toggleArtist,
                    )
                    OnboardingStep.GENRES -> GenresStepContent(
                        ui = ui,
                        isEn = isEn,
                        onToggleGenre = viewModel::toggleGenre,
                    )
                    OnboardingStep.SONGS -> SongsStepContent(
                        ui = ui,
                        isEn = isEn,
                        onQueryChange = viewModel::onSongQueryChange,
                        onToggleTrack = viewModel::toggleTrack,
                    )
                }
            }

            // Bottom Sticky Action Bar
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(colors.bgCanvasSolid),
            ) {
                HorizontalDivider(thickness = 1.dp, color = colors.borderHairline)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    val statusHint = when (ui.step) {
                        OnboardingStep.ARTISTS -> if (ui.selectedArtists.isEmpty()) {
                            if (isEn) "Pick trending artists" else "Chọn nghệ sĩ yêu thích"
                        } else {
                            if (isEn) "${ui.selectedArtists.size} artists selected" else "Đã chọn ${ui.selectedArtists.size} nghệ sĩ"
                        }
                        OnboardingStep.GENRES -> if (ui.selectedGenreSlugs.isEmpty()) {
                            if (isEn) "Pick favorite genres" else "Chọn thể loại bạn thích"
                        } else {
                            if (isEn) "${ui.selectedGenreSlugs.size} genres selected" else "Đã chọn ${ui.selectedGenreSlugs.size} thể loại"
                        }
                        OnboardingStep.SONGS -> {
                            val n = ui.selectedTracks.size
                            if (n < TasteQuickPicksRanker.MIN_FAVORITE_TRACKS) {
                                if (isEn) "Pick ${TasteQuickPicksRanker.MIN_FAVORITE_TRACKS}–${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS} songs ($n/${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS})"
                                else "Chọn ${TasteQuickPicksRanker.MIN_FAVORITE_TRACKS}–${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS} bài ($n/${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS})"
                            } else {
                                if (isEn) "Ready · $n/${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS} songs"
                                else "Sẵn sàng · $n/${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS} bài"
                            }
                        }
                    }

                    Text(
                        text = statusHint,
                        style = MaterialTheme.typography.bodySmall.copy(
                            fontWeight = if (ui.step == OnboardingStep.SONGS && ui.selectedTracks.size >= TasteQuickPicksRanker.MIN_FAVORITE_TRACKS) {
                                FontWeight.SemiBold
                            } else {
                                FontWeight.Normal
                            },
                        ),
                        color = if (ui.step == OnboardingStep.SONGS && ui.selectedTracks.size >= TasteQuickPicksRanker.MIN_FAVORITE_TRACKS) {
                            colors.accent
                        } else {
                            colors.textSecondary
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f).padding(end = 12.dp),
                    )

                    val canContinue = when (ui.step) {
                        OnboardingStep.ARTISTS -> true
                        OnboardingStep.GENRES -> true
                        OnboardingStep.SONGS -> ui.selectedTracks.size in
                            TasteQuickPicksRanker.MIN_FAVORITE_TRACKS..TasteQuickPicksRanker.MAX_FAVORITE_TRACKS
                    }

                    val ctaLabel = when (ui.step) {
                        OnboardingStep.ARTISTS -> if (ui.selectedArtists.isEmpty()) {
                            if (isEn) "Next" else "Tiếp theo"
                        } else {
                            if (isEn) "Continue" else "Tiếp tục"
                        }
                        OnboardingStep.GENRES -> if (isEn) "Choose songs" else "Chọn bài hát"
                        OnboardingStep.SONGS -> if (isEn) "Arrange Quick Picks" else "Sắp xếp Nghe nhanh"
                    }

                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .background(
                                if (canContinue) colors.accent else colors.bgRaised,
                            )
                            .clickable(enabled = canContinue && !ui.isFinalizing) {
                                if (ui.step == OnboardingStep.SONGS) {
                                    viewModel.completeOnboarding(onFinished)
                                } else {
                                    viewModel.nextStep()
                                }
                            }
                            .padding(horizontal = 20.dp, vertical = 12.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = ctaLabel,
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                            color = if (canContinue) colors.accentInk else colors.textMuted,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }
        }

        // Arranging Overlay (MussyPulseLoader — zero circular spinner!)
        AnimatedVisibility(
            visible = ui.isFinalizing,
            enter = fadeIn(tween(220)),
            exit = fadeOut(tween(180)),
            modifier = Modifier.fillMaxSize(),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(colors.bgCanvasSolid.copy(alpha = 0.96f)),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    modifier = Modifier.padding(horizontal = 32.dp),
                ) {
                    MussyPulseLoader(color = colors.accent, barWidth = 4.5.dp, maxHeight = 28.dp)
                    Text(
                        text = if (isEn) "Arranging your Quick Picks..." else "Đang sắp xếp Nghe nhanh cho bạn...",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.textPrimary,
                        textAlign = TextAlign.Center,
                    )
                    Text(
                        text = if (isEn) {
                            "Blending your favorite artists, genres & ${ui.selectedTracks.size} top songs"
                        } else {
                            "Tự động sắp xếp theo nghệ sĩ, thể loại và ${ui.selectedTracks.size} bài hát bạn chọn"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}

@Composable
private fun ArtistsStepContent(
    ui: TasteOnboardingUiState,
    isEn: Boolean,
    onQueryChange: (String) -> Unit,
    onToggleArtist: (OnboardingArtistOption) -> Unit,
) {
    val colors = LocalMussyColors.current
    val selectedIds = ui.selectedArtists.mapTo(HashSet()) { it.id }
    val visibleArtists = if (ui.artistQuery.isNotBlank()) ui.searchedArtists else ui.trendingArtists

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 18.dp),
    ) {
        Text(
            text = if (isEn) "Who are your favorite trending artists?" else "Nghệ sĩ thịnh hành bạn thích nhất?",
            style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = if (isEn) {
                "Pick your favorites so Mussy tunes Quick Picks to your taste."
            } else {
                "Chọn các nghệ sĩ bạn hay nghe để Mussy cá nhân hóa Nghe nhanh ngay từ đầu."
            },
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )

        Spacer(Modifier.height(14.dp))

        OnboardingSearchField(
            value = ui.artistQuery,
            onValueChange = onQueryChange,
            placeholder = if (isEn) "Search more artists..." else "Tìm thêm nghệ sĩ...",
        )

        if (ui.selectedArtists.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.selectedArtists, key = { "sel_a_${it.id}" }) { artist ->
                    Row(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(colors.accent.copy(alpha = 0.14f))
                            .border(1.dp, colors.accent.copy(alpha = 0.45f), CircleShape)
                            .clickable { onToggleArtist(artist) }
                            .padding(start = 10.dp, end = 8.dp, top = 5.dp, bottom = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Text(
                            text = artist.name,
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.accent,
                            maxLines = 1,
                        )
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(14.dp),
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        if (ui.isSearchingArtists) {
            TrackListSkeleton(count = 5, modifier = Modifier.fillMaxSize())
        } else if (visibleArtists.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    text = if (isEn) "No matching artists found." else "Không tìm thấy nghệ sĩ phù hợp.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textMuted,
                )
            }
        } else {
            LazyVerticalGrid(
                columns = GridCells.Fixed(3),
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(visibleArtists, key = { "art_${it.id}" }) { artist ->
                    val selected = artist.id in selectedIds
                    Column(
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .clickable { onToggleArtist(artist) }
                            .padding(vertical = 4.dp, horizontal = 2.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(modifier = Modifier.size(86.dp)) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clip(CircleShape)
                                    .background(colors.bgCard)
                                    .border(
                                        width = if (selected) 2.5.dp else 1.dp,
                                        color = if (selected) colors.accent else colors.borderHairline,
                                        shape = CircleShape,
                                    ),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (artist.avatarUrl.isNotBlank()) {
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
                                        modifier = Modifier.size(34.dp),
                                    )
                                }
                            }
                            if (selected) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.BottomEnd)
                                        .size(24.dp)
                                        .clip(CircleShape)
                                        .background(colors.accent)
                                        .border(2.dp, colors.bgCanvasSolid, CircleShape),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = null,
                                        tint = colors.accentInk,
                                        modifier = Modifier.size(14.dp),
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(7.dp))
                        Text(
                            text = artist.name,
                            style = MaterialTheme.typography.labelLarge.copy(
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            ),
                            color = if (selected) colors.accent else colors.textPrimary,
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
            }
        }
    }
}

@Composable
private fun GenresStepContent(
    ui: TasteOnboardingUiState,
    isEn: Boolean,
    onToggleGenre: (String) -> Unit,
) {
    val colors = LocalMussyColors.current
    val floatPhase = rememberGenreFloatPhase()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 18.dp),
    ) {
        Text(
            text = if (isEn) "Which music genres fit your mood?" else "Thể loại nhạc bạn thích nghe?",
            style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = if (isEn) {
                "Pick one or more genres to shape your Quick Picks & home shelves."
            } else {
                "Chọn các thể loại yêu thích để Mussy gợi ý đúng chất nhạc của bạn."
            },
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )

        Spacer(Modifier.height(16.dp))

        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(ui.genres, key = { it.slug }) { genre ->
                MussyFloatingGenreCard(
                    genre = genre,
                    phaseState = floatPhase,
                    phaseOffsetRad = genre.sortOrder * 0.85f,
                    selected = genre.slug in ui.selectedGenreSlugs,
                    cardHeight = 110.dp,
                    onClick = { onToggleGenre(genre.slug) },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun SongsStepContent(
    ui: TasteOnboardingUiState,
    isEn: Boolean,
    onQueryChange: (String) -> Unit,
    onToggleTrack: (Track) -> Unit,
) {
    val colors = LocalMussyColors.current
    val selectedOrderById = ui.selectedTracks.mapIndexed { idx, t -> t.id to (idx + 1) }.toMap()
    val visibleTracks = if (ui.songQuery.isNotBlank()) ui.searchedSongs else ui.candidateSongs

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 18.dp),
    ) {
        Text(
            text = if (isEn) "Pick 3 to 5 songs you love most" else "Chọn 3 đến 5 bài hát bạn thích nhất",
            style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
            color = colors.textPrimary,
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = if (isEn) {
                "Mussy will automatically arrange Quick Picks around these tracks."
            } else {
                "Mussy sẽ tự sắp xếp mục Nghe nhanh thông minh xoay quanh các bài bạn chọn."
            },
            style = MaterialTheme.typography.bodySmall,
            color = colors.textSecondary,
        )

        Spacer(Modifier.height(12.dp))

        OnboardingSearchField(
            value = ui.songQuery,
            onValueChange = onQueryChange,
            placeholder = if (isEn) "Search any song you love..." else "Tìm thêm bài hát bạn thích...",
        )

        if (ui.limitHintMessage != null) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = ui.limitHintMessage,
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
                color = colors.accent,
            )
        }

        if (ui.selectedTracks.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ui.selectedTracks, key = { "sel_t_${it.id}" }) { track ->
                    val order = selectedOrderById[track.id] ?: 1
                    Row(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(colors.accent.copy(alpha = 0.14f))
                            .border(1.dp, colors.accent.copy(alpha = 0.45f), CircleShape)
                            .clickable { onToggleTrack(track) }
                            .padding(start = 8.dp, end = 8.dp, top = 5.dp, bottom = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Text(
                            text = "$order.",
                            style = MussyMonoStyle.copy(fontSize = 11.sp, fontWeight = FontWeight.Bold),
                            color = colors.accent,
                        )
                        Text(
                            text = track.title,
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.width(106.dp),
                        )
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(14.dp),
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        if (ui.isSearchingSongs || (ui.isLoadingSongs && visibleTracks.isEmpty())) {
            TrackListSkeleton(count = 6, modifier = Modifier.fillMaxSize())
        } else if (visibleTracks.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    text = if (isEn) "No matching songs found." else "Không tìm thấy bài hát phù hợp.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.textMuted,
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                items(visibleTracks, key = { "cand_${it.id}" }) { track ->
                    val order = selectedOrderById[track.id]
                    val selected = order != null
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (selected) colors.bgRaised else colors.bgCard)
                            .border(
                                width = 1.dp,
                                color = if (selected) colors.accent.copy(alpha = 0.65f) else colors.borderHairline,
                                shape = RoundedCornerShape(12.dp),
                            )
                            .clickable { onToggleTrack(track) }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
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
                                Icon(Icons.Rounded.MusicNote, null, tint = colors.textMuted, modifier = Modifier.size(20.dp))
                            }
                        }

                        Spacer(Modifier.width(12.dp))

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = track.title,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                ),
                                color = if (selected) colors.accent else colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = buildString {
                                    append(track.artistName)
                                    if (track.durationSec > 0) {
                                        append(" · ")
                                        append(formatDurationMs(track.durationSec * 1000L))
                                    }
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }

                        Spacer(Modifier.width(10.dp))

                        Box(
                            modifier = Modifier
                                .size(26.dp)
                                .clip(CircleShape)
                                .background(if (selected) colors.accent else Color.Transparent)
                                .border(
                                    width = if (selected) 0.dp else 1.5.dp,
                                    color = if (selected) Color.Transparent else colors.textMuted.copy(alpha = 0.45f),
                                    shape = CircleShape,
                                ),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (order != null) {
                                Text(
                                    text = order.toString(),
                                    style = MussyMonoStyle.copy(fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                    color = colors.accentInk,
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
private fun OnboardingSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
) {
    val colors = LocalMussyColors.current
    TextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp)),
        singleLine = true,
        placeholder = { Text(placeholder, color = colors.textMuted, style = MaterialTheme.typography.bodyMedium) },
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = colors.textMuted, modifier = Modifier.size(18.dp)) },
        trailingIcon = {
            if (value.isNotEmpty()) {
                IconButton(onClick = { onValueChange("") }) {
                    Icon(Icons.Rounded.Close, contentDescription = null, tint = colors.textMuted, modifier = Modifier.size(18.dp))
                }
            }
        },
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
