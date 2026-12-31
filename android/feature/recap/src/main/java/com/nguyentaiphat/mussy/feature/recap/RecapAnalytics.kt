package com.nguyentaiphat.mussy.feature.recap

import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.model.Track
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.roundToInt

enum class RecapRange(val days: Int?) {
    LAST_7_DAYS(7),
    LAST_30_DAYS(30),
    ALL_TIME(null),
}

data class ListeningRecord(
    val trackId: String,
    val title: String,
    val artistName: String,
    val coverUrl: String? = null,
    val videoId: String? = null,
    val durationSec: Int = 0,
    val listenedSec: Int = 0,
    val playedAtMs: Long,
)

data class RecapTopTrack(
    val trackId: String,
    val title: String,
    val artistName: String,
    val coverUrl: String?,
    val videoId: String?,
    val durationSec: Int,
    val playCount: Int,
    val totalListenedSec: Int,
)

data class RecapTopArtist(
    val artistName: String,
    val coverUrl: String?,
    val playCount: Int,
    val totalListenedSec: Int,
    val uniqueTrackCount: Int,
)

data class SoundDnaProfile(
    val archetypeVi: String,
    val archetypeEn: String,
    val subtitleVi: String,
    val subtitleEn: String,
    val eqLabel: String,
    /** Normalized 0f..1f scores for 5 radar axes: Bass, Vocal, Detail, Energy, Night Owl */
    val bassScore: Float,
    val vocalScore: Float,
    val detailScore: Float,
    val energyScore: Float,
    val nightOwlScore: Float,
) {
    val axes: List<Float>
        get() = listOf(bassScore, vocalScore, detailScore, energyScore, nightOwlScore)
}

data class RecapSummary(
    val range: RecapRange,
    val totalPlays: Int,
    val totalListenedSec: Int,
    val uniqueTracks: Int,
    val uniqueArtists: Int,
    val activeDays: Int,
    val peakHour: Int,
    val hourlyCounts: List<Int>, // size 24
    val topTracks: List<RecapTopTrack>,
    val topArtists: List<RecapTopArtist>,
    val soundDna: SoundDnaProfile,
    val eqBands: List<Float>,
    val sponsorBlockSkipCount: Int,
    val sponsorBlockSavedSec: Int,
    val usingFallbackLibrary: Boolean,
)

object RecapAnalytics {
    private const val DAY_MS = 86_400_000L

