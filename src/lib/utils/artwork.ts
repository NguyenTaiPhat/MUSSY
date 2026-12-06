import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { sanitizeMediaUrl } from "@/types/player";

export type ArtworkMode = "cover" | "thumb" | "avatar" | "banner" | "ambient";

export interface UpgradeArtworkOptions {
  mode?: ArtworkMode;
  size?: number;
}

const GOOGLE_IMAGE_HOST_RE =
  /^(?:lh\d+\.googleusercontent\.com|yt3\.googleusercontent\.com|yt3\.ggpht\.com)$/i;
const YTIMG_HOST_RE = /^(?:i\d*\.ytimg\.com|img\.youtube\.com)$/i;
const MZSTATIC_HOST_RE = /\.mzstatic\.com$/i;

let artworkLowResCapEnabled = false;

export function setArtworkLowResCap(enabled: boolean): void {
  artworkLowResCapEnabled = enabled;
}

export function isArtworkLowResCapEnabled(): boolean {
  return artworkLowResCapEnabled;
}

const YTIMG_VIDEO_PATH_RE =
  /^\/(?:vi|vi_webp)\/([A-Za-z0-9_-]{6,20})\/(default|mqdefault|hqdefault|sddefault|maxresdefault|hq720)\.(?:jpg|webp)$/i;

/**
 * Upgrades low-resolution YouTube Music, Google, YouTube, and iTunes image URLs
 * to crisp high-DPI dimensions while preserving aspect ratio for wide banners/videos.
 * In `"ambient"` mode, caps size to ~226px to minimize GPU VRAM for heavily blurred layers.
 */
