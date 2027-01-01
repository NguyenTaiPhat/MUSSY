import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import type { ResolvedAudioStream, StreamAudioQuality } from "@/lib/desktop/audio-stream-bridge";

const WAA_REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const DESKTOP_RELAY_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";
const RELAY_HOSTS = new Set([
  "jnn-pa.googleapis.com",
  "www.youtube.com",
  "music.youtube.com",
  "youtubei.googleapis.com",
  "www.gstatic.com",
]);
const NO_BODY_STATUSES = new Set([101, 204, 205, 304]);

interface HttpRelayResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  bodyBase64: string;
}

interface MinterHandle {
  mint: (contentBinding: string) => Promise<string>;
  expiresAtMs: number;
}

interface InnertubeHandle {
  session: {
    player: unknown;
    context?: {
      client?: {
        visitorData?: string;
      };
    };
    po_token?: string;
  };
  getBasicInfo: (
    videoId: string,
    options?: { client?: string; po_token?: string },
  ) => Promise<{
    basic_info?: { duration?: number };
    streaming_data?: {
      adaptive_formats?: Array<AdaptiveAudioFormat>;
    };
  }>;
}

interface AdaptiveAudioFormat {
  itag?: number;
  mime_type?: string;
  bitrate?: number;
  average_bitrate?: number;
  content_length?: number | string;
  approx_duration_ms?: number | string;
  has_audio?: boolean;
  has_video?: boolean;
  decipher: (player: unknown) => Promise<string>;
}

let cachedMinterPromise: Promise<MinterHandle> | null = null;
let cachedMinterExpiresAtMs = 0;
let cachedInnertubePromise: Promise<InnertubeHandle> | null = null;
let warmUpPromise: Promise<void> | null = null;
const inFlightResolves = new Map<string, Promise<ResolvedAudioStream | null>>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  if (!base64) return new Uint8Array(new ArrayBuffer(0));
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function extractRequestBodyBase64(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<string | undefined> {
  const rawBody = init?.body;
  if (typeof rawBody === "string") {
    return bytesToBase64(new TextEncoder().encode(rawBody));
  }
  if (rawBody instanceof ArrayBuffer) {
    return bytesToBase64(new Uint8Array(rawBody));
  }
  if (ArrayBuffer.isView(rawBody)) {
    return bytesToBase64(
      new Uint8Array(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength),
    );
  }
  if (rawBody instanceof URLSearchParams) {
    return bytesToBase64(new TextEncoder().encode(rawBody.toString()));
  }
  if (rawBody instanceof Blob) {
    return bytesToBase64(new Uint8Array(await rawBody.arrayBuffer()));
  }
  if (typeof Request !== "undefined" && input instanceof Request && input.body) {
    return bytesToBase64(new Uint8Array(await input.clone().arrayBuffer()));
  }
  return undefined;
}

function mergeHeaders(
  input: RequestInfo | URL,
  init?: RequestInit,
): Record<string, string> {
  const out: Record<string, string> = {};
  const appendFrom = (src?: HeadersInit) => {
    if (!src) return;
    if (src instanceof Headers) {
      src.forEach((v, k) => {
        out[k] = v;
      });
    } else if (Array.isArray(src)) {
      for (const [k, v] of src) {
        if (k) out[k] = v;
      }
    } else {
      for (const [k, v] of Object.entries(src)) {
        if (v !== undefined) out[k] = String(v);
      }
    }
  };
  if (typeof Request !== "undefined" && input instanceof Request) {
    appendFrom(input.headers);
  }
  appendFrom(init?.headers);
  return out;
}

async function relayFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url, globalThis.location?.href);
  } catch {
    return globalThis.fetch(input, init);
  }

  if (
    parsedUrl.protocol !== "https:" ||
    !RELAY_HOSTS.has(parsedUrl.hostname.toLowerCase())
  ) {
    return globalThis.fetch(input, init);
  }

  const method = (
    init?.method ??
    (typeof Request !== "undefined" && input instanceof Request
      ? input.method
      : "GET")
  ).toUpperCase();
  const headers = mergeHeaders(input, init);
  if (!headers["user-agent"] && !headers["User-Agent"]) {
    headers["User-Agent"] = DESKTOP_RELAY_UA;
  }
  const bodyBase64 =
    method === "POST" ? await extractRequestBodyBase64(input, init) : undefined;

  let relay: HttpRelayResponse;
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    relay = await invoke<HttpRelayResponse>("ytm_proxy_http", {
      url: parsedUrl.toString(),
      method,
      headers,
      bodyBase64,
    });
  } else {
    const resp = await globalThis.fetch("/__mussy_dev/http", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: parsedUrl.toString(),
        method,
        headers,
        bodyBase64,
      }),
    });
    if (!resp.ok) {
      throw new Error(`Dev HTTP relay error: HTTP ${resp.status}`);
    }
    relay = (await resp.json()) as HttpRelayResponse;
  }

  const respHeaders = new Headers();
  for (const [k, v] of Object.entries(relay.headers ?? {})) {
    const lower = k.toLowerCase();
    if (
      lower === "content-encoding" ||
      lower === "content-length" ||
      lower === "transfer-encoding" ||
      lower === "connection"
    ) {
      continue;
    }
    try {
      respHeaders.set(k, v);
    } catch {
      // ignore invalid/forbidden header keys in browser Headers
    }
  }

  if (NO_BODY_STATUSES.has(relay.status)) {
    return new Response(null, {
      status: relay.status,
      statusText: relay.statusText,
      headers: respHeaders,
    });
  }

  const bodyBytes = base64ToBytes(relay.bodyBase64 ?? "");
  return new Response(bodyBytes, {
    status: relay.status,
    statusText: relay.statusText,
    headers: respHeaders,
  });
}

