import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import type { PlayerTrack, SyncedLyricWord } from "@/types/player";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

export interface HotkeyBindings {
  playPause: string;
  nextTrack: string;
  prevTrack: string;
  toggleWidget: string;
  toggleMiniLyrics: string;
}

export const DEFAULT_HOTKEYS: HotkeyBindings = {
  playPause: "Ctrl+Alt+Space",
  nextTrack: "Ctrl+Alt+Right",
  prevTrack: "Ctrl+Alt+Left",
  toggleWidget: "Ctrl+Alt+W",
  toggleMiniLyrics: "Ctrl+Alt+L",
};

export interface PlaybackSyncPayload {
  track: {
    id: string;
    title: string;
    artistName: string;
    coverUrl: string | null;
    durationSec: number;
  } | null;
  status: string;
  currentTimeSec: number;
  durationSec: number;
  isLiked: boolean;
  activeLyricLine: string | null;
  nextLyricLine: string | null;
  activeLyricStartMs?: number | null;
  activeLyricEndMs?: number | null;
  activeLyricWords?: SyncedLyricWord[] | null;
  activeLyricOffsetSec?: number;
  karaokeEnabled?: boolean;
  reduceMotion?: boolean;
  repeatMode?: "off" | "all" | "one";
  shuffle?: boolean;
  theme?: "dark" | "light";
  miniLyricsFontSize?: number;
  miniLyricsOpacity?: number;
}

export interface RemoteCommandPayload {
  action:
    | "play"
    | "pause"
    | "stop"
    | "toggle_play"
    | "next"
    | "prev"
    | "previous"
    | "seek"
    | "toggle_like"
    | "cycle_repeat"
    | "toggle_shuffle"
    | "toggle_mini_lyrics"
    | "volume_up"
    | "volume_down"
    | "toggle_mute";
  value?: number;
}

export interface YtmAccountStatus {
  authenticated: boolean;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  channelHandle: string | null;
}

export interface YtmTrackItem {
  videoId: string;
  title: string;
  artistName: string;
  albumTitle: string | null;
  durationSec: number;
  coverUrl: string | null;
  releaseYear?: string | null;
  releaseDate?: string | null;
  playCount?: number | null;
  playCountText?: string | null;
}

export interface YtmSearchPage {
  tracks: YtmTrackItem[];
  continuation: string | null;
}

export interface YtmPlaylistSummary {
  playlistId: string;
  title: string;
  subtitle: string | null;
  coverUrl: string | null;
  trackCount: number | null;
}

export interface YtmHomeSection {
  title: string;
  tracks: YtmTrackItem[];
}

export function ytmItemToPlayerTrack(item: YtmTrackItem): PlayerTrack {
  return {
    id: `ytm-${item.videoId}`,
    slug: `ytm-${item.videoId}`,
    title: item.title,
    artistId: `ytm-artist-${item.artistName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    artistName: item.artistName || "YouTube Music",
    artistBio: null,
    albumId: null,
    albumTitle: item.albumTitle,
    releaseYear: item.releaseYear ?? null,
    releaseDate: item.releaseDate ?? null,
    playCount:
      typeof item.playCount === "number" &&
      Number.isFinite(item.playCount) &&
      item.playCount >= 0
        ? item.playCount
        : null,
    playCountText: item.playCountText ?? null,
    durationSec: item.durationSec > 0 ? item.durationSec : 210,
    coverUrl:
      upgradeArtworkUrl(item.coverUrl) ||
      `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "licensed",
    licenseAttribution: "YouTube Music",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: item.videoId,
    externalId: item.videoId,
    isDownloadable: false,
    mood: null,
    bpm: null,
  };
}

export async function safeInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    console.warn(`[Tauri invoke failed] ${cmd}:`, err);
    return null;
  }
}

export async function emitPlaybackSync(
  payload: PlaybackSyncPayload,
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await emit("mussy:playback-sync", payload);
  } catch {
    // ignore
  }
}

export async function emitRemoteCommand(
  payload: RemoteCommandPayload,
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await emit("mussy:remote-command", payload);
  } catch {
    // ignore
  }
}

export type DesktopWidgetStyle = "poster" | "cinema" | "lyrics" | "pill";

export const WIDGET_STYLE_STORAGE_KEY = "mussy:widget-style:v1";

export function normalizeDesktopWidgetStyle(
  raw: string | null | undefined,
): DesktopWidgetStyle {
  switch (raw) {
    case "poster":
      return "poster";
    case "cinema":
    case "card":
    case "cassette":
      return "cinema";
    case "lyrics":
    case "vinyl":
      return "lyrics";
    case "pill":
    case "compact":
      return "pill";
    default:
      return "poster";
  }
}

export async function emitWidgetStyleChanged(
  style: DesktopWidgetStyle,
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await emit("mussy:widget-style-changed", style);
  } catch {
    // ignore
  }
}

export async function emitRequestSync(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await emit("mussy:request-sync", {});
  } catch {
    // ignore
  }
}

export async function listenEvent<T>(
  eventName: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<T>(eventName, (event) => handler(event.payload));
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().toggleMaximize();
}

