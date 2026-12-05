import { isDevServerProxyAvailable } from "@/lib/desktop/audio-stream-bridge";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import type { EqPresetId } from "@/stores/audio-dsp-store";
import type { RecapSummary } from "@/stores/listening-stats-store";

export function formatEqPresetName(preset: EqPresetId, isVi: boolean): string {
  switch (preset) {
    case "bass_boost":
      return isVi ? "Tăng Bass" : "Bass Boost";
    case "vocal":
      return isVi ? "Giọng hát" : "Vocal Clarity";
    case "acoustic":
      return "Acoustic";
    case "electronic":
      return "Electronic";
    case "rock":
      return "Rock";
    case "late_night":
      return isVi ? "Đêm muộn" : "Late Night";
    case "autoeq":
      return "AutoEQ";
    case "custom":
      return isVi ? "Tùy chỉnh" : "Custom EQ";
    default:
      return isVi ? "Cân bằng (Flat)" : "Flat";
  }
}

export function formatDurationCompact(seconds: number, isVi: boolean): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) {
    return isVi ? `${mins} phút` : `${mins} mins`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) {
    return isVi ? `${hrs} giờ` : `${hrs}h`;
  }
  return isVi ? `${hrs} giờ ${rem} phút` : `${hrs}h ${rem}m`;
}

const ALLOWED_ARTWORK_RELAY_HOSTS = new Set([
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

function base64ToBlob(base64: string, mimeType = "image/jpeg"): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function fetchArtworkBlobViaRelay(url: string): Promise<Blob | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    !ALLOWED_ARTWORK_RELAY_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return null;
  }

  try {
    if (isTauriRuntime()) {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = await invoke<{
        status: number;
        headers: Record<string, string>;
        bodyBase64: string;
      }>("ytm_proxy_http", {
        url: parsed.toString(),
        method: "GET",
      });
      if (res.status >= 200 && res.status < 300 && res.bodyBase64) {
        const mime =
          res.headers?.["content-type"]?.split(";")[0]?.trim() || "image/jpeg";
        return base64ToBlob(res.bodyBase64, mime);
      }
    } else if (isDevServerProxyAvailable()) {
      const resp = await globalThis.fetch("/__mussy_dev/http", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: parsed.toString(), method: "GET" }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          status: number;
          headers?: Record<string, string>;
          bodyBase64?: string;
        };
        if (data.status >= 200 && data.status < 300 && data.bodyBase64) {
          const mime =
            data.headers?.["content-type"]?.split(";")[0]?.trim() ||
            "image/jpeg";
          return base64ToBlob(data.bodyBase64, mime);
        }
      }
    }
  } catch {
    // Fall back to direct crossOrigin image element below
  }
  return null;
}

export async function loadImageCorsSafe(
  rawUrl: string,
): Promise<{ img: HTMLImageElement; revoke?: () => void } | null> {
  const url = upgradeArtworkUrl(rawUrl) ?? rawUrl;
  const relayedBlob = await fetchArtworkBlobViaRelay(url);

  if (relayedBlob) {
    const objUrl = URL.createObjectURL(relayedBlob);
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      const timer = window.setTimeout(() => resolve(null), 4000);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = objUrl;
    });
    if (loaded) {
      return { img: loaded, revoke: () => URL.revokeObjectURL(objUrl) };
    }
    URL.revokeObjectURL(objUrl);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve({ img });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