async function ensureWebPoMinter(forceRefresh = false): Promise<MinterHandle> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedMinterPromise &&
    (cachedMinterExpiresAtMs === 0 || now < cachedMinterExpiresAtMs)
  ) {
    return cachedMinterPromise;
  }

  const promise = (async (): Promise<MinterHandle> => {
    const [{ BotGuardClient, getChallenge }, { buildURL, getHeaders }, { WebPoMinter }] =
      await Promise.all([
        import("bgutils-js/botguard"),
        import("bgutils-js/utils"),
        import("bgutils-js/webpo"),
      ]);

    const challenge = await getChallenge({
      fetchFunction: relayFetch,
      requestKey: WAA_REQUEST_KEY,
    });

    let interpreterJs =
      challenge.interpreterJavascript
        ?.privateDoNotAccessOrElseSafeScriptWrappedValue;
    if (
      !interpreterJs &&
      challenge.interpreterUrl?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue
    ) {
      const rawScriptUrl =
        challenge.interpreterUrl
          .privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
      const scriptUrl = rawScriptUrl.startsWith("http")
        ? rawScriptUrl
        : `https:${rawScriptUrl}`;
      const scriptRes = await relayFetch(scriptUrl);
      if (scriptRes.ok) {
        interpreterJs = await scriptRes.text();
      }
    }

    if (!interpreterJs) {
      throw new Error("BotGuard interpreter script unavailable");
    }

    const globalName = challenge.globalName ?? "bg";
    const bgGlobal = globalThis as Record<string, unknown>;
    if (!bgGlobal[globalName]) {
      if (typeof document !== "undefined" && document.head) {
        const scriptId = challenge.interpreterHash
          ? `mussy-bg-${challenge.interpreterHash}`
          : "";
        if (!scriptId || !document.getElementById(scriptId)) {
          const script = document.createElement("script");
          script.type = "text/javascript";
          if (scriptId) script.id = scriptId;
          script.textContent = interpreterJs;
          document.head.appendChild(script);
        }
      } else {
        (0, eval)(interpreterJs);
      }
    }

    const botGuardClient = await BotGuardClient.create({
      program: challenge.program ?? "",
      globalName,
      globalObject: globalThis,
    });

    const webPoSignalOutput: Parameters<
      typeof botGuardClient.snapshot
    >[0]["webPoSignalOutput"] = [];
    const botguardResponse = await botGuardClient.snapshot({ webPoSignalOutput });

    const itRes = await relayFetch(buildURL("GenerateIT", false), {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify([WAA_REQUEST_KEY, botguardResponse]),
    });
    if (!itRes.ok) {
      throw new Error(`Waa GenerateIT failed: HTTP ${itRes.status}`);
    }

    const [
      integrityToken,
      estimatedTtlSecs,
      mintRefreshThreshold,
      websafeFallbackToken,
    ] = (await itRes.json()) as [string, number, number, string];

    const webPoMinter = await WebPoMinter.create(
      {
        integrityToken,
        estimatedTtlSecs,
        mintRefreshThreshold,
        websafeFallbackToken,
      },
      webPoSignalOutput,
    );

    const ttlSec = Math.max(120, Math.min(Number(mintRefreshThreshold) || 3600, Number(estimatedTtlSecs) || 3600));
    const expiresAtMs = Date.now() + ttlSec * 1000;
    cachedMinterExpiresAtMs = expiresAtMs;

    return {
      mint: (contentBinding: string) =>
        webPoMinter.mintAsWebsafeString(contentBinding),
      expiresAtMs,
    };
  })();

  cachedMinterPromise = promise;
  try {
    return await promise;
  } catch (err) {
    if (cachedMinterPromise === promise) {
      cachedMinterPromise = null;
      cachedMinterExpiresAtMs = 0;
    }
    throw err;
  }
}