export async function closeOrHideWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close();
}

export async function startWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().startDragging();
}

export async function toggleWidgetWindow(): Promise<boolean> {
  const res = await safeInvoke<boolean>("toggle_widget_window");
  return res ?? false;
}

export async function focusMainWindow(): Promise<void> {
  await safeInvoke("focus_main_window");
}

export async function resizeWidgetWindow(
  width: number,
  height: number,
): Promise<void> {
  await safeInvoke("resize_widget_window", { width, height });
}

export async function toggleMiniLyricsWindow(): Promise<boolean> {
  const res = await safeInvoke<boolean>("toggle_mini_lyrics_window");
  return res ?? false;
}

export async function setWindowAlwaysOnTop(
  label: string,
  value: boolean,
): Promise<void> {
  await safeInvoke("set_window_always_on_top", { label, value });
}

export async function setWindowIgnoreCursor(
  label: string,
  ignore: boolean,
): Promise<void> {
  await safeInvoke("set_window_ignore_cursor", { label, ignore });
}

export async function updateTrayTooltip(title: string): Promise<void> {
  await safeInvoke("update_tray_tooltip", { title });
}

export async function registerDesktopHotkeys(
  bindings: HotkeyBindings,
): Promise<void> {
  await safeInvoke("register_desktop_hotkeys", { bindings });
}

export interface NativeMediaPayload {
  title: string;
  artist: string;
  album: string | null;
  coverUrl: string | null;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  discordEnabled: boolean;
}

export async function updateNativeMediaState(
  payload: NativeMediaPayload,
): Promise<void> {
  await safeInvoke("update_native_media_state", { payload });
}

export async function clearNativeMediaState(): Promise<void> {
  await safeInvoke("clear_native_media_state");
}

export async function fetchYtmRadio(
  videoId: string,
  limit = 15,
): Promise<PlayerTrack[]> {
  const items = await safeInvoke<YtmTrackItem[]>("ytm_get_radio", {
    videoId,
    limit,
  });
  return Array.isArray(items) ? items.map(ytmItemToPlayerTrack) : [];
}

export interface LocalAudioTrackItem {
  id: string;
  filePath: string;
  streamUrl: string;
  title: string;
  artistName: string;
  albumTitle: string | null;
  durationSec: number;
  coverUrl: string | null;
  format: string;
}