export function upgradeArtworkUrl(
  rawUrl: string | null | undefined,
  options?: UpgradeArtworkOptions,
): string | null {
  const safe = sanitizeMediaUrl(rawUrl);
  if (!safe) return null;

  if (safe.startsWith("/")) {
    return safe;
  }

  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return safe;
  }

  const mode: ArtworkMode = options?.mode ?? "cover";
  const host = parsed.hostname;

  // 1. Google / YouTube Music CDN (lh3.googleusercontent.com, yt3.googleusercontent.com, yt3.ggpht.com)
  if (GOOGLE_IMAGE_HOST_RE.test(host)) {
    const pathname = parsed.pathname;
    const eqIdx = pathname.lastIndexOf("=");
    if (eqIdx > 0) {
      const prefix = pathname.slice(0, eqIdx);
      const params = pathname.slice(eqIdx + 1);

      const whMatch = params.match(/(^|-)w(\d+)-h(\d+)(?=-|$)/);
      if (whMatch) {
        const lead = whMatch[1] ?? "";
        const w = Number.parseInt(whMatch[2]!, 10);
        const h = Number.parseInt(whMatch[3]!, 10);

        if (w > 0 && h > 0) {
          const isUltraWideBanner = w > h * 2.0;
          let targetW = w;
          let targetH = h;

          if (mode === "ambient") {
            const cap = artworkLowResCapEnabled ? 160 : 226;
            if (Math.max(w, h) > cap) {
              const scale = cap / Math.max(w, h);
              targetW = Math.max(1, Math.round(w * scale));
              targetH = Math.max(1, Math.round(h * scale));
            }
          } else if (mode === "thumb") {
            const rawThumb = options?.size ?? 360;
            const targetThumb = artworkLowResCapEnabled ? Math.min(rawThumb, 200) : rawThumb;
            const longest = Math.max(w, h);
            if (longest !== targetThumb) {
              const scale = targetThumb / longest;
              targetW = Math.max(1, Math.round(w * scale));
              targetH = Math.max(1, Math.round(h * scale));
            }
          } else if (mode === "banner" || isUltraWideBanner) {
            const rawBannerW = options?.size ?? 1600;
            const targetBannerW = artworkLowResCapEnabled ? Math.min(rawBannerW, 800) : rawBannerW;
            if (artworkLowResCapEnabled ? w !== targetBannerW : w < targetBannerW) {
              const scale = targetBannerW / w;
              targetW = targetBannerW;
              targetH = Math.max(1, Math.round(h * scale));
            }
          } else {
            const rawSquare =
              options?.size ?? (mode === "avatar" ? 544 : 800);
            const targetSquare = artworkLowResCapEnabled
              ? Math.min(rawSquare, mode === "avatar" ? 280 : 360)
              : rawSquare;
            const longest = Math.max(w, h);
            if (artworkLowResCapEnabled ? longest !== targetSquare : longest < targetSquare) {
              const scale = targetSquare / longest;
              targetW = Math.max(1, Math.round(w * scale));
              targetH = Math.max(1, Math.round(h * scale));
            }
          }

          if (targetW !== w || targetH !== h) {
            const nextParams = params.replace(
              /(^|-)w\d+-h\d+(?=-|$)/,
              `${lead}w${targetW}-h${targetH}`,
            );
            parsed.pathname = `${prefix}=${nextParams}`;
            return parsed.toString();
          }
        }
        return safe;
      }

      const sMatch = params.match(/(^|-)s(\d+)(?=-|$)/);
      if (sMatch) {
        const lead = sMatch[1] ?? "";
        const s = Number.parseInt(sMatch[2]!, 10);
        if (s > 0) {
          const target =
            mode === "ambient"
              ? artworkLowResCapEnabled ? 160 : 226
              : mode === "thumb"
                ? artworkLowResCapEnabled
                  ? Math.min(options?.size ?? 360, 200)
                  : (options?.size ?? 360)
                : artworkLowResCapEnabled
                  ? Math.min(options?.size ?? (mode === "banner" ? 1600 : 544), mode === "banner" ? 800 : 280)
                  : (options?.size ?? (mode === "banner" ? 1600 : 544));
          const shouldResize =
            mode === "ambient"
              ? s > target
              : mode === "thumb"
                ? s !== target
                : artworkLowResCapEnabled
                  ? s !== target
                  : s < target;
          if (shouldResize) {
            const nextParams = params.replace(
              /(^|-)s\d+(?=-|$)/,
              `${lead}s${target}`,
            );
            parsed.pathname = `${prefix}=${nextParams}`;
            return parsed.toString();
          }
        }
      }
    }
    return safe;
  }

  // 2. YouTube i.ytimg.com thumbnails — strip signed ?sqp= and prefer maxresdefault (with step-down fallback)
  if (YTIMG_HOST_RE.test(host)) {
    const match = parsed.pathname.match(YTIMG_VIDEO_PATH_RE);
    if (match) {
      const videoId = match[1]!;
      const variant = match[2]!.toLowerCase();
      if (mode === "ambient" || mode === "thumb" || artworkLowResCapEnabled) {
        return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      }
      if (variant !== "maxresdefault") {
        return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
      }
      if (parsed.search) {
        return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
      }
    }
    return safe;
  }

  // 3. iTunes / Apple Music CDN (mzstatic.com)
  if (MZSTATIC_HOST_RE.test(host)) {
    const match = parsed.pathname.match(/\/(\d+)x(\d+)bb\.(jpg|jpeg|png|webp)$/i);
    if (match) {
      const w = Number.parseInt(match[1]!, 10);
      const ext = match[3]!;
      const target =
        mode === "ambient"
          ? artworkLowResCapEnabled ? 160 : 250
          : mode === "thumb"
            ? artworkLowResCapEnabled
              ? Math.min(options?.size ?? 360, 200)
              : (options?.size ?? 360)
            : artworkLowResCapEnabled
              ? Math.min(options?.size ?? 800, 360)
              : (options?.size ?? 800);
      const shouldResize =
        mode === "ambient"
          ? w > target
          : mode === "thumb"
            ? w !== target
            : artworkLowResCapEnabled
              ? w !== target
              : w < target;
      if (shouldResize) {
        parsed.pathname = parsed.pathname.replace(
          /\/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i,
          `/${target}x${target}bb.${ext}`,
        );
        return parsed.toString();
      }
    }
    return safe;
  }

  return safe;
}

/**
 * Downsized URL helper specifically for heavily blurred ambient backdrops
 * (`blur(56px–140px)`), dramatically cutting GPU texture VRAM with zero visual loss.
 */