async function ensureInnertube(
  forceRefresh = false,
  opts?: { poToken?: string; visitorData?: string },
): Promise<InnertubeHandle> {
  if (!forceRefresh && cachedInnertubePromise) {
    return cachedInnertubePromise;
  }

  const promise = (async (): Promise<InnertubeHandle> => {
    const ytMod = await import("youtubei.js/web");
    ytMod.Platform.shim.eval = async (data: { output: string }) =>
      new Function(data.output)();

    const cache =
      typeof indexedDB !== "undefined"
        ? new ytMod.UniversalCache(true)
        : new ytMod.UniversalCache(false);

    const fetchTyped = relayFetch as unknown as Parameters<
      typeof ytMod.default.create
    >[0] extends infer O
      ? O extends { fetch?: infer F }
        ? F
        : never
      : never;

    const baseOpts = {
      fetch: fetchTyped,
      ...(opts?.poToken ? { po_token: opts.poToken } : {}),
      ...(opts?.visitorData ? { visitor_data: opts.visitorData } : {}),
    };

    // Fetch real YouTube visitorData via /sw.js_data first (required for session-bound
    // serviceIntegrityDimensions.poToken validation), falling back to local session if offline/blocked.
    try {
      return (await ytMod.default.create({
        ...baseOpts,
        cache,
        generate_session_locally: false,
      })) as unknown as InnertubeHandle;
    } catch {
      try {
        return (await ytMod.default.create({
          ...baseOpts,
          cache,
          generate_session_locally: true,
        })) as unknown as InnertubeHandle;
      } catch {
        return (await ytMod.default.create({
          ...baseOpts,
          cache: new ytMod.UniversalCache(false),
          generate_session_locally: true,
        })) as unknown as InnertubeHandle;
      }
    }
  })();

  cachedInnertubePromise = promise;
  try {
    return await promise;
  } catch (err) {
    if (cachedInnertubePromise === promise) {
      cachedInnertubePromise = null;
    }
    throw err;
  }
}

/**
 * Idempotently pre-warms BotGuard WebPO minter + YouTube Innertube JS player in the background
 * so the user's first track click resolves in <1s instead of waiting 5-12s for cold init.
 */
export function warmUpWebPoResolver(): Promise<void> {
  if (warmUpPromise) return warmUpPromise;
  const p = Promise.allSettled([
    ensureWebPoMinter(false),
    ensureInnertube(false),
  ])
    .then(() => undefined)
    .catch(() => {
      if (warmUpPromise === p) warmUpPromise = null;
    });
  warmUpPromise = p;
  return p;
}