export function localAudioItemToPlayerTrack(
  item: LocalAudioTrackItem,
): PlayerTrack {
  return {
    id: item.id,
    slug: item.id,
    title: item.title,
    artistId: `local-artist-${item.artistName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    artistName: item.artistName || "Nhạc trong máy",
    artistBio: null,
    albumId: null,
    albumTitle: item.albumTitle,
    durationSec: item.durationSec > 0 ? item.durationSec : 180,
    coverUrl: item.coverUrl,
    audioSourceType: "external_licensed",
    sourceProvider: "local",
    licenseType: "licensed",
    licenseAttribution: `${item.format} · Local`,
    audioPath: null,
    externalStreamUrl: item.streamUrl,
    externalVideoId: null,
    externalId: item.filePath,
    isDownloadable: false,
    mood: null,
    bpm: null,
  };
}

export async function pickLocalMusicFolder(): Promise<string | null> {
  return safeInvoke<string | null>("pick_local_music_folder");
}

export async function registerLocalMusicFolders(
  folders: string[],
): Promise<void> {
  if (!folders.length) return;
  await safeInvoke("register_local_music_folders", { folders });
}

export async function scanLocalMusicFolder(
  folderPath: string,
): Promise<LocalAudioTrackItem[]> {
  const items = await safeInvoke<LocalAudioTrackItem[]>(
    "scan_local_music_folder",
    { folderPath },
  );
  return Array.isArray(items) ? items : [];
}

export interface LyricsCandidateItem {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  durationSec: number;
  format: "lrc" | "plain";
  content: string;
  preview: string;
  source: string;
  hasWordTiming?: boolean;
}

export async function searchLyricsCandidates(
  title: string,
  artist: string,
  durationSec?: number | null,
): Promise<LyricsCandidateItem[]> {
  const items = await safeInvoke<LyricsCandidateItem[]>(
    "search_lyrics_candidates",
    {
      title,
      artist,
      durationSec: durationSec && durationSec > 0 ? Math.round(durationSec) : null,
    },
  );
  return Array.isArray(items) ? items : [];
}

export interface YtmPlaybackSession {
  videoId: string;
  cpn: string;
  watchtimeUrl: string | null;
  playbackReported: boolean;
}

export async function reportYtmPlaybackStart(
  videoId: string,
  playlistId?: string | null,
): Promise<YtmPlaybackSession | null> {
  const cleanId = videoId.trim();
  if (!cleanId) return null;
  return safeInvoke<YtmPlaybackSession | null>("ytm_report_playback_start", {
    videoId: cleanId,
    playlistId: playlistId?.trim() || null,
  });
}

export async function reportYtmWatchtime(params: {
  watchtimeUrl: string;
  cpn: string;
  startSec: number;
  currentSec: number;
  isFinal: boolean;
}): Promise<boolean> {
  if (!params.watchtimeUrl || !params.cpn) return false;
  const ok = await safeInvoke<boolean>("ytm_report_watchtime", {
    watchtimeUrl: params.watchtimeUrl,
    cpn: params.cpn,
    startSec: params.startSec,
    currentSec: params.currentSec,
    isFinal: params.isFinal,
  });
  return ok ?? false;
}

export interface LanSyncServerStatus {
  running: boolean;
  localIp: string;
  port: number;
  pin: string;
  shareUrl: string;
  syncEndpointUrl: string;
  deviceId?: string;
  deviceName?: string;
  lastEventMessage: string | null;
}

export interface DiscoveredLanPeer {
  deviceId: string;
  deviceName: string;
  platform: string;
  ip: string;
  port: number;
}

export interface PairedLanPeer {
  deviceId: string;
  deviceName: string;
  platform: string;
  ip: string;
  port: number;
  pin: string;
  connectedAtMs: number;
}

export interface LanConnectState {
  server: LanSyncServerStatus;
  pairedPeer: PairedLanPeer | null;
}

export interface LanPlaybackTrackPayload {
  id: string;
  videoId: string;
  title: string;
  artistName: string;
  albumTitle?: string | null;
  coverUrl?: string | null;
  durationSec: number;
}

export interface LanPlaybackSyncPayload {
  eventId: string;
  originDeviceId: string;
  originName: string;
  sentAtMs: number;
  action: "handoff" | "sync" | "pause" | "resume" | "seek";
  track: LanPlaybackTrackPayload | null;
  queue: LanPlaybackTrackPayload[];
  queueIndex: number;
  positionMs: number;
  isPlaying: boolean;
  autoPlay: boolean;
}

export interface LanPairResult {
  pairedPeer: PairedLanPeer;
  remotePlayback: LanPlaybackSyncPayload | null;
}

export async function startLanSyncServer(
  bundleJson: string,
): Promise<LanSyncServerStatus> {
  if (!isTauriRuntime()) {
    throw new Error("Wi-Fi LAN Sync yêu cầu ứng dụng Mussy Desktop.");
  }
  return invoke<LanSyncServerStatus>("lan_sync_start", { bundleJson });
}

export async function stopLanSyncServer(): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("lan_sync_stop");
}

export async function getLanSyncStatus(): Promise<LanSyncServerStatus | null> {
  return safeInvoke<LanSyncServerStatus>("lan_sync_status");
}

export async function getLanConnectState(): Promise<LanConnectState | null> {
  return safeInvoke<LanConnectState>("lan_sync_get_connect_state");
}

export async function updateLanSyncSnapshot(bundleJson: string): Promise<void> {
  await safeInvoke("lan_sync_update_snapshot", { bundleJson });
}

export async function updateLanPlaybackSnapshot(
  playbackJson: string | null,
): Promise<void> {
  await safeInvoke("lan_sync_update_playback_snapshot", { playbackJson });
}

export async function discoverLanPeers(): Promise<DiscoveredLanPeer[]> {
  const res = await safeInvoke<DiscoveredLanPeer[]>("lan_sync_discover_peers");
  return Array.isArray(res) ? res : [];
}

export async function pairLanByPin(params: {
  pin: string;
  hostOrUrl?: string | null;
  bundleJson: string;
  playbackJson?: string | null;
}): Promise<LanPairResult> {
  if (!isTauriRuntime()) {
    throw new Error("Kết nối LAN yêu cầu ứng dụng Mussy Desktop.");
  }
  return invoke<LanPairResult>("lan_sync_pair_by_pin", {
    pin: params.pin,
    hostOrUrl: params.hostOrUrl ?? null,
    bundleJson: params.bundleJson,
    playbackJson: params.playbackJson ?? null,
  });
}

export async function unpairLanPeer(): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("lan_sync_unpair");
}

export async function pushLanPlayback(playbackJson: string): Promise<boolean> {
  const ok = await safeInvoke<boolean>("lan_sync_push_playback", {
    playbackJson,
  });
  return ok ?? false;
}

export async function sendLanRemoteControl(command: string): Promise<boolean> {
  const ok = await safeInvoke<boolean>("lan_sync_send_control", { command });
  return ok ?? false;
}

export async function pullFromLanPeer(
  hostOrUrl: string,
  pin: string,
): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error("Wi-Fi LAN Sync yêu cầu ứng dụng Mussy Desktop.");
  }
  return invoke<string>("lan_sync_pull_from_peer", { hostOrUrl, pin });
}

export async function pushToLanPeer(
  hostOrUrl: string,
  pin: string,
  bundleJson: string,
): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error("Wi-Fi LAN Sync yêu cầu ứng dụng Mussy Desktop.");
  }
  return invoke<string>("lan_sync_push_to_peer", {
    hostOrUrl,
    pin,
    bundleJson,
  });
}

export async function exportSyncBundleFileNative(
  jsonContent: string,
  defaultName = "mussy-backup.mussy-sync.json",
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string | null>("export_sync_bundle_file", {
    jsonContent,
    defaultName,
  });
}

export async function importSyncBundleFileNative(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string | null>("import_sync_bundle_file");
}
