import { Buffer } from "node:buffer";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const ALLOWED_RELAY_HOSTS = new Set([
  "jnn-pa.googleapis.com",
  "www.youtube.com",
  "music.youtube.com",
  "youtubei.googleapis.com",
  "www.gstatic.com",
]);

const ALLOWED_ARTWORK_GET_HOSTS = new Set([
  "lh3.googleusercontent.com",
  "lh4.googleusercontent.com",
  "lh5.googleusercontent.com",
  "lh6.googleusercontent.com",
  "yt3.googleusercontent.com",
  "yt3.ggpht.com",
  "i.ytimg.com",
  "i9.ytimg.com",
  "img.youtube.com",
]);

const ALLOWED_RELAY_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-type",
  "origin",
  "referer",
  "user-agent",
  "x-goog-api-key",
  "x-goog-visitor-id",
  "x-origin",
  "x-user-agent",
  "x-youtube-client-name",
  "x-youtube-client-version",
]);

function isAllowedRelayUrl(raw: string, method = "GET"): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    if (u.port && u.port !== "443") return null;
    const host = u.hostname.toLowerCase();
    if (ALLOWED_RELAY_HOSTS.has(host)) return u;
    if (method === "GET" && ALLOWED_ARTWORK_GET_HOSTS.has(host)) return u;
    return null;
  } catch {
    return null;
  }
}

async function readJsonBody(req: IncomingMessage, maxBytes = 512 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("Request body too large");
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

interface DevCachedStream {
  upstreamUrl: string;
  userAgent: string;
  contentType: string;
  contentLength: number | null;
  expiresAtMs: number | null;
  resolved: {
    streamUrl: string;
    mimeType: string;
    bitrateKbps: number;
    itag: number;
    codec: string;
    durationSec: number;
    expiresAtMs: number | null;
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, max-age=300");
  res.end(payload);
}

function isAllowedGoogleVideoUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return host === "googlevideo.com" || host.endsWith(".googlevideo.com");
  } catch {
    return false;
  }
}

