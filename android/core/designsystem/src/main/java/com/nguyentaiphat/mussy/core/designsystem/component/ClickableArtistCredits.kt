package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.model.ArtistCreditsParser

/**
 * Renders a track title where any featured artists inside `(ft. X, Y)` / `(cùng với X)` / `ft. X`
 * are individually tappable to navigate directly to that featured artist's page.
 * Taps on the main title pass through cleanly to the parent row click (play track).
 */
@Composable
fun ClickableTrackTitleText(
    title: String,
    style: TextStyle,
    color: Color,
    onOpenArtist: ((idOrName: String) -> Unit)?,
    modifier: Modifier = Modifier,
    maxLines: Int = 1,
    featColor: Color = LocalMussyColors.current.accent,
) {
    val parsed = remember(title) { ArtistCreditsParser.parseTrackTitleWithFeat(title) }
    if (onOpenArtist == null || parsed.featuredArtists.isEmpty()) {
        Text(
            text = title,
            style = style,
            color = color,
            maxLines = maxLines,
            overflow = TextOverflow.Ellipsis,
            modifier = modifier,
        )
        return
    }

    val linkStyles = remember(featColor) {
        TextLinkStyles(
            style = SpanStyle(
                color = featColor,
                fontWeight = FontWeight.SemiBold,
            ),
            pressedStyle = SpanStyle(
                color = featColor.copy(alpha = 0.72f),
                textDecoration = TextDecoration.Underline,
            ),
        )
    }

    val annotated = remember(parsed, color, linkStyles) {
        buildAnnotatedString {
            withStyle(SpanStyle(color = color)) {
                append(parsed.mainTitle)
            }
            withStyle(SpanStyle(color = color.copy(alpha = 0.72f), fontWeight = FontWeight.Normal)) {
                append(if (parsed.wrappedInParens) " (ft. " else " ft. ")
            }
            parsed.featuredArtists.forEachIndexed { idx, featName ->
                if (idx > 0) {
                    withStyle(SpanStyle(color = color.copy(alpha = 0.72f), fontWeight = FontWeight.Normal)) {
                        append(", ")
                    }
                }
                withLink(
                    LinkAnnotation.Clickable(
                        tag = "feat_artist_$idx",
                        styles = linkStyles,
                        linkInteractionListener = { onOpenArtist(featName) },
                    ),
                ) {
                    append(featName)
                }
            }
            if (parsed.wrappedInParens) {
                withStyle(SpanStyle(color = color.copy(alpha = 0.72f), fontWeight = FontWeight.Normal)) {
                    append(")")
                }
            }
            if (parsed.trailingText.isNotEmpty()) {
                withStyle(SpanStyle(color = color)) {
                    append(parsed.trailingText)
                }
            }
        }
    }

    Text(
        text = annotated,
        style = style,
        color = color,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier,
    )
}

/**
 * Renders `"Primary ft. Guest 1, Guest 2 • trailingMeta"` where every artist credit
 * is individually tappable to open their artist page.
 * When [omitArtistName] is supplied (e.g., on an artist's own profile page), that artist is omitted
 * so only collaborating `ft.` guest artists are surfaced cleanly before [trailingMeta].
 */
