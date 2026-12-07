import { invoke } from "@tauri-apps/api/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { YtmPlaybackSessionTracker } from "@/lib/desktop/ytm-playback-tracker";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";
import type { PlayerTrack } from "@/types/player";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn().mockResolvedValue(null),
}));

function makeYtTrack(id: string, title: string): PlayerTrack {
  return {
    id: `ytm-${id}`,
    slug: `ytm-${id}`,
    title,
    artistId: "UC123",
    artistName: "Obito",
    albumId: null,
    albumTitle: null,
    releaseYear: "2024",
    durationSec: 220,
    coverUrl: null,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "licensed",
    licenseAttribution: "YouTube Music",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: id,
    externalId: id,
    isDownloadable: false,
  };
}

function makeLocalTrack(id: string): PlayerTrack {
  return {
    id,
    slug: id,
    title: "Local FLAC Track",
    artistId: null,
    artistName: "Artist",
    albumId: null,
    albumTitle: null,
    durationSec: 200,
    coverUrl: null,
    audioSourceType: "local",
    sourceProvider: "local",
    licenseType: "licensed",
    licenseAttribution: null,
    audioPath: "/music/track.flac",
    externalStreamUrl: null,
    externalVideoId: null,
    externalId: null,
    isDownloadable: false,
  };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe("YouTube Music auth-gated playback reporting & full Like sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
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
    useYtMusicStore.setState({
      status: "unauthenticated",
      account: null,
      syncing: false,
      lastSyncedAt: null,
      homeSections: [],
      likedSongs: [],
      playlists: [],
      history: [],
      error: null,
    });
  });

  afterEach(() => {
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.restoreAllMocks();
  });

  it("keeps old behavior (no YT Music playback beacons or like sync) when unauthenticated", async () => {
    const reportStart = vi.fn();
    const reportWatchtime = vi.fn();
    const onPlaybackStarted = vi.fn();
    const tracker = new YtmPlaybackSessionTracker({
      reportStart,
      reportWatchtime,
      onPlaybackStarted,
    });

    const track = makeYtTrack("vid001", "Dạo Này");
    tracker.sync({
      authenticated: false,
      track,
      isPlaying: true,
      currentTimeSec: 0,
    });
    tracker.tick(10, 10);
    tracker.tick(30, 40);
    tracker.sync({
      authenticated: false,
      track: null,
      isPlaying: false,
      currentTimeSec: 40,
    });
    await flushMicrotasks();

    expect(reportStart).not.toHaveBeenCalled();
    expect(reportWatchtime).not.toHaveBeenCalled();
    expect(onPlaybackStarted).not.toHaveBeenCalled();

    // Toggling like when unauthenticated updates local library only
    const nowLiked = useUserLibraryStore.getState().toggleLike(track);
    expect(nowLiked).toBe(true);
    expect(useUserLibraryStore.getState().likedTracks).toHaveLength(1);
    expect(vi.mocked(invoke)).not.toHaveBeenCalledWith(
      "ytm_set_like",
      expect.anything(),
    );
  });

  it("does not pollute YT Music history when quickly skipping before 3s while authenticated", async () => {
    const reportStart = vi.fn();
    const reportWatchtime = vi.fn();
    const tracker = new YtmPlaybackSessionTracker({
      reportStart,
      reportWatchtime,
    });

    const trackA = makeYtTrack("vidA", "Track A");
    const trackB = makeYtTrack("vidB", "Track B");

    tracker.sync({
      authenticated: true,
      track: trackA,
      isPlaying: true,
      currentTimeSec: 0,
    });
    tracker.tick(2, 2); // quick skip < 3s
    tracker.sync({
      authenticated: true,
      track: trackB,
      isPlaying: true,
      currentTimeSec: 0,
    });
    await flushMicrotasks();

    expect(reportStart).not.toHaveBeenCalled();
    expect(reportWatchtime).not.toHaveBeenCalled();
  });

  it("reports playback start after >=3s, watchtime heartbeats at 30s, pause flush, and final flush on switch when authenticated", async () => {
    const reportStart = vi.fn().mockResolvedValue({
      videoId: "vidA",
      cpn: "CPN_1234567890AB",
      watchtimeUrl: "https://music.youtube.com/api/stats/watchtime?docid=vidA",
      playbackReported: true,
    });
    const reportWatchtime = vi.fn().mockResolvedValue(true);

    useYtMusicStore.setState({ status: "authenticated" });

    const tracker = new YtmPlaybackSessionTracker({
      reportStart,
      reportWatchtime,
      onPlaybackStarted: (tr) => {
        useYtMusicStore.getState().recordPlayedHistoryTrack(tr);
      },
    });

    const trackA = makeYtTrack("vidA", "Không Thể Say");
    tracker.sync({
      authenticated: true,
      track: trackA,
      isPlaying: true,
      currentTimeSec: 0,
    });

    tracker.tick(1, 1);
    tracker.tick(1, 2);
    expect(reportStart).not.toHaveBeenCalled();

    tracker.tick(1, 3);
    expect(reportStart).toHaveBeenCalledTimes(1);
    expect(reportStart).toHaveBeenCalledWith("vidA");
    await flushMicrotasks();

    expect(useYtMusicStore.getState().history[0]?.id).toBe(trackA.id);

    // Reach 30s heartbeat
    tracker.tick(30, 33);
    expect(reportWatchtime).toHaveBeenCalledTimes(1);
    expect(reportWatchtime).toHaveBeenLastCalledWith({
      watchtimeUrl: "https://music.youtube.com/api/stats/watchtime?docid=vidA",
      cpn: "CPN_1234567890AB",
      startSec: 0,
      currentSec: 33,
      isFinal: false,
    });

    // Listen 5s then pause
    tracker.tick(5, 38);
    tracker.sync({
      authenticated: true,
      track: trackA,
      isPlaying: false,
      currentTimeSec: 38,
    });
    expect(reportWatchtime).toHaveBeenCalledTimes(2);
    expect(reportWatchtime).toHaveBeenLastCalledWith({
      watchtimeUrl: "https://music.youtube.com/api/stats/watchtime?docid=vidA",
      cpn: "CPN_1234567890AB",
      startSec: 0,
      currentSec: 38,
      isFinal: false,
    });

    // Switch tracks -> flushes final watchtime=1
    tracker.sync({
      authenticated: true,
      track: makeLocalTrack("local-1"),
      isPlaying: true,
      currentTimeSec: 0,
    });
    expect(reportWatchtime).toHaveBeenCalledTimes(3);
    expect(reportWatchtime).toHaveBeenLastCalledWith({
      watchtimeUrl: "https://music.youtube.com/api/stats/watchtime?docid=vidA",
      cpn: "CPN_1234567890AB",
      startSec: 0,
      currentSec: 38,
      isFinal: true,
    });

    // Local track should never trigger YT Music reportStart
    tracker.tick(10, 10);
    await flushMicrotasks();
    expect(reportStart).toHaveBeenCalledTimes(1);
  });

  it("syncs Like and Unlike directly to YouTube Music whenever user toggles heart while authenticated", () => {
    useYtMusicStore.setState({ status: "authenticated" });
    const track = makeYtTrack("vidLike1", "Lạ Lùng");

    const liked = useUserLibraryStore.getState().toggleLike(track);
    expect(liked).toBe(true);
    expect(useYtMusicStore.getState().likedSongs.some((t) => t.id === track.id)).toBe(true);
    expect(vi.mocked(invoke)).toHaveBeenCalledWith("ytm_set_like", {
      videoId: "vidLike1",
      liked: true,
    });

    const unliked = useUserLibraryStore.getState().toggleLike(track);
    expect(unliked).toBe(false);
    expect(useYtMusicStore.getState().likedSongs.some((t) => t.id === track.id)).toBe(false);
    expect(vi.mocked(invoke)).toHaveBeenCalledWith("ytm_set_like", {
      videoId: "vidLike1",
      liked: false,
    });
  });
});
