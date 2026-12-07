import {
  reportYtmPlaybackStart,
  reportYtmWatchtime,
  type YtmPlaybackSession,
} from "@/lib/desktop/tauri-bridge";
import type { PlayerTrack } from "@/types/player";

export const PLAYBACK_START_THRESHOLD_SEC = 3;
export const WATCHTIME_HEARTBEAT_SEC = 30;
export const MIN_PAUSE_FLUSH_ELAPSED_SEC = 2;

export interface YtmTrackerDeps {
  reportStart: (
    videoId: string,
    playlistId?: string | null,
  ) => Promise<YtmPlaybackSession | null>;
  reportWatchtime: (params: {
    watchtimeUrl: string;
    cpn: string;
    startSec: number;
    currentSec: number;
    isFinal: boolean;
  }) => Promise<boolean>;
  onPlaybackStarted?: (track: PlayerTrack) => void;
}

interface ActiveTrackSession {
  track: PlayerTrack;
  videoId: string;
  playedSec: number;
  secSinceWatchtime: number;
  startPositionSec: number;
  lastPositionSec: number;
  startRequested: boolean;
  session: YtmPlaybackSession | null;
  wasPlaying: boolean;
}

const DEFAULT_DEPS: YtmTrackerDeps = {
  reportStart: reportYtmPlaybackStart,
  reportWatchtime: reportYtmWatchtime,
};

/**
 * Tracks active YouTube Music playback ONLY while the user is authenticated
 * in the desktop app, sending playback-start and watchtime heartbeats cleanly
 * after >= 3s of real playback while leaving unauthenticated mode untouched.
 */
export class YtmPlaybackSessionTracker {
  private readonly deps: YtmTrackerDeps;
  private active: ActiveTrackSession | null = null;
  private generation = 0;

  constructor(deps: Partial<YtmTrackerDeps> = {}) {
    this.deps = { ...DEFAULT_DEPS, ...deps };
  }

  private flushWatchtime(entry: ActiveTrackSession, isFinal: boolean): void {
    const sess = entry.session;
    if (!sess?.watchtimeUrl || !sess.cpn) return;
    if (!isFinal && entry.secSinceWatchtime < MIN_PAUSE_FLUSH_ELAPSED_SEC) return;

    const currentSec = Math.max(
      entry.startPositionSec,
      entry.lastPositionSec,
      entry.startPositionSec + entry.playedSec,
    );
    entry.secSinceWatchtime = 0;

    void this.deps
      .reportWatchtime({
        watchtimeUrl: sess.watchtimeUrl,
        cpn: sess.cpn,
        startSec: entry.startPositionSec,
        currentSec,
        isFinal,
      })
      .catch(() => {
        // Ignore transient network failures so audio playback is never disrupted
      });
  }

  public sync(input: {
    authenticated: boolean;
    track: PlayerTrack | null;
    isPlaying: boolean;
    currentTimeSec: number;
  }): void {
    const eligibleVideoId =
      input.authenticated &&
      input.track?.audioSourceType === "youtube_embed" &&
      input.track.externalVideoId
        ? input.track.externalVideoId.trim()
        : null;

    if (!input.authenticated || !input.track || !eligibleVideoId) {
      if (this.active) {
        this.flushWatchtime(this.active, true);
        this.active = null;
        this.generation += 1;
      }
      return;
    }

    const pos = Number.isFinite(input.currentTimeSec)
      ? Math.max(0, input.currentTimeSec)
      : 0;

    if (
      !this.active ||
      this.active.track.id !== input.track.id ||
      this.active.videoId !== eligibleVideoId
    ) {
      if (this.active) {
        this.flushWatchtime(this.active, true);
      }
      this.generation += 1;
      this.active = {
        track: input.track,
        videoId: eligibleVideoId,
        playedSec: 0,
        secSinceWatchtime: 0,
        startPositionSec: pos,
        lastPositionSec: pos,
        startRequested: false,
        session: null,
        wasPlaying: input.isPlaying,
      };
      return;
    }

    this.active.lastPositionSec = Math.max(this.active.lastPositionSec, pos);

    // Flush intermediate watchtime when user pauses mid-track
    if (this.active.wasPlaying && !input.isPlaying) {
      this.flushWatchtime(this.active, false);
    }
    this.active.wasPlaying = input.isPlaying;
  }

  public tick(elapsedSec: number, currentTimeSec: number): void {
    const entry = this.active;
    if (!entry || elapsedSec <= 0) return;

    const pos = Number.isFinite(currentTimeSec)
      ? Math.max(0, currentTimeSec)
      : entry.lastPositionSec;
    entry.playedSec += elapsedSec;
    entry.secSinceWatchtime += elapsedSec;
    entry.lastPositionSec = Math.max(entry.lastPositionSec, pos);

    if (
      !entry.startRequested &&
      entry.playedSec >= PLAYBACK_START_THRESHOLD_SEC
    ) {
      entry.startRequested = true;
      const expectedGen = this.generation;
      const trackSnapshot = entry.track;
      void this.deps
        .reportStart(entry.videoId)
        .then((session) => {
          if (expectedGen !== this.generation || !this.active) return;
          this.active.session = session;
          this.active.secSinceWatchtime = 0;
          if (session?.playbackReported) {
            this.deps.onPlaybackStarted?.(trackSnapshot);
          }
        })
        .catch(() => {
          // Non-fatal: keep audio playback smooth
        });
      return;
    }

    if (
      entry.session?.watchtimeUrl &&
      entry.secSinceWatchtime >= WATCHTIME_HEARTBEAT_SEC
    ) {
      this.flushWatchtime(entry, false);
    }
  }

  public dispose(): void {
    if (this.active) {
      this.flushWatchtime(this.active, true);
      this.active = null;
      this.generation += 1;
    }
  }
}