function selectPreferredFormat(
  formats: AdaptiveAudioFormat[],
  quality: StreamAudioQuality,
): AdaptiveAudioFormat | null {
  const audioOnly = formats.filter(
    (f) => f.has_audio && !f.has_video && typeof f.itag === "number",
  );
  if (audioOnly.length === 0) return null;

  const byItag = (itags: number[]): AdaptiveAudioFormat | undefined => {
    for (const id of itags) {
      const found = audioOnly.find((f) => f.itag === id);
      if (found) return found;
    }
    return undefined;
  };

  if (quality === "low") {
    return (
      byItag([249, 250, 139, 140]) ??
      [...audioOnly].sort(
        (a, b) =>
          (a.average_bitrate ?? a.bitrate ?? 0) -
          (b.average_bitrate ?? b.bitrate ?? 0),
      )[0] ??
      null
    );
  }
  if (quality === "medium") {
    return (
      byItag([250, 251, 140, 249]) ??
      [...audioOnly].sort(
        (a, b) =>
          (b.average_bitrate ?? b.bitrate ?? 0) -
          (a.average_bitrate ?? a.bitrate ?? 0),
      )[0] ??
      null
    );
  }
  if (quality === "high_aac") {
    const aacOnly = audioOnly.filter((f) => {
      const m = (f.mime_type ?? "").toLowerCase();
      return m.includes("mp4a") || m.includes("aac");
    });
    return (
      byItag([141, 140]) ??
      [...aacOnly].sort(
        (a, b) =>
          (b.average_bitrate ?? b.bitrate ?? 0) -
          (a.average_bitrate ?? a.bitrate ?? 0),
      )[0] ??
      byItag([251, 774]) ??
      audioOnly[0] ??
      null
    );
  }

  return (
    byItag([251, 774, 141, 140]) ??
    [...audioOnly].sort(
      (a, b) =>
        (b.average_bitrate ?? b.bitrate ?? 0) -
        (a.average_bitrate ?? a.bitrate ?? 0),
    )[0] ??
    null
  );
}

async function registerResolvedStream(params: {
  videoId: string;
  quality: StreamAudioQuality;
  upstreamUrl: string;
  mimeType: string;
  itag: number;
  bitrateKbps: number;
  contentLength: number | undefined;
  durationSec: number;
  codec: string;
  userAgent: string;
}): Promise<ResolvedAudioStream | null> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<ResolvedAudioStream>(
      "ytm_register_resolved_stream",
      params,
    );
  }
  const regResp = await globalThis.fetch("/__mussy_dev/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (regResp.ok) {
    return (await regResp.json()) as ResolvedAudioStream;
  }
  throw new Error(`Dev stream register failed: HTTP ${regResp.status}`);
}