@Composable
fun ClickableArtistCreditsText(
    artistName: String,
    albumTitle: String? = null,
    trackTitle: String? = null,
    primaryArtistId: String? = null,
    trailingMeta: String? = null,
    omitArtistName: String? = null,
    style: TextStyle,
    color: Color,
    onOpenArtist: ((idOrName: String) -> Unit)?,
    modifier: Modifier = Modifier,
    maxLines: Int = 1,
    accentFeatColor: Color = LocalMussyColors.current.accent,
) {
    val parsed = remember(artistName, albumTitle, trackTitle) {
        ArtistCreditsParser.parseTrackArtistCredits(
            artistName = artistName,
            albumTitle = albumTitle,
            trackTitle = trackTitle,
        )
    }

    val omitKey = remember(omitArtistName) {
        omitArtistName?.takeIf { it.isNotBlank() }?.let { ArtistCreditsParser.normalizeKey(it) }
    }
    val displayArtists = remember(parsed.artists, omitKey) {
        if (omitKey == null) {
            parsed.artists
        } else {
            parsed.artists.filter { ArtistCreditsParser.normalizeKey(it) != omitKey }
        }
    }

    val effectiveTrailing = remember(trailingMeta, albumTitle, parsed.albumIsArtistCredits) {
        trailingMeta?.takeIf { it.isNotBlank() }
            ?: if (!parsed.albumIsArtistCredits) albumTitle?.takeIf { it.isNotBlank() } else null
    }

    if (onOpenArtist == null || displayArtists.isEmpty()) {
        val fallback = buildString {
            if (displayArtists.isNotEmpty()) {
                append(displayArtists.first())
                if (displayArtists.size > 1) {
                    append(" ft. ")
                    append(displayArtists.drop(1).joinToString(", "))
                }
            }
            if (!effectiveTrailing.isNullOrBlank()) {
                if (isNotEmpty()) append(" • ")
                append(effectiveTrailing)
            }
        }.ifBlank { artistName }
        Text(
            text = fallback,
            style = style,
            color = color,
            maxLines = maxLines,
            overflow = TextOverflow.Ellipsis,
            modifier = modifier,
        )
        return
    }

    val primaryNorm = remember(artistName) { ArtistCreditsParser.normalizeKey(artistName) }
    val primaryLinkStyles = remember(color) {
        TextLinkStyles(
            style = SpanStyle(color = color),
            pressedStyle = SpanStyle(
                color = color.copy(alpha = 0.72f),
                textDecoration = TextDecoration.Underline,
            ),
        )
    }
    val featLinkStyles = remember(accentFeatColor) {
        TextLinkStyles(
            style = SpanStyle(
                color = accentFeatColor,
                fontWeight = FontWeight.Medium,
            ),
            pressedStyle = SpanStyle(
                color = accentFeatColor.copy(alpha = 0.72f),
                textDecoration = TextDecoration.Underline,
            ),
        )
    }

    val annotated = remember(displayArtists, omitKey, effectiveTrailing, primaryArtistId, primaryNorm, color, primaryLinkStyles, featLinkStyles) {
        buildAnnotatedString {
            if (omitKey != null) {
                // On artist profile page: prefix guests clearly with "ft. "
                withStyle(SpanStyle(color = color.copy(alpha = 0.8f))) {
                    append("ft. ")
                }
                displayArtists.forEachIndexed { idx, guest ->
                    if (idx > 0) {
                        withStyle(SpanStyle(color = color.copy(alpha = 0.8f))) {
                            append(", ")
                        }
                    }
                    withLink(
                        LinkAnnotation.Clickable(
                            tag = "guest_$idx",
                            styles = featLinkStyles,
                            linkInteractionListener = { onOpenArtist(guest) },
                        ),
                    ) {
                        append(guest)
                    }
                }
            } else {
                displayArtists.forEachIndexed { idx, name ->
                    if (idx == 1) {
                        withStyle(SpanStyle(color = color.copy(alpha = 0.75f))) {
                            append(" ft. ")
                        }
                    } else if (idx > 1) {
                        withStyle(SpanStyle(color = color.copy(alpha = 0.75f))) {
                            append(", ")
                        }
                    }
                    val target = if (idx == 0 && !primaryArtistId.isNullOrBlank() &&
                        primaryNorm.startsWith(ArtistCreditsParser.normalizeKey(name))
                    ) {
                        primaryArtistId
                    } else {
                        name
                    }
                    withLink(
                        LinkAnnotation.Clickable(
                            tag = "artist_$idx",
                            styles = if (idx == 0) primaryLinkStyles else featLinkStyles,
                            linkInteractionListener = { onOpenArtist(target) },
                        ),
                    ) {
                        append(name)
                    }
                }
            }

            if (!effectiveTrailing.isNullOrBlank()) {
                withStyle(SpanStyle(color = color.copy(alpha = 0.7f))) {
                    append(" • ")
                    append(effectiveTrailing)
                }
            }
        }
    }

    Text(
        text = annotated,
        style = style,
        color = color,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier,
    )
}