export async function exportStatsSummaryToPngBlob(options: {
  summary: RecapSummary;
  rangeLabel: string;
  isVi: boolean;
  artistAvatarLookup: Map<string, string>;
}): Promise<Blob> {
  const { summary, rangeLabel, isVi, artistAvatarLookup } = options;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const loadedCleanups: Array<() => void> = [];
  const loadCover = async (url?: string | null) => {
    if (!url) return null;
    const res = await loadImageCorsSafe(url);
    if (res?.revoke) loadedCleanups.push(res.revoke);
    return res?.img ?? null;
  };

  try {
    // Clean Spotify-dark matte backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#19191d");
    bgGrad.addColorStop(0.5, "#121215");
    bgGrad.addColorStop(1, "#0b0b0d");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle accent wash at top left
    const radial = ctx.createRadialGradient(180, 90, 20, 180, 90, 520);
    radial.addColorStop(0, "rgba(255, 107, 61, 0.16)");
    radial.addColorStop(1, "transparent");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = "#ff6b3d";
    ctx.font = "700 22px Inter, system-ui, sans-serif";
    ctx.fillText("MUSSY", 72, 90);

    ctx.fillStyle = "rgba(255, 255, 255, 0.60)";
    ctx.font = "600 22px Inter, system-ui, sans-serif";
    const rangeW = ctx.measureText(rangeLabel).width;
    ctx.fillText(rangeLabel, W - 72 - rangeW, 90);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 50px Inter, system-ui, sans-serif";
    ctx.fillText(
      isVi ? "Thống kê nghe nhạc" : "Listening Stats",
      72,
      154,
    );

    // 3 Factual KPI Blocks
    const kpiY = 196;
    const kpiGap = 20;
    const kpiW = (W - 144 - kpiGap * 2) / 3;
    const kpiItems = [
      {
        label: isVi ? "THỜI GIAN NGHE" : "TIME LISTENED",
        value: formatDurationCompact(summary.totalSeconds, isVi),
        sub: isVi
          ? `${summary.totalPlays} lượt · ${summary.activeDays} ngày`
          : `${summary.totalPlays} plays · ${summary.activeDays} days`,
      },
      {
        label: isVi ? "BÀI HÁT #1" : "TOP TRACK",
        value: summary.topTracks[0]?.title ?? "Mussy",
        sub: summary.topTracks[0]?.artistName ?? "",
      },
      {
        label: isVi ? "NGHỆ SĨ #1" : "TOP ARTIST",
        value: summary.topArtists[0]?.artistName ?? "Mussy",
        sub: `${summary.topArtists[0]?.sharePct ?? 100}% ${isVi ? "thời lượng" : "share"}`,
      },
    ];

    kpiItems.forEach((item, idx) => {
      const x = 72 + idx * (kpiW + kpiGap);
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      drawRoundedRect(ctx, x, kpiY, kpiW, 136, 18);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
      ctx.font = "700 16px Inter, system-ui, sans-serif";
      ctx.fillText(item.label, x + 22, kpiY + 36);

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 26px Inter, system-ui, sans-serif";
      ctx.fillText(truncateText(ctx, item.value, kpiW - 44), x + 22, kpiY + 78);

      ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
      ctx.font = "500 18px Inter, system-ui, sans-serif";
      ctx.fillText(truncateText(ctx, item.sub, kpiW - 44), x + 22, kpiY + 112);
    });

    // Top 5 Tracks Panel
    const tracksY = 364;
    const tracksH = 516;
    ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
    drawRoundedRect(ctx, 72, tracksY, W - 144, tracksH, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 24px Inter, system-ui, sans-serif";
    ctx.fillText(
      isVi ? "Bài hát nghe nhiều nhất" : "Top Tracks",
      104,
      tracksY + 48,
    );

    const top5 = summary.topTracks.slice(0, 5);
    const maxSec = Math.max(1, top5[0]?.seconds ?? 1);
    const trackCovers = await Promise.all(top5.map((t) => loadCover(t.coverUrl)));

    top5.forEach((tr, i) => {
      const rowY = tracksY + 78 + i * 84;
      ctx.fillStyle = i === 0 ? "#ff6b3d" : "rgba(255,255,255,0.45)";
      ctx.font = "700 20px Inter, system-ui, sans-serif";
      ctx.fillText(String(i + 1), 104, rowY + 38);

      const img = trackCovers[i];
      if (img) {
        ctx.save();
        drawRoundedRect(ctx, 142, rowY + 4, 56, 56, 10);
        ctx.clip();
        ctx.drawImage(img, 142, rowY + 4, 56, 56);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        drawRoundedRect(ctx, 142, rowY + 4, 56, 56, 10);
        ctx.fill();
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 22px Inter, system-ui, sans-serif";
      ctx.fillText(truncateText(ctx, tr.title, 480), 216, rowY + 28);

      ctx.fillStyle = "rgba(255,255,255,0.58)";
      ctx.font = "500 18px Inter, system-ui, sans-serif";
      ctx.fillText(truncateText(ctx, tr.artistName, 480), 216, rowY + 55);

      const barW = 160;
      const barX = W - 360;
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      drawRoundedRect(ctx, barX, rowY + 28, barW, 8, 4);
      ctx.fill();
      const fillW = Math.max(12, Math.round((tr.seconds / maxSec) * barW));
      ctx.fillStyle = i === 0 ? "#ff6b3d" : "rgba(255,255,255,0.52)";
      drawRoundedRect(ctx, barX, rowY + 28, fillW, 8, 4);
      ctx.fill();

      const minsTxt = `${Math.max(1, Math.round(tr.seconds / 60))}${isVi ? "p" : "m"}`;
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "600 19px Inter, system-ui, sans-serif";
      ctx.fillText(minsTxt, W - 104 - ctx.measureText(minsTxt).width, rowY + 38);
    });

    // Top 5 Artists Strip
    const artistsY = 910;
    const artistsH = 310;
    ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
    drawRoundedRect(ctx, 72, artistsY, W - 144, artistsH, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 24px Inter, system-ui, sans-serif";
    ctx.fillText(
      isVi ? "Nghệ sĩ nghe nhiều nhất" : "Top Artists",
      104,
      artistsY + 46,
    );

    const topArtists = summary.topArtists.slice(0, 5);
    const artistAvatars = await Promise.all(
      topArtists.map((a) =>
        loadCover(
          artistAvatarLookup.get(a.artistName.trim().toLowerCase()) ?? a.coverUrl,
        ),
      ),
    );
    const slotW = (W - 144 - 48) / Math.max(1, topArtists.length);
    topArtists.forEach((art, idx) => {
      const cx = 96 + idx * slotW + slotW / 2;
      const cy = artistsY + 132;
      const r = 52;
      const avatar = artistAvatars[idx];
      if (avatar) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(avatar, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 19px Inter, system-ui, sans-serif";
      const nm = truncateText(ctx, art.artistName, slotW - 16);
      ctx.fillText(nm, cx - ctx.measureText(nm).width / 2, artistsY + 218);

      ctx.fillStyle = idx === 0 ? "#ff6b3d" : "rgba(255,255,255,0.58)";
      ctx.font = "600 17px Inter, system-ui, sans-serif";
      const sub = `${Math.max(1, Math.round(art.seconds / 60))}${isVi ? "p" : "m"} · ${art.sharePct}%`;
      ctx.fillText(sub, cx - ctx.measureText(sub).width / 2, artistsY + 246);
    });

    // Footer
    const eqLabel = formatEqPresetName(summary.soundDna.topEqPreset, isVi);
    ctx.fillStyle = "rgba(255, 255, 255, 0.50)";
    ctx.font = "500 18px Inter, system-ui, sans-serif";
    ctx.fillText(
      `mussy.app · ${summary.soundDna.topCodec} · 8D ${summary.soundDna.eightDPct}% · ${eqLabel}`,
      72,
      1278,
    );
    const peakRight = isVi
      ? `Cao điểm: ${summary.peakHour}:00`
      : `Peak hour: ${summary.peakHour}:00`;
    ctx.fillText(
      peakRight,
      W - 72 - ctx.measureText(peakRight).width,
      1278,
    );

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Canvas export failed"));
        },
        "image/png",
        1,
      );
    });
  } finally {
    for (const revoke of loadedCleanups) {
      try {
        revoke();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