function createMussyDevAudioProxyPlugin(): Plugin {
  const streamCache = new Map<string, DevCachedStream>();
  const sponsorCache = new Map<string, { ts: number; data: unknown[] }>();
  let autoeqIndexCache: Array<{ name: string; source: string; path: string }> | null =
    null;
  let cachedVisitorData: { ts: number; value: string } | null = null;
  let streamUrlEpoch = 1;
  const nextStreamUrl = (key: string) =>
    `/__mussy_dev/stream?key=${encodeURIComponent(key)}&v=${streamUrlEpoch++}`;

  const getVisitorData = async (): Promise<string | null> => {
    if (cachedVisitorData && Date.now() - cachedVisitorData.ts < 30 * 60_000) {
      return cachedVisitorData.value;
    }
    try {
      const resp = await fetch("https://www.youtube.com/", {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(5000),
      });
      const html = await resp.text();
      const m = html.match(/"visitorData":"([^"]+)"/);
      if (m?.[1]) {
        cachedVisitorData = { ts: Date.now(), value: m[1] };
        return m[1];
      }
    } catch {
      // ignore visitorData fetch failure
    }
    return null;
  };

  const resolveStream = async (
    videoId: string,
    quality: string,
    forceRefresh: boolean,
  ) => {
    const qualityKey = ["low", "medium", "high_aac"].includes(quality)
      ? quality
      : "high_opus";
    const key = `${videoId}_${qualityKey}`;
    const existing = streamCache.get(key);
    if (
      !forceRefresh &&
      existing &&
      (!existing.expiresAtMs || Date.now() + 30_000 < existing.expiresAtMs)
    ) {
      return existing.resolved;
    }

    const visitorData = await getVisitorData();
    const profiles = [
      {
        name: "IOS",
        ua: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
        client: {
          clientName: "IOS",
          clientVersion: "20.10.4",
          deviceMake: "Apple",
          deviceModel: "iPhone16,2",
          osName: "iPhone",
          osVersion: "18.3.2.22D82",
          hl: "en",
          gl: "US",
          ...(visitorData ? { visitorData } : {}),
        },
      },
      {
        name: "ANDROID",
        ua: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
        client: {
          clientName: "ANDROID",
          clientVersion: "20.10.38",
          androidSdkVersion: 34,
          osName: "Android",
          osVersion: "14",
          hl: "en",
          gl: "US",
          ...(visitorData ? { visitorData } : {}),
        },
      },
      {
        name: "ANDROID_VR",
        ua: "com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
        client: {
          clientName: "ANDROID_VR",
          clientVersion: "1.61.48",
          androidSdkVersion: 32,
          deviceMake: "Oculus",
          deviceModel: "Quest 3",
          osName: "Android",
          osVersion: "12L",
          hl: "en",
          gl: "US",
          ...(visitorData ? { visitorData } : {}),
        },
      },
    ];

    const preferredItags: Record<string, number[]> = {
      low: [250, 249, 139, 251, 140],
      medium: [251, 140, 250, 774, 141],
      high_aac: [141, 140, 774, 251, 250],
      high_opus: [774, 251, 141, 140, 250],
    };

    for (const profile of profiles) {
      try {
        const hdrs: Record<string, string> = {
          "Content-Type": "application/json",
          "User-Agent": profile.ua,
        };
        if (visitorData) hdrs["X-Goog-Visitor-Id"] = visitorData;
        const r = await fetch(
          "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
          {
            method: "POST",
            headers: hdrs,
            body: JSON.stringify({
              videoId,
              contentCheckOk: true,
              racyCheckOk: true,
              context: { client: profile.client },
            }),
            signal: AbortSignal.timeout(8000),
          },
        );
        if (!r.ok) continue;
        const data = (await r.json()) as {
          videoDetails?: { lengthSeconds?: string };
          streamingData?: {
            adaptiveFormats?: Array<{
              itag?: number;
              url?: string;
              mimeType?: string;
              averageBitrate?: number;
              bitrate?: number;
              contentLength?: string | number;
              approxDurationMs?: string;
            }>;
          };
        };

        const formats = (data.streamingData?.adaptiveFormats ?? []).filter(
          (f) =>
            typeof f.url === "string" &&
            isAllowedGoogleVideoUrl(f.url) &&
            typeof f.mimeType === "string" &&
            f.mimeType.startsWith("audio/"),
        );
        if (formats.length === 0) continue;

        let chosen =
          (preferredItags[qualityKey] ?? [])
            .map((itag) => formats.find((f) => f.itag === itag))
            .find(Boolean) ?? null;

        if (!chosen) {
          chosen = [...formats].sort(
            (a, b) =>
              (b.averageBitrate ?? b.bitrate ?? 0) -
              (a.averageBitrate ?? a.bitrate ?? 0),
          )[0]!;
        }
        if (!chosen?.url || !chosen.mimeType) continue;

        // Preflight 2 bytes at offset 0, past 512KB, and past 1MB (if track > threshold) to avoid cold-start or chunk-1 403 blocks
        const pf = await fetch(chosen.url, {
          headers: { "User-Agent": profile.ua, Range: "bytes=0-1" },
          signal: AbortSignal.timeout(5000),
        });
        if (!pf.ok && pf.status !== 206) continue;

        const cr = pf.headers.get("content-range");
        const crTotal = cr?.includes("/")
          ? Number(cr.split("/").pop()) || null
          : null;
        const cl =
          crTotal ??
          (chosen.contentLength ? Number(chosen.contentLength) || null : null);
        if (cl && cl > 524_289) {
          const past512k = await fetch(chosen.url, {
            headers: { "User-Agent": profile.ua, Range: "bytes=524288-524289" },
            signal: AbortSignal.timeout(5000),
          });
          if (!past512k.ok && past512k.status !== 206) continue;
        }
        if (cl && cl > 1_048_577) {
          const past1Mb = await fetch(chosen.url, {
            headers: { "User-Agent": profile.ua, Range: "bytes=1048576-1048577" },
            signal: AbortSignal.timeout(5000),
          });
          if (!past1Mb.ok && past1Mb.status !== 206) continue;
        }

        const mimeLower = chosen.mimeType.toLowerCase();
        const codec = mimeLower.includes("opus")
          ? "opus"
          : mimeLower.includes("mp4a") || mimeLower.includes("aac")
            ? "aac"
            : "audio";
        const contentType = chosen.mimeType.split(";")[0]?.trim() || "audio/webm";
        const expireMatch = new URL(chosen.url).searchParams.get("expire");
        const expiresAtMs = expireMatch ? Number(expireMatch) * 1000 : null;
        const fallbackDur = Number(data.videoDetails?.lengthSeconds ?? 0) || 0;
        const durationSec = chosen.approxDurationMs
          ? Math.round(Number(chosen.approxDurationMs) / 1000) || fallbackDur
          : fallbackDur;
        const bitrateKbps = Math.round(
          (chosen.averageBitrate ?? chosen.bitrate ?? 0) / 1000,
        );

        const resolved = {
          streamUrl: nextStreamUrl(key),
          mimeType: chosen.mimeType,
          bitrateKbps,
          itag: chosen.itag ?? 0,
          codec,
          durationSec,
          expiresAtMs,
        };

        if (streamCache.size >= 128) streamCache.clear();
        streamCache.set(key, {
          upstreamUrl: chosen.url,
          userAgent: profile.ua,
          contentType,
          contentLength: cl,
          expiresAtMs,
          resolved,
        });
        return resolved;
      } catch {
        continue;
      }
    }
    return null;
  };

  return {
    name: "mussy-dev-audio-proxy",
    configureServer(server) {
      server.middlewares.use(
        "/__mussy_dev/",
        async (req: IncomingMessage, res: ServerResponse) => {
          const reqUrl = new URL(
            req.url ?? "/",
            "http://localhost:1420/__mussy_dev/",
          );
          const pathname = reqUrl.pathname.replace(/^\/__mussy_dev/, "");

          try {
            if (pathname === "/http" && req.method === "POST") {
              const payload = await readJsonBody(req, 512 * 1024);
              const method = payload.method === "POST" ? "POST" : "GET";
              const targetUrlRaw = typeof payload.url === "string" ? payload.url : "";
              const targetUrl = isAllowedRelayUrl(targetUrlRaw, method);
              if (!targetUrl) {
                sendJson(res, 403, { error: "Disallowed relay target host" });
                return;
              }
              const outHeaders: Record<string, string> = {};
              if (payload.headers && typeof payload.headers === "object") {
                for (const [k, v] of Object.entries(payload.headers as Record<string, unknown>)) {
                  const lower = k.toLowerCase();
                  if (ALLOWED_RELAY_HEADERS.has(lower) && typeof v === "string" && !/[\r\n]/.test(v)) {
                    outHeaders[k] = v;
                  }
                }
              }
              const hostLower = targetUrl.hostname.toLowerCase();
              const isInnerTubeReq = targetUrl.pathname.startsWith("/youtubei/");
              if (isInnerTubeReq) {
                const defaultOrigin =
                  hostLower === "music.youtube.com"
                    ? "https://music.youtube.com"
                    : "https://www.youtube.com";
                if (!outHeaders.origin && !outHeaders.Origin) {
                  outHeaders.Origin = defaultOrigin;
                }
                if (!outHeaders.referer && !outHeaders.Referer) {
                  outHeaders.Referer = `${defaultOrigin}/`;
                }
              }
              if (!outHeaders["user-agent"] && !outHeaders["User-Agent"] && isInnerTubeReq) {
                const callerUa =
                  typeof req.headers["user-agent"] === "string"
                    ? req.headers["user-agent"]
                    : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";
                outHeaders["User-Agent"] = callerUa;
              }
              const bodyData =
                method === "POST" && typeof payload.bodyBase64 === "string"
                  ? Buffer.from(payload.bodyBase64, "base64")
                  : method === "POST" && typeof payload.body === "string"
                    ? payload.body
                    : undefined;

              const upResp = await fetch(targetUrl.toString(), {
                method,
                headers: outHeaders,
                body: bodyData,
                redirect: "manual",
                signal: AbortSignal.timeout(20_000),
              });
              console.log(
                `[MussyDev:/http] ${method} ${targetUrl.hostname}${targetUrl.pathname} -> ${upResp.status}`,
              );
              const ab = await upResp.arrayBuffer();
              if (ab.byteLength > 8 * 1024 * 1024) {
                sendJson(res, 502, { error: "Upstream response exceeded 8MB cap" });
                return;
              }
              const respHeaders: Record<string, string> = {};
              upResp.headers.forEach((v, k) => {
                if (k.toLowerCase() !== "set-cookie") respHeaders[k] = v;
              });
              sendJson(res, 200, {
                status: upResp.status,
                statusText: upResp.statusText,
                headers: respHeaders,
                bodyBase64: Buffer.from(ab).toString("base64"),
              });
              return;
            }

            if (pathname === "/register" && req.method === "POST") {
              const payload = await readJsonBody(req, 64 * 1024);
              const videoId = typeof payload.videoId === "string" ? payload.videoId.trim() : "";
              const quality = typeof payload.quality === "string" ? payload.quality.trim() : "high_opus";
              const upstreamUrl = typeof payload.upstreamUrl === "string" ? payload.upstreamUrl.trim() : "";
              if (!/^[A-Za-z0-9_-]{1,64}$/.test(videoId) || !isAllowedGoogleVideoUrl(upstreamUrl)) {
                sendJson(res, 400, { error: "Invalid videoId or upstream stream URL" });
                return;
              }
              const mimeType =
                typeof payload.mimeType === "string" && payload.mimeType.trim()
                  ? payload.mimeType.trim()
                  : "audio/webm; codecs=\"opus\"";
              const mimeLower = mimeType.toLowerCase();
              const codec =
                typeof payload.codec === "string" && payload.codec.trim()
                  ? payload.codec.trim()
                  : mimeLower.includes("opus")
                    ? "opus"
                    : mimeLower.includes("mp4a") || mimeLower.includes("aac")
                      ? "aac"
                      : "audio";
              const contentType = mimeType.split(";")[0]?.trim() || "audio/webm";
              const contentLength =
                typeof payload.contentLength === "number" && Number.isFinite(payload.contentLength) && payload.contentLength > 0
                  ? Math.floor(payload.contentLength)
                  : null;
              const bitrateKbps =
                typeof payload.bitrateKbps === "number" && Number.isFinite(payload.bitrateKbps)
                  ? Math.round(payload.bitrateKbps)
                  : 0;
              const itag =
                typeof payload.itag === "number" && Number.isFinite(payload.itag)
                  ? Math.round(payload.itag)
                  : 0;
              const durationSec =
                typeof payload.durationSec === "number" && Number.isFinite(payload.durationSec)
                  ? Math.max(0, Math.round(payload.durationSec))
                  : 0;
              const expireMatch = new URL(upstreamUrl).searchParams.get("expire");
              const expiresAtMs = expireMatch ? Number(expireMatch) * 1000 : null;
              const userAgent =
                typeof payload.userAgent === "string" && payload.userAgent.trim() && !/[\r\n]/.test(payload.userAgent)
                  ? payload.userAgent.trim()
                  : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";

              const key = `${videoId}_${quality}`;
              const resolved = {
                streamUrl: nextStreamUrl(key),
                mimeType,
                bitrateKbps,
                itag,
                codec,
                durationSec,
                expiresAtMs,
              };
              if (streamCache.size >= 128) streamCache.clear();
              streamCache.set(key, {
                upstreamUrl,
                userAgent,
                contentType,
                contentLength,
                expiresAtMs,
                resolved,
              });
              sendJson(res, 200, resolved);
              return;
            }

            if (pathname === "/resolve") {
              const videoId = (reqUrl.searchParams.get("videoId") ?? "").trim();
              if (!/^[A-Za-z0-9_-]{1,64}$/.test(videoId)) {
                sendJson(res, 200, null);
                return;
              }
              const quality = reqUrl.searchParams.get("quality") ?? "high_opus";
              const force = reqUrl.searchParams.get("forceRefresh") === "1";
              const result = await resolveStream(videoId, quality, force);
              sendJson(res, 200, result);
              return;
            }

            if (pathname === "/stream") {
              const key = (reqUrl.searchParams.get("key") ?? "").trim();
              const entry = key ? streamCache.get(key) : undefined;
              if (!entry) {
                res.statusCode = 404;
                res.end();
                return;
              }

              const rangeHdr =
                typeof req.headers.range === "string" ? req.headers.range : null;
              const isHead = req.method === "HEAD";

              if (isHead && entry.contentLength) {
                res.statusCode = 200;
                res.setHeader("Content-Type", entry.contentType);
                res.setHeader("Accept-Ranges", "bytes");
                res.setHeader("Content-Length", String(entry.contentLength));
                res.setHeader("Cache-Control", "private, max-age=300");
                res.end();
                return;
              }

              let start = 0;
              let end: number | null = null;
              const MAX_CHUNK = 2 * 1024 * 1024;
              if (rangeHdr?.startsWith("bytes=")) {
                const [sStr = "", eStr = ""] = (
                  rangeHdr.slice(6).split(",")[0]?.trim() ?? ""
                ).split("-");
                start = Number(sStr) || 0;
                const reqEnd = eStr ? Number(eStr) : start + MAX_CHUNK - 1;
                end = Math.min(reqEnd, start + MAX_CHUNK - 1);
                if (entry.contentLength && end >= entry.contentLength) {
                  end = entry.contentLength - 1;
                }

                const upResp = await fetch(entry.upstreamUrl, {
                  method: isHead ? "HEAD" : "GET",
                  headers: {
                    "User-Agent": entry.userAgent,
                    Range: `bytes=${start}-${end}`,
                  },
                  signal: AbortSignal.timeout(20_000),
                });

                if (upResp.status === 403 || upResp.status === 410) {
                  streamCache.delete(key);
                }
                if (!upResp.ok && upResp.status !== 206) {
                  res.statusCode = upResp.status;
                  res.end();
                  return;
                }

                const upCr = upResp.headers.get("content-range");
                const upTotal = upCr?.includes("/")
                  ? Number(upCr.split("/").pop()) || null
                  : null;
                const totalLen = upTotal ?? entry.contentLength;
                if (totalLen && !entry.contentLength) {
                  entry.contentLength = totalLen;
                }

                if (isHead) {
                  res.statusCode = 200;
                  res.setHeader("Content-Type", entry.contentType);
                  res.setHeader("Accept-Ranges", "bytes");
                  if (totalLen) res.setHeader("Content-Length", String(totalLen));
                  res.setHeader("Cache-Control", "private, max-age=300");
                  res.end();
                  return;
                }

                const buf = Buffer.from(await upResp.arrayBuffer());
                res.statusCode = buf.length > 0 ? 206 : 200;
                res.setHeader("Content-Type", entry.contentType);
                res.setHeader("Accept-Ranges", "bytes");
                res.setHeader("Content-Length", String(buf.length));
                res.setHeader("Cache-Control", "private, max-age=300");
                if (res.statusCode === 206 && buf.length > 0) {
                  const actualEnd = start + buf.length - 1;
                  res.setHeader(
                    "Content-Range",
                    totalLen
                      ? `bytes ${start}-${actualEnd}/${totalLen}`
                      : (upCr ?? `bytes ${start}-${actualEnd}/*`),
                  );
                }
                res.end(buf);
                return;
              }

              // Un-ranged GET / HEAD: always request 512KB ranges upstream (never un-ranged GET to googlevideo)
              const firstEnd = entry.contentLength
                ? Math.min(MAX_CHUNK - 1, entry.contentLength - 1)
                : MAX_CHUNK - 1;
              const firstResp = await fetch(entry.upstreamUrl, {
                method: "GET",
                headers: {
                  "User-Agent": entry.userAgent,
                  Range: `bytes=0-${firstEnd}`,
                },
                signal: AbortSignal.timeout(20_000),
              });
              if (firstResp.status === 403 || firstResp.status === 410) {
                streamCache.delete(key);
              }
              if (!firstResp.ok && firstResp.status !== 206) {
                res.statusCode = firstResp.status;
                res.end();
                return;
              }

              const firstCr = firstResp.headers.get("content-range");
              const firstTotal = firstCr?.includes("/")
                ? Number(firstCr.split("/").pop()) || null
                : null;
              const totalLen =
                firstTotal ??
                (firstResp.status === 200
                  ? Number(firstResp.headers.get("content-length")) || null
                  : null) ??
                entry.contentLength;
              if (totalLen && !entry.contentLength) {
                entry.contentLength = totalLen;
              }

              if (isHead) {
                res.statusCode = 200;
                res.setHeader("Content-Type", entry.contentType);
                res.setHeader("Accept-Ranges", "bytes");
                if (totalLen) res.setHeader("Content-Length", String(totalLen));
                res.setHeader("Cache-Control", "private, max-age=300");
                res.end();
                return;
              }

              const firstBuf = Buffer.from(await firstResp.arrayBuffer());
              res.statusCode = 200;
              res.setHeader("Content-Type", entry.contentType);
              res.setHeader("Accept-Ranges", "bytes");
              if (totalLen) res.setHeader("Content-Length", String(totalLen));
              res.setHeader("Cache-Control", "private, max-age=300");
              res.write(firstBuf);

              let cursor = firstBuf.length;
              let aborted = false;
              req.on("close", () => {
                aborted = true;
              });
              while (!aborted && totalLen && cursor < totalLen && cursor < 48 * 1024 * 1024) {
                const nextEnd = Math.min(cursor + MAX_CHUNK - 1, totalLen - 1);
                const chunkResp = await fetch(entry.upstreamUrl, {
                  method: "GET",
                  headers: {
                    "User-Agent": entry.userAgent,
                    Range: `bytes=${cursor}-${nextEnd}`,
                  },
                  signal: AbortSignal.timeout(20_000),
                });
                if (!chunkResp.ok && chunkResp.status !== 206) break;
                const chunkBuf = Buffer.from(await chunkResp.arrayBuffer());
                if (chunkBuf.length === 0) break;
                res.write(chunkBuf);
                cursor += chunkBuf.length;
              }
              res.end();
              return;
            }

            if (pathname === "/sponsorblock") {
              const videoId = (reqUrl.searchParams.get("videoId") ?? "").trim();
              const catsRaw = reqUrl.searchParams.get("categories") ?? "";
              if (!/^[A-Za-z0-9_-]{1,64}$/.test(videoId) || !catsRaw) {
                sendJson(res, 200, []);
                return;
              }
              const cats = catsRaw
                .split(",")
                .map((c) => c.trim().toLowerCase())
                .filter(Boolean)
                .sort();
              const cacheKey = `${videoId}:${cats.join(",")}`;
              const cached = sponsorCache.get(cacheKey);
              if (cached && Date.now() - cached.ts < 30 * 60_000) {
                sendJson(res, 200, cached.data);
                return;
              }
              const apiUrl = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(JSON.stringify(cats))}`;
              const sbResp = await fetch(apiUrl, {
                signal: AbortSignal.timeout(5000),
              }).catch(() => null);
              let segments: Array<{
                uuid: string;
                category: string;
                startSec: number;
                endSec: number;
              }> = [];
              if (sbResp?.ok) {
                const raw = (await sbResp.json().catch(() => [])) as Array<{
                  UUID?: string;
                  category?: string;
                  segment?: [number, number];
                }>;
                if (Array.isArray(raw)) {
                  segments = raw
                    .filter(
                      (s) =>
                        Array.isArray(s.segment) &&
                        typeof s.segment[0] === "number" &&
                        typeof s.segment[1] === "number" &&
                        s.segment[1] - s.segment[0] >= 0.5,
                    )
                    .map((s) => ({
                      uuid: String(s.UUID ?? ""),
                      category: String(s.category ?? "sponsor"),
                      startSec: s.segment![0],
                      endSec: s.segment![1],
                    }));
                }
              }
              sponsorCache.set(cacheKey, { ts: Date.now(), data: segments });
              sendJson(res, 200, segments);
              return;
            }

            if (pathname === "/autoeq/search") {
              const q = (reqUrl.searchParams.get("q") ?? "").trim().toLowerCase();
              const limit = Math.min(
                50,
                Math.max(1, Number(reqUrl.searchParams.get("limit") ?? "12")),
              );
              if (!q) {
                sendJson(res, 200, []);
                return;
              }
              if (!autoeqIndexCache) {
                const idxResp = await fetch(
                  "https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/INDEX.md",
                  { signal: AbortSignal.timeout(10_000) },
                ).catch(() => null);
                if (idxResp?.ok) {
                  const text = await idxResp.text();
                  const parsed: Array<{
                    name: string;
                    source: string;
                    path: string;
                  }> = [];
                  for (const line of text.split("\n")) {
                    const m = line.match(/-\s*\[([^\]]+)\]\(\.\/([^)]+)\)\s*by\s+(.+)$/);
                    if (m?.[1] && m[2]) {
                      parsed.push({
                        name: m[1].trim(),
                        path: decodeURIComponent(m[2].trim()),
                        source: (m[3] ?? "").trim(),
                      });
                    }
                  }
                  autoeqIndexCache = parsed;
                }
              }
              const terms = q.split(/\s+/).filter(Boolean);
              const matches = (autoeqIndexCache ?? [])
                .filter((item) => {
                  const hay = `${item.name} ${item.source}`.toLowerCase();
                  return terms.every((t) => hay.includes(t));
                })
                .slice(0, limit);
              sendJson(res, 200, matches);
              return;
            }

            if (pathname === "/autoeq/profile") {
              const profilePath = (reqUrl.searchParams.get("path") ?? "")
                .trim()
                .replace(/^\/+/, "");
              const name = (reqUrl.searchParams.get("name") ?? "").trim();
              if (!profilePath || profilePath.includes("..")) {
                sendJson(res, 200, null);
                return;
              }
              const fileName = `${profilePath.split("/").pop() ?? ""} FixedBandEQ.txt`;
              const fullPath = `${profilePath}/${fileName}`
                .split("/")
                .map((s) => encodeURIComponent(s))
                .join("/");
              const eqResp = await fetch(
                `https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/${fullPath}`,
                { signal: AbortSignal.timeout(8000) },
              ).catch(() => null);
              if (!eqResp?.ok) {
                sendJson(res, 200, null);
                return;
              }
              const txt = await eqResp.text();
              const preampMatch = txt.match(/Preamp:\s*([-+]?\d+(?:\.\d+)?)\s*dB/i);
              const preampDb = preampMatch ? Number(preampMatch[1]) || 0 : 0;
              const freqs = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
              const bands = new Array(10).fill(0);
              for (const line of txt.split("\n")) {
                const fm = line.match(
                  /Fc\s+(\d+)\s+Hz\s+Gain\s+([-+]?\d+(?:\.\d+)?)\s+dB/i,
                );
                if (fm?.[1] && fm[2]) {
                  const idx = freqs.indexOf(Number(fm[1]));
                  if (idx >= 0) bands[idx] = Number(fm[2]) || 0;
                }
              }
              sendJson(res, 200, { name: name || "AutoEQ", preampDb, bands });
              return;
            }

            res.statusCode = 404;
            res.end();
          } catch {
            res.statusCode = 500;
            res.end();
          }
        },
      );
    },
  };
}

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), tailwindcss(), createMussyDevAudioProxyPlugin()],
  clearScreen: false,
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "es2021",
    minify: !process.env.TAURI_ENV_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom", "react-router-dom", "zustand"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
