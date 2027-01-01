import { BotGuardClient, getChallenge } from "bgutils-js/botguard";
import { buildURL, getHeaders } from "bgutils-js/utils";
import { WebPoMinter } from "bgutils-js/webpo";
import Innertube, { Platform, UniversalCache } from "youtubei.js/web";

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

Platform.shim.eval = async (data) => new Function(data.output)();

const pendingRelays = new Map();
let nextRelayId = 1;

window.__mussyRelayDone = (reqId, jsonStr) => {
  const entry = pendingRelays.get(reqId);
  if (!entry) return;
  pendingRelays.delete(reqId);
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && parsed.error) {
      entry.reject(new Error(parsed.error));
    } else {
      entry.resolve(parsed);
    }
  } catch (e) {
    entry.reject(e);
  }
};

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  if (!base64) return new Uint8Array(0);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function extractRequestBodyBase64(input, init) {
  const rawBody = init && init.body;
  if (typeof rawBody === "string") {
    return bytesToBase64(new TextEncoder().encode(rawBody));
  }
  if (rawBody instanceof ArrayBuffer) {
    return bytesToBase64(new Uint8Array(rawBody));
  }
  if (ArrayBuffer.isView(rawBody)) {
    return bytesToBase64(new Uint8Array(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength));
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
  return "";
}

function mergeHeaders(input, init) {
  const out = {};
  const appendFrom = (src) => {
    if (!src) return;
    if (src instanceof Headers) {
      src.forEach((v, k) => { out[k] = v; });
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
  if (init && init.headers) {
    appendFrom(init.headers);
  }
  return out;
}

async function relayFetch(input, init) {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  let parsedUrl;
  try {
    parsedUrl = new URL(url, "https://www.youtube.com/");
  } catch {
    return globalThis.fetch(input, init);
  }

  if (parsedUrl.protocol !== "https:" || !RELAY_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
    return globalThis.fetch(input, init);
  }

  const method = (
    (init && init.method) ||
    (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  const headers = mergeHeaders(input, init);
  if (!headers["user-agent"] && !headers["User-Agent"]) {
    headers["User-Agent"] = DESKTOP_RELAY_UA;
  }
  const bodyBase64 = method === "POST" ? await extractRequestBodyBase64(input, init) : "";

  const reqId = String(nextRelayId++);
  const relay = await new Promise((resolve, reject) => {
    pendingRelays.set(reqId, { resolve, reject });
    window.MussyNativeBridge.relayHttp(reqId, parsedUrl.toString(), method, JSON.stringify(headers), bodyBase64);
  });

  const respHeaders = new Headers();
  for (const [k, v] of Object.entries(relay.headers || {})) {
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
      // ignore forbidden headers
    }
  }

  if (NO_BODY_STATUSES.has(relay.status)) {
    return new Response(null, {
      status: relay.status,
      statusText: relay.statusText || "",
      headers: respHeaders,
    });
  }

  return new Response(base64ToBytes(relay.bodyBase64 || ""), {
    status: relay.status,
    statusText: relay.statusText || "",
    headers: respHeaders,
  });
}

let cachedMinterPromise = null;
let cachedMinterExpiresAtMs = 0;
let cachedInnertubePromise = null;
let warmUpPromise = null;

async function ensureWebPoMinter(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedMinterPromise && (cachedMinterExpiresAtMs === 0 || now < cachedMinterExpiresAtMs)) {
    return cachedMinterPromise;
  }

  const promise = (async () => {
    const challenge = await getChallenge({
      fetchFunction: relayFetch,
      requestKey: WAA_REQUEST_KEY,
    });

    let interpreterJs =
      challenge.interpreterJavascript &&
      challenge.interpreterJavascript.privateDoNotAccessOrElseSafeScriptWrappedValue;
    if (
      !interpreterJs &&
      challenge.interpreterUrl &&
      challenge.interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue
    ) {
      const rawUrl = challenge.interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
      const scriptUrl = rawUrl.startsWith("http") ? rawUrl : `https:${rawUrl}`;
      const scriptRes = await relayFetch(scriptUrl);
      if (scriptRes.ok) {
        interpreterJs = await scriptRes.text();
      }
    }
    if (!interpreterJs) {
      throw new Error("BotGuard interpreter script unavailable");
    }

    const globalName = challenge.globalName || "bg";
    if (!globalThis[globalName]) {
      const script = document.createElement("script");
      script.type = "text/javascript";
      script.textContent = interpreterJs;
      document.head.appendChild(script);
    }

    const botGuardClient = await BotGuardClient.create({
      program: challenge.program || "",
      globalName,
      globalObject: globalThis,
    });

    const webPoSignalOutput = [];
    const botguardResponse = await botGuardClient.snapshot({ webPoSignalOutput });

    const itRes = await relayFetch(buildURL("GenerateIT", false), {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify([WAA_REQUEST_KEY, botguardResponse]),
    });
    if (!itRes.ok) {
      throw new Error(`Waa GenerateIT failed: HTTP ${itRes.status}`);
    }

    const [integrityToken, estimatedTtlSecs, mintRefreshThreshold, websafeFallbackToken] =
      await itRes.json();

    const webPoMinter = await WebPoMinter.create(
      { integrityToken, estimatedTtlSecs, mintRefreshThreshold, websafeFallbackToken },
      webPoSignalOutput,
    );

    const ttlSec = Math.max(
      120,
      Math.min(Number(mintRefreshThreshold) || 3600, Number(estimatedTtlSecs) || 3600),
    );
    cachedMinterExpiresAtMs = Date.now() + ttlSec * 1000;

    return {
      mint: (contentBinding) => webPoMinter.mintAsWebsafeString(contentBinding),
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

async function ensureInnertube(forceRefresh = false, opts = null) {
  if (!forceRefresh && cachedInnertubePromise) {
    return cachedInnertubePromise;
  }
  const baseOpts = {
    fetch: relayFetch,
    ...(opts && opts.poToken ? { po_token: opts.poToken } : {}),
    ...(opts && opts.visitorData ? { visitor_data: opts.visitorData } : {}),
  };
  const promise = (async () => {
    try {
      return await Innertube.create({
        ...baseOpts,
        cache: new UniversalCache(false),
        generate_session_locally: false,
      });
    } catch {
      try {
        return await Innertube.create({
          ...baseOpts,
          cache: new UniversalCache(false),
          generate_session_locally: true,
        });
      } catch {
        return await Innertube.create({
          ...baseOpts,
          generate_session_locally: true,
        });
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

window.mussyWarmUpWebPo = () => {
  if (warmUpPromise) return warmUpPromise;
  const p = Promise.allSettled([
    ensureWebPoMinter(false),
    ensureInnertube(false),
  ])
    .then(() => true)
    .catch(() => {
      if (warmUpPromise === p) warmUpPromise = null;
      return false;
    });
  warmUpPromise = p;
  return p;
};

function selectPreferredFormat(formats, quality) {
  const audioOnly = formats.filter((f) => f.has_audio && !f.has_video && typeof f.itag === "number");
  if (audioOnly.length === 0) return null;
  const byItag = (itags) => {
    for (const id of itags) {
      const hit = audioOnly.find((f) => f.itag === id);
      if (hit) return hit;
    }
    return undefined;
  };
  if (quality === "low") {
    return (
      byItag([249, 250, 139, 140]) ||
      [...audioOnly].sort((a, b) => (a.average_bitrate || a.bitrate || 0) - (b.average_bitrate || b.bitrate || 0))[0]
    );
  }
  if (quality === "medium") {
    return (
      byItag([250, 251, 140, 249]) ||
      [...audioOnly].sort((a, b) => (b.average_bitrate || b.bitrate || 0) - (a.average_bitrate || a.bitrate || 0))[0]
    );
  }
  if (quality === "high_aac") {
    const aacOnly = audioOnly.filter((f) => {
      const m = (f.mime_type || "").toLowerCase();
      return m.includes("mp4a") || m.includes("aac");
    });
    return (
      byItag([141, 140]) ||
      [...aacOnly].sort((a, b) => (b.average_bitrate || b.bitrate || 0) - (a.average_bitrate || a.bitrate || 0))[0] ||
      byItag([251, 774]) ||
      audioOnly[0]
    );
  }
  return (
    byItag([251, 774, 141, 140]) ||
    [...audioOnly].sort((a, b) => (b.average_bitrate || b.bitrate || 0) - (a.average_bitrate || a.bitrate || 0))[0]
  );
}

window.mussyResolveWebPo = async (callId, videoId, quality, forceRefresh) => {
  try {
    const cleaned = String(videoId || "").trim();
    if (!cleaned) {
      window.MussyNativeBridge.onResolveResult(callId, JSON.stringify({ error: "empty videoId" }));
      return;
    }

    let [minter, innertube] = await Promise.all([
      ensureWebPoMinter(false),
      ensureInnertube(false),
    ]);

    const mintPair = async (activeMinter, activeInnertube) => {
      const visitorData = String(
        (activeInnertube &&
          activeInnertube.session &&
          activeInnertube.session.context &&
          activeInnertube.session.context.client &&
          activeInnertube.session.context.client.visitorData) ||
          "",
      ).trim();
      const videoPot = await activeMinter.mint(cleaned);
      const sessionPot = visitorData
        ? await activeMinter.mint(visitorData).catch(() => null)
        : null;
      return { videoPot, sessionPot, visitorData };
    };

    let tokens;
    try {
      tokens = await mintPair(minter, innertube);
    } catch {
      minter = await ensureWebPoMinter(true);
      tokens = await mintPair(minter, innertube);
    }

    for (let pass = 0; pass < (forceRefresh ? 2 : 1); pass += 1) {
      for (const client of ["YTMUSIC", "WEB", "MWEB"]) {
        try {
          const info = await innertube.getBasicInfo(cleaned, {
            client,
            ...(tokens.sessionPot ? { po_token: tokens.sessionPot } : {}),
          });
          const formats = (info.streaming_data && info.streaming_data.adaptive_formats) || [];
          const chosen = selectPreferredFormat(formats, quality);
          if (!chosen) continue;

          const rawDeciphered = await chosen.decipher(innertube.session.player);
          const urlObj = new URL(rawDeciphered);
          urlObj.searchParams.set("pot", tokens.videoPot);

          let altStreamUrl = null;
          if (tokens.sessionPot && tokens.sessionPot !== tokens.videoPot) {
            const altUrlObj = new URL(rawDeciphered);
            altUrlObj.searchParams.set("pot", tokens.sessionPot);
            altStreamUrl = altUrlObj.toString();
          }

          const mimeType = chosen.mime_type || 'audio/webm; codecs="opus"';
          const lower = mimeType.toLowerCase();
          const codec = lower.includes("opus")
            ? "opus"
            : lower.includes("mp4a") || lower.includes("aac")
              ? "aac"
              : "audio";
          const bitrateKbps = Math.max(32, Math.round((chosen.average_bitrate || chosen.bitrate || 0) / 1000));
          const clNum = Number(chosen.content_length || 0);
          const contentLength = Number.isFinite(clNum) && clNum > 0 ? Math.floor(clNum) : null;
          const durMs = Number(chosen.approx_duration_ms || 0);
          const durationSec =
            Number.isFinite(durMs) && durMs > 0
              ? Math.round(durMs / 1000)
              : Math.round(Number((info.basic_info && info.basic_info.duration) || 0) || 0);

          window.MussyNativeBridge.onResolveResult(
            callId,
            JSON.stringify({
              streamUrl: urlObj.toString(),
              altStreamUrl,
              userAgent: DESKTOP_RELAY_UA,
              mimeType,
              itag: chosen.itag || 0,
              bitrateKbps,
              contentLength,
              durationSec,
              codec,
            }),
          );
          return;
        } catch {
          // try next client
        }
      }
      if (pass === 0 && forceRefresh) {
        try {
          minter = await ensureWebPoMinter(true);
          const prevVd = tokens.visitorData;
          const freshSessionPot = prevVd
            ? await minter.mint(prevVd).catch(() => null)
            : null;
          innertube = await ensureInnertube(true, {
            poToken: freshSessionPot,
            visitorData: prevVd || null,
          });
          tokens = await mintPair(minter, innertube);
        } catch {
          break;
        }
      }
    }
    window.MussyNativeBridge.onResolveResult(callId, JSON.stringify({ error: "no_webpo_stream" }));
  } catch (err) {
    window.MussyNativeBridge.onResolveResult(
      callId,
      JSON.stringify({ error: String((err && err.message) || err) }),
    );
  }
};

if (window.MussyNativeBridge && window.MussyNativeBridge.onReady) {
  window.MussyNativeBridge.onReady();
}
