import { create } from "zustand";
import {
  pushLanPlayback,
  sendLanRemoteControl,
  type DiscoveredLanPeer,
  type LanPlaybackSyncPayload,
  type LanPlaybackTrackPayload,
  type LanSyncServerStatus,
  type PairedLanPeer,
} from "@/lib/desktop/tauri-bridge";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

export const EMPTY_LAN_SERVER_STATUS: LanSyncServerStatus = {
  running: false,
  localIp: "",
  port: 0,
  pin: "",
  shareUrl: "",
  syncEndpointUrl: "",
  deviceId: "",
  deviceName: "Mussy Windows PC",
  lastEventMessage: null,
};

let applyingRemoteUntilMs = 0;
let lastAppliedEventId = "";
let eventSeq = 1;

export function isApplyingRemoteLanPlayback(): boolean {
  return Date.now() < applyingRemoteUntilMs;
}

export function extractYoutubeVideoId(track: {
  id?: string | null;
  externalVideoId?: string | null;
  videoId?: string | null;
}): string | null {
  const direct = (track.externalVideoId ?? track.videoId ?? "").trim();
  if (/^[A-Za-z0-9_-]{6,20}$/.test(direct)) return direct;
  const rawId = (track.id ?? "").trim();
  const stripped = rawId.replace(/^(yt_|ytm-|yt-)/i, "");
  if (/^[A-Za-z0-9_-]{6,20}$/.test(stripped)) return stripped;
  return null;
}

function toLanTrackPayload(track: PlayerTrack): LanPlaybackTrackPayload | null {
  const videoId = extractYoutubeVideoId(track);
  if (!videoId) return null;
  return {
    id: `ytm-${videoId}`,
    videoId,
    title: track.title,
    artistName: track.artistName,
    albumTitle: track.albumTitle ?? null,
    coverUrl: track.coverUrl ?? null,
    durationSec: Math.max(0, Math.round(track.durationSec || 0)),
  };
}

