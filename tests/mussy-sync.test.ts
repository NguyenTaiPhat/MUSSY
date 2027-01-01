import { beforeEach, describe, expect, it } from "vitest";
import {
  exportMussySyncBundle,
  exportMussySyncBundleJson,
  importMussySyncBundleJson,
  MUSSY_SYNC_SCHEMA_VERSION,
} from "@/lib/sync/mussy-sync-bundle";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import { useLanguageStore } from "@/stores/language-store";
import {
  applyIncomingLanPlayback,
  buildDesktopPlaybackPayload,
  isApplyingRemoteLanPlayback,
  resetLanConnectGuardsForTests,
  useLanConnectStore,
} from "@/stores/lan-connect-store";
import { usePlaybackProgressStore, usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

function makeTrack(videoId: string, title: string, artistName: string): PlayerTrack {
  return {
    id: `ytm-${videoId}`,
    slug: `ytm-${videoId}`,
    title,
    artistId: `ytm-artist-${artistName.toLowerCase()}`,
    artistName,
    albumId: null,
    albumTitle: null,
    durationSec: 240,
    coverUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "licensed",
    externalVideoId: videoId,
    externalId: videoId,
    isDownloadable: false,
  };
}

describe("Mussy Desktop ↔ Android Sync & Backup (.mussy-sync.json)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useUserLibraryStore.setState({
      hydrated: true,
      likedTracks: [],
      importedTracks: [],
      recentlyPlayed: [],
      searchHistory: [],
      playlists: [],
      savedAlbums: [],
      customLyricsByTrackId: {},
      lyricsOffsetByTrackId: {},
      followedArtists: [],
      localFolders: [],
      localTracks: [],
    });
    useAudioDspStore.getState().resetAll();
    useDesktopStore.getState().resetAppearanceStudio();
    useUIStore.getState().setTheme("dark");
    useLanguageStore.getState().setLanguage("vi");
    usePlayerStore.getState().setCrossfadeSeconds(5);
  });

  it("exports an Android-compatible MussySyncBundle v1 with library, DSP, appearance & LRC lyrics", () => {
    const track = makeTrack("dQw4w9WgXcQ", "nếu lúc đó", "tlinh");
    useUserLibraryStore.getState().toggleLike(track);
    useUserLibraryStore
      .getState()
      .createPlaylistWithTracks("Late Night V-Pop", "Chill", [track]);
    useUserLibraryStore.getState().toggleFollowArtist("tlinh");
    useUserLibraryStore
      .getState()
      .setCustomLyrics(track.id, "[00:12.50] Nếu lúc đó em không buông tay");
    useUserLibraryStore.getState().setLyricsOffset(track.id, -0.4);
    useAudioDspStore.getState().setPreset("bass_boost");
    useAudioDspStore.getState().setReverbEnabled(true);
    usePlayerStore.getState().setCrossfadeSeconds(7);
    useUIStore.getState().setTheme("light");
    useDesktopStore.getState().setSurfaceOpacity(72);

    const bundle = exportMussySyncBundle();
    expect(bundle.schemaVersion).toBe(MUSSY_SYNC_SCHEMA_VERSION);
    expect(bundle.app).toBe("mussy-desktop");
    expect(bundle.languageCode).toBe("vi");
    expect(bundle.appearance?.themeMode).toBe("LIGHT");
    expect(bundle.appearance?.surfaceOpacity).toBe(72);
    expect(bundle.dspSettings?.presetId).toBe("bass_boost");
    expect(bundle.dspSettings?.reverbEnabled).toBe(true);
    expect(bundle.dspSettings?.bands).toHaveLength(10);
    expect(bundle.smartAudioSettings?.crossfadeDurationSec).toBe(7);

    expect(bundle.likedTracks).toHaveLength(1);
    expect(bundle.likedTracks[0]?.track.videoId).toBe("dQw4w9WgXcQ");
    expect(bundle.likedTracks[0]?.track.sourceType).toBe("YOUTUBE");
    expect(bundle.playlists[0]?.name).toBe("Late Night V-Pop");
    expect(bundle.followedArtists[0]?.name).toBe("tlinh");

    expect(bundle.customLyrics).toHaveLength(1);
    const lyrPayload = JSON.parse(bundle.customLyrics[0]!.payloadJson) as {
      format: string;
      syncedLines: Array<{ timeMs: number; text: string }>;
    };
    expect(lyrPayload.format).toBe("LRC");
    expect(lyrPayload.syncedLines[0]).toEqual({
      timeMs: 12_500,
      text: "Nếu lúc đó em không buông tay",
    });
    expect(bundle.customLyrics[0]?.offsetSec).toBe(-0.4);
  });

  it("merges an authentic Android MussySyncBundle non-destructively and normalizes yt_ track IDs", () => {
    const existing = makeTrack("11111111111", "Lạ Lùng", "Vũ.");
    useUserLibraryStore.getState().toggleLike(existing);

    const androidPayload = JSON.stringify({
      schemaVersion: 1,
      app: "mussy-android",
      exportedAtMs: 1_767_225_600_000,
      deviceName: "Samsung SM-M536B",
      languageCode: "en",
      appearance: {
        themeMode: "OLED",
        backgroundMode: "STATIC",
        backgroundIntensity: "VIVID",
        surfaceStyle: "FROSTED",
        surfaceOpacity: 68,
        surfaceBlur: 20,
        auroraShaderEnabled: false,
      },
      dspSettings: {
        eqEnabled: true,
        preampDb: 1.5,
        presetId: "vocal",
        bands: [-2, -1.5, -0.5, 1, 2.5, 3.5, 3.5, 2.5, 1, -0.5],
        autoeqProfileName: null,
        spatialEnabled: true,
        spatialWidth: 1.4,
        balance: 0,
        loudnessEnabled: true,
        softFadeEnabled: true,
        eightDEnabled: false,
        eightDDirection: "left_to_right",
        eightDPeriodSec: 10,
        reverbEnabled: true,
        reverbPreset: "plate",
        reverbMix: 0.35,
        delayEnabled: false,
        delayTimeMs: 280,
        delayFeedback: 0.3,
        delayMix: 0.22,
      },
      smartAudioSettings: {
        crossfadeDurationSec: 8,
        sponsorBlockEnabled: false,
        sponsorBlockCategories: ["sponsor", "intro"],
      },
      likedTracks: [
        {
          track: {
            id: "yt_11111111111",
            videoId: "11111111111",
            title: "Lạ Lùng",
            artistName: "Vũ.",
            durationSec: 261,
            sourceType: "YOUTUBE",
          },
          likedAtMs: 1_767_200_000_000,
        },
        {
          track: {
            id: "yt_22222222222",
            videoId: "22222222222",
            title: "nếu lúc đó",
            artistName: "tlinh",
            durationSec: 264,
            sourceType: "YOUTUBE",
          },
          likedAtMs: 1_767_220_000_000,
        },
      ],
      playlists: [
        {
          id: "android-pl-1",
          name: "Roadtrip",
          description: "Synced from Android",
          createdAtMs: 1_767_200_000_000,
          updatedAtMs: 1_767_225_000_000,
          tracks: [
            {
              id: "yt_22222222222",
              videoId: "22222222222",
              title: "nếu lúc đó",
              artistName: "tlinh",
              durationSec: 264,
              sourceType: "YOUTUBE",
            },
          ],
        },
      ],
      savedAlbums: [
        {
          albumId: "MPREb_aiAlbum",
          title: "ái",
          artistName: "tlinh",
          year: "2023",
          releaseType: "Album",
          savedAtMs: 1_767_220_000_000,
        },
      ],
      followedArtists: [
        {
          artistId: "UCtlinh",
          name: "tlinh",
          followedAtMs: 1_767_220_000_000,
        },
      ],
      customLyrics: [
        {
          trackId: "yt_22222222222",
          payloadJson: JSON.stringify({
            format: "LRC",
            syncedLines: [{ timeMs: 10_250, text: "Nếu lúc đó em không buông tay" }],
          }),
          offsetSec: 0.6,
          updatedAtMs: 1_767_220_000_000,
        },
      ],
    });

    const report = importMussySyncBundleJson(androidPayload);
    expect(report.likedImported).toBe(1); // deduplicated 11111111111, added 22222222222
    expect(report.playlistsImported).toBe(1);
    expect(report.albumsImported).toBe(1);
    expect(report.artistsImported).toBe(1);
    expect(report.customLyricsImported).toBe(1);
    expect(report.settingsRestored).toBe(true);
    expect(report.sourceDevice).toBe("Samsung SM-M536B");

    const lib = useUserLibraryStore.getState();
    expect(lib.likedTracks).toHaveLength(2);
    expect(lib.likedTracks.some((t) => t.id === "ytm-22222222222")).toBe(true);
    expect(lib.playlists[0]?.title).toBe("Roadtrip");
    expect(lib.savedAlbums[0]?.title).toBe("ái");
    expect(lib.followedArtists).toContain("tlinh");
    expect(lib.customLyricsByTrackId["ytm-22222222222"]).toBe(
      "[00:10.25] Nếu lúc đó em không buông tay",
    );
    expect(lib.lyricsOffsetByTrackId["ytm-22222222222"]).toBe(0.6);

    expect(useLanguageStore.getState().language).toBe("en");
    expect(useUIStore.getState().theme).toBe("dark");
    expect(useDesktopStore.getState().backgroundMode).toBe("static");
    expect(useDesktopStore.getState().surfaceStyle).toBe("frosted");
    expect(useDesktopStore.getState().surfaceOpacity).toBe(68);
    expect(useAudioDspStore.getState().presetId).toBe("vocal");
    expect(useAudioDspStore.getState().reverbPreset).toBe("plate");
    expect(useAudioDspStore.getState().sponsorBlockEnabled).toBe(false);
    expect(usePlayerStore.getState().crossfadeSeconds).toBe(8);

    // Re-importing same payload must be idempotent (zero duplicate additions)
    const secondReport = importMussySyncBundleJson(androidPayload);
    expect(secondReport.likedImported).toBe(0);
    expect(secondReport.albumsImported).toBe(0);
    expect(secondReport.artistsImported).toBe(0);
    expect(useUserLibraryStore.getState().likedTracks).toHaveLength(2);
  });

  it("rejects malformed or unrelated JSON without mutating existing library", () => {
    const existing = makeTrack("33333333333", "Đừng Làm Trái Tim Anh Đau", "Sơn Tùng M-TP");
    useUserLibraryStore.getState().toggleLike(existing);

    expect(() => importMussySyncBundleJson("not-json")).toThrow();
    expect(() => importMussySyncBundleJson(JSON.stringify({ hello: "world" }))).toThrow();
    expect(useUserLibraryStore.getState().likedTracks).toHaveLength(1);
    expect(exportMussySyncBundleJson()).toContain("33333333333");
  });

  it("applies incoming Android live playback handoff on Desktop with echo guard & latency compensation", () => {
    resetLanConnectGuardsForTests();
    usePlayerStore.getState().clearQueue();
    usePlaybackProgressStore.getState().resetProgress(0, null);
    useLanConnectStore.setState({
      liveFollowEnabled: true,
      autoPausePeerOnReceive: true,
      serverStatus: {
        running: true,
        localIp: "192.168.1.17",
        port: 64101,
        pin: "202094",
        shareUrl: "http://192.168.1.17:64101/?token=202094",
        syncEndpointUrl: "http://192.168.1.17:64101/sync?token=202094",
        deviceId: "mussy-pc-1",
        deviceName: "PC (DESKTOP)",
        lastEventMessage: null,
      },
    });

    const incoming = {
      eventId: "adr-1001",
      originDeviceId: "mussy-android-1",
      originName: "Samsung SM-M536B",
      sentAtMs: Date.now() - 250,
      action: "handoff" as const,
      track: {
        id: "ytm-abPmZCZZrFA",
        videoId: "abPmZCZZrFA",
        title: "nếu lúc đó",
        artistName: "tlinh",
        albumTitle: "ái",
        coverUrl: "https://i.ytimg.com/vi/abPmZCZZrFA/hqdefault.jpg",
        durationSec: 264,
      },
      queue: [
        {
          id: "ytm-abPmZCZZrFA",
          videoId: "abPmZCZZrFA",
          title: "nếu lúc đó",
          artistName: "tlinh",
          durationSec: 264,
        },
        {
          id: "ytm-FN7ALfpGxiI",
          videoId: "FN7ALfpGxiI",
          title: "Lạ Lùng",
          artistName: "Vũ.",
          durationSec: 261,
        },
      ],
      queueIndex: 0,
      positionMs: 84_000,
      isPlaying: true,
      autoPlay: true,
    };

    const res = applyIncomingLanPlayback(incoming);
    expect(res.applied).toBe(true);
    expect(res.trackTitle).toBe("nếu lúc đó");
    expect(res.shouldPausePeer).toBe(true);
    expect(isApplyingRemoteLanPlayback()).toBe(true);

    const player = usePlayerStore.getState();
    expect(player.currentTrack?.externalVideoId).toBe("abPmZCZZrFA");
    expect(player.queue).toHaveLength(2);
    expect(player.seekTargetSec).toBeGreaterThanOrEqual(84);
    expect(player.seekTargetSec).toBeLessThan(86);

    // Duplicate eventId must be ignored
    expect(applyIncomingLanPlayback(incoming).applied).toBe(false);

    // Exported Desktop payload matches Android wire format
    usePlaybackProgressStore.getState().setProgress({
      trackId: player.currentTrack!.id,
      currentTimeSec: 84.5,
    });
    const outgoing = buildDesktopPlaybackPayload("handoff");
    expect(outgoing?.track?.videoId).toBe("abPmZCZZrFA");
    expect(outgoing?.track?.id).toBe("ytm-abPmZCZZrFA");
    expect(outgoing?.queue).toHaveLength(2);
    expect(outgoing?.positionMs).toBe(84500);
  });
});
