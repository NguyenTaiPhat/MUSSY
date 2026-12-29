import type {
  ResolvedAudioStream,
  SponsorBlockSegment,
} from "@/lib/desktop/audio-stream-bridge";
import {
  isTauriRuntime,
  listenEvent,
  safeInvoke,
} from "@/lib/desktop/tauri-bridge";
import type { AudioDspSettings } from "@/stores/audio-dsp-store";
import type { PlayerTrack } from "@/types/player";

export interface NativeTrackMeta {
  id: string;
  title: string;
  artistName: string;
  albumTitle: string | null;
  coverUrl: string | null;
  durationSec: number;
  audioSourceType: string;
  sourceProvider: string;
  externalVideoId: string | null;
  externalStreamUrl: string | null;
  audioPath: string | null;
}

export interface NativePlayRequest {
  track: NativeTrackMeta;
  initialPositionSec?: number;
  quality?: string;
  resolvedProxyUrl?: string | null;
  forceRefresh?: boolean;
  useCrossfade?: boolean;
  queueIndex?: number | null;
}

export interface NativePlayResult {
  ok: boolean;
  fallbackReason: string | null;
  streamInfo: ResolvedAudioStream | null;
  durationSec: number;
  loadSeq?: number;
}

export interface NativeQueueSyncPayload {
  queue: NativeTrackMeta[];
  queueIndex: number;
  repeatMode: string;
  shuffle: boolean;
  shuffledOrder: number[];
  crossfadeSeconds: number;
  gaplessEnabled: boolean;
  audioQuality: string;
  sponsorBlockEnabled: boolean;
  sponsorBlockCategories: string[];
  discordEnabled: boolean;
  sleepAfterTrack?: boolean;
  sleepTimerEndsAt?: number | null;
}

export interface NativeAudioEventPayload {
  active: boolean;
  trackId: string | null;
  queueIndex?: number | null;
  status: string;
  positionSec: number;
  durationSec: number;
  bufferedSec: number;
  streamInfo: ResolvedAudioStream | null;
  sponsorSegments: SponsorBlockSegment[];
  lastSkippedSponsor: string | null;
  isResync: boolean;
  trackChanged: boolean;
  loadSeq?: number;
  pendingTrackId?: string | null;
  transitionReason?: string | null;
  sleepTimerTriggered?: boolean;
}

export interface NativeFallbackTrackEvent {
  trackId: string;
  queueIndex: number;
  reason: string;
}

export function toNativeTrackMeta(track: PlayerTrack): NativeTrackMeta {
  return {
    id: track.id,
    title: track.title,
    artistName: track.artistName,
    albumTitle: track.albumTitle ?? null,
    coverUrl: track.coverUrl ?? null,
    durationSec: Number.isFinite(track.durationSec) ? track.durationSec : 0,
    audioSourceType: track.audioSourceType,
    sourceProvider: track.sourceProvider,
    externalVideoId: track.externalVideoId ?? null,
    externalStreamUrl: track.externalStreamUrl ?? null,
    audioPath: track.audioPath ?? null,
  };
}

export async function nativeAudioPlayTrack(
  request: NativePlayRequest,
): Promise<NativePlayResult | null> {
  if (!isTauriRuntime()) return null;
  return safeInvoke<NativePlayResult>("native_audio_play_track", { request });
}

export async function nativeAudioPause(): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_pause");
}

export async function nativeAudioResume(): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_resume");
}

export async function nativeAudioStop(): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_stop");
}

export async function nativeAudioSeek(positionSec: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_seek", { positionSec });
}

export async function nativeAudioSetVolume(
  volume: number,
  isMuted: boolean,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_set_volume", { volume, isMuted });
}

export async function nativeAudioSetDsp(
  settings: AudioDspSettings,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_set_dsp", {
    settings: {
      eqEnabled: settings.eqEnabled,
      preampDb: settings.preampDb,
      bands: settings.bands,
      spatialEnabled: settings.spatialEnabled,
      spatialWidth: settings.spatialWidth,
      balance: settings.balance,
      loudnessEnabled: settings.loudnessEnabled,
      softFadeEnabled: settings.softFadeEnabled,
      eightDEnabled: settings.eightDEnabled,
      eightDDirection: settings.eightDDirection,
      eightDPeriodSec: settings.eightDPeriodSec,
      reverbEnabled: settings.reverbEnabled,
      reverbPreset: settings.reverbPreset,
      reverbMix: settings.reverbMix,
      delayEnabled: settings.delayEnabled,
      delayTimeMs: settings.delayTimeMs,
      delayFeedback: settings.delayFeedback,
      delayMix: settings.delayMix,
    },
  });
}

export async function nativeAudioSyncQueue(
  payload: NativeQueueSyncPayload,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await safeInvoke("native_audio_sync_queue", { payload });
}

export async function nativeAudioGetState(): Promise<NativeAudioEventPayload | null> {
  if (!isTauriRuntime()) return null;
  return safeInvoke<NativeAudioEventPayload>("native_audio_get_state");
}

const activeWebviewMediaSources = new Set<"html5" | "iframe">();
let lastReportedWebviewMediaActive: boolean | null = null;

export async function setWebviewMediaActive(active: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  lastReportedWebviewMediaActive = active;
  await safeInvoke("set_webview_media_active", { active });
}

export async function setWebviewMediaSourceActive(
  source: "html5" | "iframe",
  active: boolean,
): Promise<void> {
  if (active) {
    activeWebviewMediaSources.add(source);
  } else {
    activeWebviewMediaSources.delete(source);
  }
  const anyActive = activeWebviewMediaSources.size > 0;
  if (lastReportedWebviewMediaActive === anyActive) {
    return;
  }
  await setWebviewMediaActive(anyActive);
}

export function resetWebviewMediaSourcesForTests(): void {
  activeWebviewMediaSources.clear();
  lastReportedWebviewMediaActive = null;
}

export async function listenNativeAudioState(
  handler: (payload: NativeAudioEventPayload) => void,
): Promise<() => void> {
  return listenEvent<NativeAudioEventPayload>(
    "mussy:native-audio-state",
    handler,
  );
}

export async function listenNativeFallbackTrack(
  handler: (payload: NativeFallbackTrackEvent) => void,
): Promise<() => void> {
  return listenEvent<NativeFallbackTrackEvent>(
    "mussy:native-fallback-track",
    handler,
  );
}