function fromLanTrackPayload(item: LanPlaybackTrackPayload): PlayerTrack | null {
  const videoId = extractYoutubeVideoId(item);
  if (!videoId) return null;
  const normalizedId = `yt_${videoId}`;
  const coverUrl =
    item.coverUrl?.trim() ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return {
    id: normalizedId,
    slug: normalizedId,
    title: item.title?.trim() || "Unknown Track",
    artistId: `ytm_artist_${(item.artistName || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    artistName: item.artistName?.trim() || "YouTube Music",
    albumId: null,
    albumTitle: item.albumTitle ?? null,
    durationSec: Math.max(0, Math.round(item.durationSec || 0)),
    coverUrl,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    externalVideoId: videoId,
    externalStreamUrl: null,
    audioPath: null,
    licenseType: "youtube_official",
    licenseAttribution: "YouTube Music · Mussy Connect",
    isDownloadable: false,
  };
}

export function buildDesktopPlaybackPayload(
  action: LanPlaybackSyncPayload["action"] = "sync",
): LanPlaybackSyncPayload | null {
  const player = usePlayerStore.getState();
  const progress = usePlaybackProgressStore.getState();
  const server = useLanConnectStore.getState().serverStatus;
  const current = player.currentTrack;
  if (!current) return null;

  const currentLan = toLanTrackPayload(current);
  if (!currentLan) return null;

  // Window up to 35 queue tracks centered around current track to keep payload tiny (<12KB)
  const rawQueue = player.queue.length > 0 ? player.queue : [current];
  const rawIdx = Math.max(
    0,
    player.queueIndex >= 0 && player.queueIndex < rawQueue.length
      ? player.queueIndex
      : rawQueue.findIndex((t) => t.id === current.id),
  );
  const start = Math.max(0, rawIdx - 10);
  const end = Math.min(rawQueue.length, start + 35);
  const lanQueue: LanPlaybackTrackPayload[] = [];
  let mappedIndex = 0;

  for (let i = start; i < end; i += 1) {
    const t = rawQueue[i];
    if (!t) continue;
    const mapped = toLanTrackPayload(t);
    if (!mapped) continue;
    if (i === rawIdx || t.id === current.id) {
      mappedIndex = lanQueue.length;
    }
    lanQueue.push(mapped);
  }
  if (lanQueue.length === 0) {
    lanQueue.push(currentLan);
    mappedIndex = 0;
  }

  const isPlaying =
    player.status === "playing" ||
    player.status === "loading" ||
    player.status === "buffering";
  const posSec =
    progress.trackId === current.id && Number.isFinite(progress.currentTimeSec)
      ? Math.max(0, progress.currentTimeSec)
      : 0;

  return {
    eventId: `pc-${Date.now()}-${eventSeq++}`,
    originDeviceId: server.deviceId || "mussy-pc",
    originName: server.deviceName || "Mussy Windows PC",
    sentAtMs: Date.now(),
    action,
    track: currentLan,
    queue: lanQueue,
    queueIndex: mappedIndex,
    positionMs: Math.round(posSec * 1000),
    isPlaying,
    autoPlay: isPlaying,
  };
}

export interface IncomingPlaybackApplyResult {
  applied: boolean;
  trackTitle?: string;
  originName?: string;
  action?: LanPlaybackSyncPayload["action"];
  shouldPausePeer?: boolean;
}

export function applyIncomingLanPlayback(
  payload: LanPlaybackSyncPayload,
  options?: { forceApply?: boolean },
): IncomingPlaybackApplyResult {
  const store = useLanConnectStore.getState();
  if (!options?.forceApply && !store.liveFollowEnabled) {
    return { applied: false };
  }
  if (
    payload.originDeviceId &&
    store.serverStatus.deviceId &&
    payload.originDeviceId === store.serverStatus.deviceId
  ) {
    return { applied: false };
  }
  if (payload.eventId && payload.eventId === lastAppliedEventId) {
    return { applied: false };
  }
  if (payload.eventId) {
    lastAppliedEventId = payload.eventId;
  }

  const player = usePlayerStore.getState();
  const progress = usePlaybackProgressStore.getState();

  const incomingTrack = payload.track ? fromLanTrackPayload(payload.track) : null;
  if (!incomingTrack) {
    if (payload.action === "pause" && player.status === "playing") {
      applyingRemoteUntilMs = Date.now() + 2000;
      player.togglePlayPause();
      return { applied: true, originName: payload.originName, action: "pause" };
    }
    return { applied: false };
  }

  const latencyMs = payload.isPlaying
    ? Math.max(0, Math.min(2000, Date.now() - (payload.sentAtMs || Date.now())))
    : 0;
  const compensatedSec = Math.max(0, (payload.positionMs + latencyMs) / 1000);

  const normalizedQueue = payload.queue
    .map(fromLanTrackPayload)
    .filter((t): t is PlayerTrack => t !== null);
  const effectiveQueue =
    normalizedQueue.length > 0 ? normalizedQueue : [incomingTrack];
  const safeIdx = Math.max(
    0,
    Math.min(
      effectiveQueue.length - 1,
      effectiveQueue.findIndex(
        (t) => t.externalVideoId === incomingTrack.externalVideoId,
      ) >= 0
        ? effectiveQueue.findIndex(
            (t) => t.externalVideoId === incomingTrack.externalVideoId,
          )
        : payload.queueIndex,
    ),
  );

  const currentVideoId = player.currentTrack
    ? extractYoutubeVideoId(player.currentTrack)
    : null;
  const isSameTrack =
    currentVideoId !== null && currentVideoId === incomingTrack.externalVideoId;

  // Guard against echoing this remote update right back to the phone
  applyingRemoteUntilMs = Date.now() + 2600;

  if (!isSameTrack) {
    const targetTrack = effectiveQueue[safeIdx] ?? incomingTrack;
    player.playTrack(targetTrack, effectiveQueue, safeIdx);
    if (compensatedSec > 1.2) {
      player.requestSeek(compensatedSec, { fade: false });
    }
    if (!payload.isPlaying && !payload.autoPlay) {
      // Keep track queued & seeked cleanly in paused state if remote was paused
      window.setTimeout(() => {
        const latest = usePlayerStore.getState();
        if (
          latest.currentTrack?.id === targetTrack.id &&
          (latest.status === "playing" || latest.status === "loading")
        ) {
          applyingRemoteUntilMs = Date.now() + 1500;
          latest.setStatus("paused");
        }
      }, 120);
    }
  } else {
    const drift = Math.abs((progress.currentTimeSec || 0) - compensatedSec);
    if (drift > 2.5 || payload.action === "seek" || payload.action === "handoff") {
      player.requestSeek(compensatedSec, { fade: false });
    }
    const localPlaying =
      player.status === "playing" ||
      player.status === "loading" ||
      player.status === "buffering";
    if (payload.isPlaying && !localPlaying) {
      player.togglePlayPause();
    } else if (!payload.isPlaying && localPlaying && payload.action === "pause") {
      player.togglePlayPause();
    }
  }

  useLanConnectStore.setState({
    lastRemoteTrackTitle: incomingTrack.title,
  });

  const shouldPausePeer =
    Boolean(payload.isPlaying) &&
    (payload.action === "handoff" || store.autoPausePeerOnReceive);

  return {
    applied: true,
    trackTitle: incomingTrack.title,
    originName: payload.originName,
    action: payload.action,
    shouldPausePeer,
  };
}

export interface LanConnectStoreState {
  modalOpen: boolean;
  serverStatus: LanSyncServerStatus;
  pairedPeer: PairedLanPeer | null;
  discoveredPeers: DiscoveredLanPeer[];
  liveFollowEnabled: boolean;
  autoPausePeerOnReceive: boolean;
  lastRemoteTrackTitle: string | null;

  openModal: () => void;
  closeModal: () => void;
  setServerStatus: (status: LanSyncServerStatus) => void;
  setPairedPeer: (peer: PairedLanPeer | null) => void;
  setDiscoveredPeers: (peers: DiscoveredLanPeer[]) => void;
  setLiveFollowEnabled: (enabled: boolean) => void;
  setAutoPausePeerOnReceive: (enabled: boolean) => void;
  handoffPlaybackToPeer: (pauseLocal?: boolean) => Promise<boolean>;
}

export const useLanConnectStore = create<LanConnectStoreState>((set, get) => ({
  modalOpen: false,
  serverStatus: EMPTY_LAN_SERVER_STATUS,
  pairedPeer: null,
  discoveredPeers: [],
  liveFollowEnabled: true,
  autoPausePeerOnReceive: true,
  lastRemoteTrackTitle: null,

  openModal: () => set({ modalOpen: true }),
  closeModal: () => set({ modalOpen: false }),
  setServerStatus: (serverStatus) => set({ serverStatus }),
  setPairedPeer: (pairedPeer) => set({ pairedPeer }),
  setDiscoveredPeers: (discoveredPeers) => set({ discoveredPeers }),
  setLiveFollowEnabled: (liveFollowEnabled) => set({ liveFollowEnabled }),
  setAutoPausePeerOnReceive: (autoPausePeerOnReceive) =>
    set({ autoPausePeerOnReceive }),

  handoffPlaybackToPeer: async (pauseLocal = true) => {
    const peer = get().pairedPeer;
    if (!peer) return false;
    const payload = buildDesktopPlaybackPayload("handoff");
    if (!payload) return false;
    payload.isPlaying = true;
    payload.autoPlay = true;

    const ok = await pushLanPlayback(JSON.stringify(payload));
    if (ok && pauseLocal) {
      const player = usePlayerStore.getState();
      if (
        player.status === "playing" ||
        player.status === "loading" ||
        player.status === "buffering"
      ) {
        applyingRemoteUntilMs = Date.now() + 2200;
        player.togglePlayPause();
      }
    }
    return ok;
  },
}));

export async function acknowledgePeerPauseIfNeeded(shouldPausePeer?: boolean) {
  if (!shouldPausePeer) return;
  if (!useLanConnectStore.getState().pairedPeer) return;
  await sendLanRemoteControl("pause").catch(() => {});
}

export function resetLanConnectGuardsForTests(): void {
  applyingRemoteUntilMs = 0;
  lastAppliedEventId = "";
}