    fun computeRecapSummary(
        events: List<ListeningRecord>,
        fallbackRecent: List<Pair<Track, Int>>,
        fallbackLiked: List<Track>,
        range: RecapRange,
        dspSettings: DspSettings,
        smartAudioSettings: SmartAudioSettings,
        nowMs: Long = System.currentTimeMillis(),
        timeZone: TimeZone = TimeZone.getDefault(),
    ): RecapSummary {
        val cutoffMs = range.days?.let { nowMs - it.toLong() * DAY_MS } ?: Long.MIN_VALUE
        val filteredEvents = events.filter { it.playedAtMs >= cutoffMs }

        val usingFallback = filteredEvents.isEmpty()
        val effectiveRecords: List<ListeningRecord> = if (!usingFallback) {
            filteredEvents
        } else {
            val fromRecent = fallbackRecent.flatMap { (track, count) ->
                val plays = count.coerceIn(1, 20)
                List(plays) { idx ->
                    ListeningRecord(
                        trackId = track.id,
                        title = track.title,
                        artistName = track.artistName,
                        coverUrl = track.coverUrl,
                        videoId = track.videoId,
                        durationSec = track.durationSec.takeIf { it > 0 } ?: 210,
                        listenedSec = track.durationSec.takeIf { it > 0 } ?: 210,
                        playedAtMs = nowMs - (idx.toLong() * 3_600_000L),
                    )
                }
            }
            if (fromRecent.isNotEmpty()) {
                fromRecent
            } else {
                fallbackLiked.take(20).mapIndexed { idx, track ->
                    ListeningRecord(
                        trackId = track.id,
                        title = track.title,
                        artistName = track.artistName,
                        coverUrl = track.coverUrl,
                        videoId = track.videoId,
                        durationSec = track.durationSec.takeIf { it > 0 } ?: 210,
                        listenedSec = track.durationSec.takeIf { it > 0 } ?: 210,
                        playedAtMs = nowMs - (idx.toLong() * 7_200_000L),
                    )
                }
            }
        }

        val hourly = IntArray(24)
        val dayKeys = HashSet<Long>()
        val cal = Calendar.getInstance(timeZone)
        var totalSec = 0

        for (ev in effectiveRecords) {
            totalSec += ev.listenedSec.coerceAtLeast(15)
            cal.timeInMillis = ev.playedAtMs
            val hr = cal.get(Calendar.HOUR_OF_DAY).coerceIn(0, 23)
            hourly[hr]++
            val dayKey = (cal.get(Calendar.YEAR).toLong() * 1000L) + cal.get(Calendar.DAY_OF_YEAR)
            dayKeys += dayKey
        }

        val peakHour = hourly.indices.maxByOrNull { hourly[it] } ?: 21

        val topTracks = effectiveRecords
            .groupBy { it.trackId }
            .values
            .map { group ->
                val latest = group.maxBy { it.playedAtMs }
                RecapTopTrack(
                    trackId = latest.trackId,
                    title = latest.title,
                    artistName = latest.artistName,
                    coverUrl = group.firstNotNullOfOrNull { it.coverUrl },
                    videoId = group.firstNotNullOfOrNull { it.videoId },
                    durationSec = latest.durationSec.takeIf { it > 0 } ?: 210,
                    playCount = group.size,
                    totalListenedSec = group.sumOf { it.listenedSec.coerceAtLeast(15) },
                )
            }
            .sortedWith(compareByDescending<RecapTopTrack> { it.playCount }.thenByDescending { it.totalListenedSec })
            .take(15)

        val topArtists = effectiveRecords
            .filter { it.artistName.isNotBlank() }
            .groupBy { it.artistName.trim().lowercase() }
            .values
            .map { group ->
                val latest = group.maxBy { it.playedAtMs }
                RecapTopArtist(
                    artistName = latest.artistName.trim(),
                    coverUrl = group.firstNotNullOfOrNull { it.coverUrl },
                    playCount = group.size,
                    totalListenedSec = group.sumOf { it.listenedSec.coerceAtLeast(15) },
                    uniqueTrackCount = group.map { it.trackId }.distinct().size,
                )
            }
            .sortedWith(compareByDescending<RecapTopArtist> { it.playCount }.thenByDescending { it.totalListenedSec })
            .take(10)

        val bands = dspSettings.normalizedBands().toList()
        val dna = computeSoundDna(
            bands = bands,
            dspSettings = dspSettings,
            hourlyCounts = hourly,
            totalPlays = effectiveRecords.size,
            uniqueArtists = topArtists.size,
        )

        return RecapSummary(
            range = range,
            totalPlays = effectiveRecords.size,
            totalListenedSec = totalSec,
            uniqueTracks = effectiveRecords.map { it.trackId }.distinct().size,
            uniqueArtists = effectiveRecords.map { it.artistName.trim().lowercase() }.filter { it.isNotEmpty() }.distinct().size,
            activeDays = dayKeys.size,
            peakHour = peakHour,
            hourlyCounts = hourly.toList(),
            topTracks = topTracks,
            topArtists = topArtists,
            soundDna = dna,
            eqBands = bands,
            sponsorBlockSkipCount = smartAudioSettings.sponsorBlockSkipCount,
            sponsorBlockSavedSec = smartAudioSettings.sponsorBlockSkippedSec.toInt(),
            usingFallbackLibrary = usingFallback,
        )
    }