export function getAmbientCoverUrl(
  rawUrl: string | null | undefined,
): string | null {
  return upgradeArtworkUrl(rawUrl, { mode: "ambient" });
}

/**
 * Returns the next lower-resolution fallback URL when an upgraded YouTube thumbnail
 * fails to load or resolves to YouTube's 120×90 grey placeholder.
 */
export function getArtworkFallbackUrl(
  failedUrl: string | null | undefined,
): string | null {
  if (!failedUrl) return null;
  try {
    const parsed = new URL(failedUrl);
    if (!YTIMG_HOST_RE.test(parsed.hostname)) return null;
    const match = parsed.pathname.match(YTIMG_VIDEO_PATH_RE);
    if (!match) return null;
    const videoId = match[1]!;
    const variant = match[2]!.toLowerCase();
    if (variant === "maxresdefault" || variant === "hq720") {
      return `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`;
    }
    if (variant === "sddefault") {
      return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Detects YouTube's infamous 120×90 grey placeholder returned when
 * `maxresdefault.jpg` or `sddefault.jpg` does not exist for a video.
 */
export function isYouTubePlaceholderImage(
  img: HTMLImageElement,
  url: string | null | undefined,
): boolean {
  if (!url) return false;
  return (
    url.includes("i.ytimg.com/") &&
    img.naturalWidth === 120 &&
    img.naturalHeight === 90
  );
}

/**
 * Drop-in `onError` handler for mapped `<img>` elements upgraded via `upgradeArtworkUrl`.
 * Steps down `maxresdefault.jpg` → `sddefault.jpg` → `hqdefault.jpg` in place.
 */
export function handleArtworkImgError(
  event: SyntheticEvent<HTMLImageElement>,
): void {
  const img = event.currentTarget;
  const next = getArtworkFallbackUrl(img.currentSrc || img.src);
  if (next && next !== img.src) {
    img.src = next;
  }
}

/**
 * Drop-in `onLoad` handler for mapped `<img>` elements upgraded via `upgradeArtworkUrl`.
 * Replaces YouTube's 120×90 grey placeholder with the next fallback resolution.
 */
export function handleArtworkImgLoad(
  event: SyntheticEvent<HTMLImageElement>,
): void {
  const img = event.currentTarget;
  const src = img.currentSrc || img.src;
  if (isYouTubePlaceholderImage(img, src)) {
    const next = getArtworkFallbackUrl(src);
    if (next && next !== img.src) {
      img.src = next;
    }
  }
}

/**
 * React hook that resolves an HD artwork URL and automatically steps down through
 * YouTube fallbacks (`maxresdefault` → `sddefault` → `hqdefault` → null) on load error
 * or 120×90 placeholder detection.
 */
export function useResolvedArtwork(
  rawUrl: string | null | undefined,
  options?: UpgradeArtworkOptions,
) {
  const mode = options?.mode ?? "cover";
  const size = options?.size;
  const initial = upgradeArtworkUrl(rawUrl, { mode, size });

  const [resolved, setResolved] = useState<{
    base: string | null;
    current: string | null;
  }>({
    base: initial,
    current: initial,
  });

  if (resolved.base !== initial) {
    setResolved({ base: initial, current: initial });
  }

  useEffect(() => {
    setResolved((prev) =>
      prev.base === initial ? prev : { base: initial, current: initial },
    );
  }, [initial]);

  const stepDown = useCallback(() => {
    setResolved((prev) => {
      if (!prev.current) return prev;
      const next = getArtworkFallbackUrl(prev.current);
      if (next === prev.current) {
        return { ...prev, current: null };
      }
      return { ...prev, current: next };
    });
  }, []);

  const onError = useCallback(() => {
    stepDown();
  }, [stepDown]);

  const onLoad = useCallback(
    (event: SyntheticEvent<HTMLImageElement>) => {
      if (isYouTubePlaceholderImage(event.currentTarget, resolved.current)) {
        stepDown();
      }
    },
    [resolved.current, stepDown],
  );

  return {
    src: resolved.current,
    onError,
    onLoad,
  };
}
