"use client";

import { useEffect, useState } from "react";

const BAKED_CACHE_MAX = 12;
const bakedUrlCache = new Map<string, string>();
const failedBakeUrls = new Set<string>();

function rememberBaked(key: string, dataUrl: string): void {
  if (bakedUrlCache.size >= BAKED_CACHE_MAX) {
    const oldest = bakedUrlCache.keys().next().value;
    if (oldest !== undefined) {
      bakedUrlCache.delete(oldest);
    }
  }
  bakedUrlCache.set(key, dataUrl);
}

/**
 * Pre-renders a softly blurred 96x96 atmospheric backdrop image ONCE per artwork URL
 * on an offscreen canvas. Preserves distinct color pools for smooth GPU-only aurora drift
 * while eliminating continuous 60fps Gaussian blur recomposition under translucent panels.
 */
export function useBakedAmbientBackdrop(
  src: string | null,
  options?: { saturate?: number; brightness?: number },
): { url: string | null; isBaked: boolean } {
  const saturate = options?.saturate ?? 1.85;
  const brightness = options?.brightness ?? 1.06;
  const cacheKey = src
    ? `${src}::s${saturate.toFixed(2)}::b${brightness.toFixed(2)}`
    : null;

  const [baked, setBaked] = useState<{ key: string; dataUrl: string } | null>(
    () => {
      if (!cacheKey) return null;
      const hit = bakedUrlCache.get(cacheKey);
      return hit ? { key: cacheKey, dataUrl: hit } : null;
    },
  );

  useEffect(() => {
    if (!src || !cacheKey) return;
    const cached = bakedUrlCache.get(cacheKey);
    if (cached) {
      setBaked({ key: cacheKey, dataUrl: cached });
      return;
    }
    if (
      typeof document === "undefined" ||
      typeof Image === "undefined" ||
      failedBakeUrls.has(src)
    ) {
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";

    img.onload = () => {
      if (cancelled) return;
      try {
        // Downscale + soft blur onto a 96x96 offscreen canvas (~36KB GPU texture)
        // Keeps distinct color pools visible so dual-layer drift flows visibly without live CSS blur.
        const size = 96;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        if ("filter" in ctx) {
          ctx.filter = `blur(4.5px) saturate(${saturate}) brightness(${brightness})`;
        }
        // Overscan draw prevents darkened blur edges at canvas borders
        ctx.drawImage(img, -10, -10, size + 20, size + 20);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
        if (dataUrl && dataUrl.startsWith("data:image/")) {
          rememberBaked(cacheKey, dataUrl);
          if (!cancelled) {
            setBaked({ key: cacheKey, dataUrl });
          }
        }
      } catch {
        // Cross-origin tainted canvas fallback: keep lightweight static source
        failedBakeUrls.add(src);
      }
    };

    img.onerror = () => {
      failedBakeUrls.add(src);
    };

    img.src = src;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [src, cacheKey, saturate, brightness]);

  if (!src) {
    return { url: null, isBaked: false };
  }
  if (baked && baked.key === cacheKey) {
    return { url: baked.dataUrl, isBaked: true };
  }
  const hit = cacheKey ? bakedUrlCache.get(cacheKey) : undefined;
  if (hit) {
    return { url: hit, isBaked: true };
  }
  return { url: src, isBaked: false };
}

export function clearBakedAmbientCacheForTests(): void {
  bakedUrlCache.clear();
  failedBakeUrls.clear();
}