    private fun computeSoundDna(
        bands: List<Float>,
        dspSettings: DspSettings,
        hourlyCounts: IntArray,
        totalPlays: Int,
        uniqueArtists: Int,
    ): SoundDnaProfile {
        val bassAvg = if (dspSettings.eqEnabled) (bands[0] + bands[1] + bands[2]) / 3f else 0f
        val midAvg = if (dspSettings.eqEnabled) (bands[3] + bands[4] + bands[5] + bands[6]) / 4f else 0f
        val trebleAvg = if (dspSettings.eqEnabled) (bands[7] + bands[8] + bands[9]) / 3f else 0f

        val bassScore = ((bassAvg + 6f) / 14f).coerceIn(0.25f, 1f)
        val vocalScore = ((midAvg + 6f) / 13f).coerceIn(0.28f, 1f)
        val detailScore = (((trebleAvg + 6f) / 13f) + (if (dspSettings.spatialEnabled) 0.14f else 0f)).coerceIn(0.28f, 1f)
        val energyScore = (
            0.42f +
                (if (dspSettings.playbackSpeed > 1.05f) 0.25f else 0f) +
                (if (dspSettings.loudnessEnabled) 0.15f else 0f) +
                (bassAvg.coerceAtLeast(0f) * 0.03f)
            ).coerceIn(0.25f, 1f)

        val nightPlays = (22..23).sumOf { hourlyCounts[it] } + (0..4).sumOf { hourlyCounts[it] }
        val nightRatio = if (totalPlays > 0) nightPlays.toFloat() / totalPlays.toFloat() else 0.35f
        val nightOwlScore = (0.28f + nightRatio * 0.72f).coerceIn(0.25f, 1f)

        val eqLabel = dspSettings.autoeqProfileName
            ?: when (dspSettings.presetId) {
                "bass_boost" -> "Bass Boost"
                "vocal" -> "Vocal Focus"
                "acoustic" -> "Acoustic Warmth"
                "electronic" -> "Electronic V-Shape"
                "rock" -> "Rock Stage"
                "late_night" -> "Late Night Soft"
                "custom" -> "Custom 10-Band EQ"
                else -> if (dspSettings.eqEnabled) "Studio Reference Flat" else "Bit-Exact Pure"
            }

        val (archVi, archEn, subVi, subEn) = when {
            nightRatio >= 0.45f -> Quad(
                "Cú Đêm Audiophile",
                "Midnight Audiophile",
                "Âm nhạc của bạn bùng nổ nhất khi thành phố đã lên đèn.",
                "Your soundtrack peaks when the city lights go quiet.",
            )
            bassAvg >= 2.5f -> Quad(
                "Kiến Trúc Sư Dải Trầm",
                "Bass Architect",
                "Ưu ái lực đánh sâu, nhịp bass dày và không khí sân khấu sống động.",
                "Drawn to deep sub-bass punch and visceral low-end weight.",
            )
            midAvg >= 1.8f -> Quad(
                "Người Yêu Giọng Hát",
                "Vocal Purist",
                "Tập trung trọn vẹn vào dải trung mộc mạc và cảm xúc ca từ.",
                "Laser-focused on intimate vocals and lyrical emotion.",
            )
            dspSettings.spatialEnabled || dspSettings.eightDEnabled || dspSettings.reverbEnabled -> Quad(
                "Nhà Thám Hiểm Không Gian",
                "Spatial Alchemist",
                "Yêu thích sân khấu âm thanh rộng mở, tiếng vang sâu và hiệu ứng 3D.",
                "Crafts wide soundstages with 3D spatial depth and studio reverb.",
            )
            uniqueArtists >= 6 -> Quad(
                "Kẻ Du Hành Giai Điệu",
                "Genre Explorer",
                "Gu nghe đa sắc màu, luôn khám phá nhiều nghệ sĩ và tâm trạng mới.",
                "Eclectic listener weaving across diverse artists and moods.",
            )
            else -> Quad(
                "Tín Đồ Thuần Nguyên Bản",
                "Studio Reference Purist",
                "Trân trọng bản thu cân bằng, trung thực và sạch sẽ chuẩn phòng thu.",
                "Values clean, transparent studio-grade playback fidelity.",
            )
        }

        return SoundDnaProfile(
            archetypeVi = archVi,
            archetypeEn = archEn,
            subtitleVi = subVi,
            subtitleEn = subEn,
            eqLabel = eqLabel,
            bassScore = bassScore,
            vocalScore = vocalScore,
            detailScore = detailScore,
            energyScore = energyScore,
            nightOwlScore = nightOwlScore,
        )
    }

    fun formatDurationCompact(totalSec: Int, isEnglish: Boolean): String {
        val safe = totalSec.coerceAtLeast(0)
        val hours = safe / 3600
        val mins = (safe % 3600) / 60
        return when {
            hours > 0 && mins > 0 -> if (isEnglish) "${hours}h ${mins}m" else "${hours}g ${mins}p"
            hours > 0 -> if (isEnglish) "${hours}h" else "${hours} giờ"
            mins > 0 -> if (isEnglish) "${mins}m" else "${mins} phút"
            else -> if (isEnglish) "${safe}s" else "${safe} giây"
        }
    }

    fun formatHourLabel(hour: Int): String = "%02d:00".format(hour.coerceIn(0, 23))

    private data class Quad(val a: String, val b: String, val c: String, val d: String)
}