async function resolveYtmStreamWithWebPoInner(
  cleaned: string,
  quality: StreamAudioQuality,
  forceRefresh: boolean,
): Promise<ResolvedAudioStream | null> {
  // Keep warm Innertube & BotGuard instances across per-track stream refreshes so
  // refreshing a stale URL never blocks UI/playback re-downloading 2MB+ base.js.
  let [minter, innertube] = await Promise.all([
    ensureWebPoMinter(false),
    ensureInnertube(false),
  ]);

  const mintPair = async (
    activeMinter: MinterHandle,
    activeInnertube: InnertubeHandle,
  ): Promise<{ videoPot: string; sessionPot: string | null; visitorData: string }> => {
    const visitorData =
      activeInnertube.session.context?.client?.visitorData?.trim() ?? "";
    const videoPot = await activeMinter.mint(cleaned);
    const sessionPot = visitorData
      ? await activeMinter.mint(visitorData).catch(() => null)
      : null;
    return { videoPot, sessionPot, visitorData };
  };

  let tokens: { videoPot: string; sessionPot: string | null; visitorData: string };
  try {
    tokens = await mintPair(minter, innertube);
  } catch {
    minter = await ensureWebPoMinter(true);
    tokens = await mintPair(minter, innertube);
  }

  for (let pass = 0; pass < (forceRefresh ? 2 : 1); pass++) {
    for (const client of ["YTMUSIC", "WEB", "MWEB"]) {
      try {
        const info = await innertube.getBasicInfo(cleaned, {
          client,
          ...(tokens.sessionPot ? { po_token: tokens.sessionPot } : {}),
        });
        const formats = info.streaming_data?.adaptive_formats ?? [];
        const chosen = selectPreferredFormat(formats, quality);
        if (!chosen) continue;

        const rawDeciphered = await chosen.decipher(innertube.session.player);
        const mimeType = chosen.mime_type ?? 'audio/webm; codecs="opus"';
        const mimeLower = mimeType.toLowerCase();
        const codec = mimeLower.includes("opus")
          ? "opus"
          : mimeLower.includes("mp4a") || mimeLower.includes("aac")
            ? "aac"
            : "audio";
        const bitrateKbps = Math.round(
          (chosen.average_bitrate ?? chosen.bitrate ?? 0) / 1000,
        );
        const contentLengthNum = Number(chosen.content_length ?? 0);
        const contentLength =
          Number.isFinite(contentLengthNum) && contentLengthNum > 0
            ? Math.floor(contentLengthNum)
            : undefined;
        const durMs = Number(chosen.approx_duration_ms ?? 0);
        const durationSec =
          Number.isFinite(durMs) && durMs > 0
            ? Math.round(durMs / 1000)
            : Math.round(Number(info.basic_info?.duration ?? 0) || 0);
        const ua = DESKTOP_RELAY_UA;

        // Try videoId-bound pot first, then visitorData-bound sessionPot on the SAME
        // deciphered URL if EOF preflight returns 403/410 (saves a full /player round-trip).
        const candidatePots = [tokens.videoPot];
        if (tokens.sessionPot && tokens.sessionPot !== tokens.videoPot) {
          candidatePots.push(tokens.sessionPot);
        }

        let lastErr: unknown = null;
        for (const pot of candidatePots) {
          const urlObj = new URL(rawDeciphered);
          urlObj.searchParams.set("pot", pot);
          try {
            const registered = await registerResolvedStream({
              videoId: cleaned,
              quality,
              upstreamUrl: urlObj.toString(),
              mimeType,
              itag: chosen.itag ?? 0,
              bitrateKbps,
              contentLength,
              durationSec,
              codec,
              userAgent: ua,
            });
            if (registered?.streamUrl) {
              return registered;
            }
          } catch (regErr) {
            lastErr = regErr;
          }
        }
        if (lastErr) {
          throw lastErr;
        }
      } catch (err) {
        console.error(
          `[MussyAudio] WebPO client "${client}" failed for ${cleaned}:`,
          err,
        );
      }
    }

    if (pass === 0 && forceRefresh) {
      try {
        minter = await ensureWebPoMinter(true);
        const prevVd = tokens.visitorData;
        const freshSessionPot = prevVd
          ? await minter.mint(prevVd).catch(() => undefined)
          : undefined;
        innertube = await ensureInnertube(true, {
          poToken: freshSessionPot,
          visitorData: prevVd || undefined,
        });
        tokens = await mintPair(minter, innertube);
      } catch {
        break;
      }
    }
  }

  return null;
}

export async function resolveYtmStreamWithWebPo(
  videoId: string,
  quality: StreamAudioQuality = "high_opus",
  forceRefresh = false,
): Promise<ResolvedAudioStream | null> {
  const cleaned = videoId.trim();
  if (!cleaned) return null;

  const flightKey = `${cleaned}_${quality}`;
  if (!forceRefresh) {
    const existing = inFlightResolves.get(flightKey);
    if (existing) return existing;
  }

  const task = resolveYtmStreamWithWebPoInner(cleaned, quality, forceRefresh).finally(() => {
    if (inFlightResolves.get(flightKey) === task) {
      inFlightResolves.delete(flightKey);
    }
  });
  if (!forceRefresh) {
    inFlightResolves.set(flightKey, task);
  }
  return task;
}

export function resetWebPoResolverCache(): void {
  cachedMinterPromise = null;
  cachedMinterExpiresAtMs = 0;
  cachedInnertubePromise = null;
  warmUpPromise = null;
  inFlightResolves.clear();
}
