package com.nguyentaiphat.mussy.core.sync

import android.content.Context
import android.net.Uri
import android.os.Build
import com.nguyentaiphat.mussy.core.database.dao.LibraryDao
import com.nguyentaiphat.mussy.core.database.dao.LyricsDao
import com.nguyentaiphat.mussy.core.database.entity.FollowedArtistEntity
import com.nguyentaiphat.mussy.core.database.entity.ImportedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LikedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LyricsCacheEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.RecentlyPlayedEntity
import com.nguyentaiphat.mussy.core.database.entity.SavedAlbumEntity
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.BackgroundIntensity
import com.nguyentaiphat.mussy.core.model.BackgroundMode
import com.nguyentaiphat.mussy.core.model.MussyThemeMode
import com.nguyentaiphat.mussy.core.model.SurfaceStyle
import com.nguyentaiphat.mussy.core.model.Track
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class MussySyncManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val libraryDao: LibraryDao,
    private val lyricsDao: LyricsDao,
    private val userPreferencesStore: UserPreferencesStore,
    private val dspPreferencesStore: DspPreferencesStore,
) {
    private val prettyJson = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = true
    }

    suspend fun exportBundle(): MussySyncBundle = withContext(Dispatchers.IO) {
        val liked = libraryDao.observeLikedTracks().first().mapNotNull { row ->
            decodeTrack(row.trackJson)?.let { SyncLikedTrack(it, row.likedAtMs) }
        }
        val playlistRows = libraryDao.observePlaylists().first()
        val allPlaylistTracks = libraryDao.observeAllPlaylistTracks().first().groupBy { it.playlistId }
        val playlists = playlistRows.map { pl ->
            val tracks = allPlaylistTracks[pl.id].orEmpty()
                .sortedBy { it.position }
                .mapNotNull { decodeTrack(it.trackJson) }
            SyncPlaylist(
                id = pl.id,
                name = pl.name,
                description = pl.description,
                coverUrl = pl.coverUrl,
                createdAtMs = pl.createdAtMs,
                updatedAtMs = pl.updatedAtMs,
                tracks = tracks,
            )
        }
        val albums = libraryDao.observeSavedAlbums().first().map { a ->
            SyncSavedAlbum(
                albumId = a.albumId,
                title = a.title,
                artistName = a.artistName,
                artistId = a.artistId,
                year = a.year,
                coverUrl = a.coverUrl,
                releaseType = a.releaseType,
                savedAtMs = a.savedAtMs,
            )
        }
        val artists = libraryDao.observeFollowedArtists().first().map { ar ->
            SyncFollowedArtist(
                artistId = ar.artistId,
                name = ar.name,
                avatarUrl = ar.avatarUrl,
                subtitle = ar.subtitle,
                followedAtMs = ar.followedAtMs,
            )
        }
        val recent = libraryDao.observeRecentlyPlayed(120).first().mapNotNull { r ->
            decodeTrack(r.trackJson)?.let { SyncRecentTrack(it, r.playedAtMs, r.playCount) }
        }
        val imported = libraryDao.observeImportedTracks().first().mapNotNull { imp ->
            decodeTrack(imp.trackJson)?.let { SyncImportedTrack(it, imp.sourceUrl, imp.importedAtMs) }
        }
        val customLyrics = lyricsDao.getCustomLyrics().map { row ->
            SyncCustomLyric(
                trackId = row.trackId,
                payloadJson = row.payloadJson,
                offsetSec = row.offsetSec,
                updatedAtMs = row.updatedAtMs,
            )
        }

        val appearance = userPreferencesStore.appearanceSettings.first()
        val lang = userPreferencesStore.languageCode.first()
        val dsp = dspPreferencesStore.dspSettings.first()
        val smart = dspPreferencesStore.smartAudioSettings.first()

        MussySyncBundle(
            exportedAtMs = System.currentTimeMillis(),
            deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim(),
            languageCode = lang,
            appearance = SyncAppearanceSnapshot(
                themeMode = appearance.themeMode.name,
                backgroundMode = appearance.backgroundMode.name,
                backgroundIntensity = appearance.backgroundIntensity.name,
                surfaceStyle = appearance.surfaceStyle.name,
                surfaceOpacity = appearance.surfaceOpacity,
                surfaceBlur = appearance.surfaceBlur,
                auroraShaderEnabled = appearance.auroraShaderEnabled,
            ),
            dspSettings = dsp,
            smartAudioSettings = smart,
            likedTracks = liked,
            playlists = playlists,
            savedAlbums = albums,
            followedArtists = artists,
            recentlyPlayed = recent,
            importedTracks = imported,
            customLyrics = customLyrics,
        )
    }

    suspend fun exportBundleJson(): String = withContext(Dispatchers.Default) {
        prettyJson.encodeToString(exportBundle())
    }

    suspend fun writeBundleToUri(uri: Uri): Result<MussySyncBundle> = withContext(Dispatchers.IO) {
        runCatching {
            val bundle = exportBundle()
            val payload = prettyJson.encodeToString(bundle)
            context.contentResolver.openOutputStream(uri)?.use { out ->
                out.write(payload.toByteArray(Charsets.UTF_8))
                out.flush()
            } ?: error("Không mở được tệp đích để ghi")
            bundle
        }
    }

    suspend fun importBundleFromUri(uri: Uri): Result<SyncImportReport> = withContext(Dispatchers.IO) {
        runCatching {
            val raw = context.contentResolver.openInputStream(uri)?.use { input ->
                input.readBytes().toString(Charsets.UTF_8)
            } ?: error("Không đọc được tệp .mussy-sync.json")
            importBundleJson(raw).getOrThrow()
        }
    }

    suspend fun importBundleJson(rawJson: String): Result<SyncImportReport> = withContext(Dispatchers.IO) {
        runCatching {
            val bundle = prettyJson.decodeFromString<MussySyncBundle>(rawJson)
            importBundle(bundle)
        }
    }

    suspend fun importBundle(bundle: MussySyncBundle): SyncImportReport = withContext(Dispatchers.IO) {
        val likedEntities = bundle.likedTracks.map { item ->
            LikedTrackEntity(
                trackId = item.track.id,
                trackJson = prettyJson.encodeToString(item.track),
                likedAtMs = item.likedAtMs,
                syncedToYtm = false,
            )
        }
        if (likedEntities.isNotEmpty()) {
            libraryDao.upsertLikedTracks(likedEntities)
        }

        bundle.playlists.forEach { pl ->
            libraryDao.upsertPlaylist(
                PlaylistEntity(
                    id = pl.id,
                    name = pl.name,
                    description = pl.description,
                    coverUrl = pl.coverUrl,
                    isYtmSynced = false,
                    ytmPlaylistId = null,
                    createdAtMs = pl.createdAtMs,
                    updatedAtMs = pl.updatedAtMs,
                ),
            )
            val trackEntities = pl.tracks.mapIndexed { idx, track ->
                PlaylistTrackEntity(
                    playlistId = pl.id,
                    trackId = track.id,
                    position = idx,
                    trackJson = prettyJson.encodeToString(track),
                    addedAtMs = pl.updatedAtMs,
                )
            }
            if (trackEntities.isNotEmpty()) {
                libraryDao.replacePlaylistTracks(pl.id, trackEntities, pl.updatedAtMs)
            }
        }

        bundle.savedAlbums.forEach { a ->
            libraryDao.upsertSavedAlbum(
                SavedAlbumEntity(
                    albumId = a.albumId,
                    title = a.title,
                    artistName = a.artistName,
                    artistId = a.artistId,
                    year = a.year,
                    coverUrl = a.coverUrl,
                    releaseType = a.releaseType,
                    savedAtMs = a.savedAtMs,
                ),
            )
        }

        bundle.followedArtists.forEach { ar ->
            libraryDao.upsertFollowedArtist(
                FollowedArtistEntity(
                    artistId = ar.artistId,
                    name = ar.name,
                    avatarUrl = ar.avatarUrl,
                    subtitle = ar.subtitle,
                    followedAtMs = ar.followedAtMs,
                ),
            )
        }

        bundle.recentlyPlayed.forEach { r ->
            val existing = libraryDao.getRecentlyPlayed(r.track.id)
            libraryDao.upsertRecentlyPlayed(
                RecentlyPlayedEntity(
                    trackId = r.track.id,
                    trackJson = prettyJson.encodeToString(r.track),
                    playedAtMs = maxOf(r.playedAtMs, existing?.playedAtMs ?: 0L),
                    playCount = maxOf(r.playCount, existing?.playCount ?: 0),
                ),
            )
        }

        bundle.importedTracks.forEach { imp ->
            libraryDao.upsertImportedTrack(
                ImportedTrackEntity(
                    trackId = imp.track.id,
                    sourceUrl = imp.sourceUrl,
                    trackJson = prettyJson.encodeToString(imp.track),
                    importedAtMs = imp.importedAtMs,
                ),
            )
        }

        bundle.customLyrics.forEach { lyr ->
            lyricsDao.upsert(
                LyricsCacheEntity(
                    trackId = lyr.trackId,
                    payloadJson = lyr.payloadJson,
                    offsetSec = lyr.offsetSec,
                    isCustom = true,
                    updatedAtMs = lyr.updatedAtMs,
                ),
            )
        }

        var settingsRestored = false
        bundle.appearance?.let { ap ->
            runCatching { MussyThemeMode.valueOf(ap.themeMode) }.getOrNull()?.let { userPreferencesStore.setThemeMode(it) }
            runCatching { BackgroundMode.valueOf(ap.backgroundMode) }.getOrNull()?.let { userPreferencesStore.setBackgroundMode(it) }
            runCatching { BackgroundIntensity.valueOf(ap.backgroundIntensity) }.getOrNull()?.let { userPreferencesStore.setBackgroundIntensity(it) }
            runCatching { SurfaceStyle.valueOf(ap.surfaceStyle) }.getOrNull()?.let { userPreferencesStore.setSurfaceStyle(it) }
            userPreferencesStore.setSurfaceOpacity(ap.surfaceOpacity)
            userPreferencesStore.setSurfaceBlur(ap.surfaceBlur)
            userPreferencesStore.setAuroraShaderEnabled(ap.auroraShaderEnabled)
            settingsRestored = true
        }
        if (bundle.languageCode == "vi" || bundle.languageCode == "en") {
            userPreferencesStore.setLanguageCode(bundle.languageCode)
            settingsRestored = true
        }
        bundle.dspSettings?.let {
            dspPreferencesStore.setDspSettings(it)
            settingsRestored = true
        }
        bundle.smartAudioSettings?.let { smart ->
            dspPreferencesStore.updateSmartAudioSettings { smart }
            settingsRestored = true
        }

        SyncImportReport(
            likedImported = likedEntities.size,
            playlistsImported = bundle.playlists.size,
            albumsImported = bundle.savedAlbums.size,
            artistsImported = bundle.followedArtists.size,
            recentImported = bundle.recentlyPlayed.size,
            customLyricsImported = bundle.customLyrics.size,
            settingsRestored = settingsRestored,
        )
    }

    private fun decodeTrack(raw: String): Track? =
        runCatching { prettyJson.decodeFromString<Track>(raw) }.getOrNull()
}
