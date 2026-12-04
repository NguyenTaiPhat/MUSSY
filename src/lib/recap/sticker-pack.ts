import type { RecapSummary } from "@/stores/listening-stats-store";

export type RecapThemeId = "aurora" | "ember" | "midnight" | "vintage";

export interface RecapTheme {
  id: RecapThemeId;
  vi: string;
  en: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  accent: string;
  glow: string;
  ink: string;
  muted: string;
  cardBg: string;
}

export const RECAP_THEMES: Record<RecapThemeId, RecapTheme> = {
  aurora: {
    id: "aurora",
    vi: "Aurora Tím",
    en: "Violet Aurora",
    bgStart: "#1c1033",
    bgMid: "#2c144b",
    bgEnd: "#0d0b14",
    accent: "#d946ef",
    glow: "rgba(217, 70, 239, 0.35)",
    ink: "#ffffff",
    muted: "rgba(255, 255, 255, 0.68)",
    cardBg: "rgba(255, 255, 255, 0.08)",
  },
  ember: {
    id: "ember",
    vi: "Cam Mussy",
    en: "Mussy Ember",
    bgStart: "#2a120a",
    bgMid: "#441c0d",
    bgEnd: "#0f0b0a",
    accent: "#ff6b3d",
    glow: "rgba(255, 107, 61, 0.38)",
    ink: "#ffffff",
    muted: "rgba(255, 255, 255, 0.72)",
    cardBg: "rgba(255, 255, 255, 0.08)",
  },
  midnight: {
    id: "midnight",
    vi: "Đêm Tối Giản",
    en: "Midnight Minimal",
    bgStart: "#0f172a",
    bgMid: "#1e293b",
    bgEnd: "#09090b",
    accent: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.32)",
    ink: "#ffffff",
    muted: "rgba(255, 255, 255, 0.68)",
    cardBg: "rgba(255, 255, 255, 0.07)",
  },
  vintage: {
    id: "vintage",
    vi: "Film Vintage",
    en: "Vintage Film",
    bgStart: "#f5efe2",
    bgMid: "#ebe1cd",
    bgEnd: "#dfd2ba",
    accent: "#c2410c",
    glow: "rgba(194, 65, 12, 0.18)",
    ink: "#1c1917",
    muted: "rgba(28, 25, 23, 0.66)",
    cardBg: "rgba(28, 25, 23, 0.07)",
  },
};

export interface RecapStickerDef {
  id: string;
  labelVi: string;
  labelEn: string;
  category: "retro" | "vibe" | "stamp";
  kind: "icon" | "stamp";
  emojiOrIcon: string;
  text?: string;
  bg: string;
  color: string;
}

export const RECAP_STICKER_PACK: RecapStickerDef[] = [
  {
    id: "vinyl",
    labelVi: "Đĩa than",
    labelEn: "Vinyl",
    category: "retro",
    kind: "icon",
    emojiOrIcon: "💿",
    bg: "#18181b",
    color: "#ffffff",
  },
  {
    id: "cassette",
    labelVi: "Cassette",
    labelEn: "Cassette",
    category: "retro",
    kind: "icon",
    emojiOrIcon: "📼",
    bg: "#27272a",
    color: "#fbbf24",
  },
  {
    id: "headphones",
    labelVi: "Tai nghe",
    labelEn: "Headphones",
    category: "retro",
    kind: "icon",
    emojiOrIcon: "🎧",
    bg: "#1e293b",
    color: "#38bdf8",
  },
  {
    id: "notes",
    labelVi: "Giai điệu",
    labelEn: "Notes",
    category: "retro",
    kind: "icon",
    emojiOrIcon: "🎵",
    bg: "#311038",
    color: "#f472b6",
  },
  {
    id: "sparkle",
    labelVi: "Lấp lánh",
    labelEn: "Sparkles",
    category: "vibe",
    kind: "icon",
    emojiOrIcon: "✨",
    bg: "#2e1065",
    color: "#fde047",
  },
  {
    id: "crown",
    labelVi: "Top 1",
    labelEn: "Crown",
    category: "vibe",
    kind: "icon",
    emojiOrIcon: "👑",
    bg: "#451a03",
    color: "#fbbf24",
  },
  {
    id: "fire",
    labelVi: "Cháy hết mình",
    labelEn: "Fire",
    category: "vibe",
    kind: "icon",
    emojiOrIcon: "🔥",
    bg: "#431407",
    color: "#ff6b3d",
  },
  {
    id: "moon",
    labelVi: "Cú đêm",
    labelEn: "Night Owl",
    category: "vibe",
    kind: "icon",
    emojiOrIcon: "🌙",
    bg: "#0f172a",
    color: "#93c5fd",
  },
  {
    id: "stamp-repeat",
    labelVi: "ON REPEAT",
    labelEn: "ON REPEAT",
    category: "stamp",
    kind: "stamp",
    emojiOrIcon: "",
    text: "ON REPEAT",
    bg: "#ff6b3d",
    color: "#ffffff",
  },
  {
    id: "stamp-top1",
    labelVi: "TOP 1 VIBE",
    labelEn: "TOP 1 VIBE",
    category: "stamp",
    kind: "stamp",
    emojiOrIcon: "",
    text: "TOP 1 VIBE",
    bg: "#facc15",
    color: "#111827",
  },
  {
    id: "stamp-club",
    labelVi: "MUSSY CLUB",
    labelEn: "MUSSY CLUB",
    category: "stamp",
    kind: "stamp",
    emojiOrIcon: "",
    text: "MUSSY CLUB",
    bg: "#e879f9",
    color: "#1a0626",
  },
  {
    id: "stamp-hifi",
    labelVi: "PURE AUDIO",
    labelEn: "PURE AUDIO",
    category: "stamp",
    kind: "stamp",
    emojiOrIcon: "",
    text: "PURE AUDIO",
    bg: "#38bdf8",
    color: "#082f49",
  },
];

export interface PlacedSticker {
  uid: string;
  stickerId: string;
  xPct: number;
  yPct: number;
  rotation: number;
  scale: number;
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

function truncateCanvasText(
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

async function loadImageCorsSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function exportRecapCardToPngBlob(options: {
  summary: RecapSummary;
  theme: RecapTheme;
  rangeLabel: string;
  isVi: boolean;
  stickers: PlacedSticker[];
}): Promise<Blob> {
  const { summary, theme, rangeLabel, isVi, stickers } = options;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unsupported");

  // 1. Rich background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(0.5, theme.bgMid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Ambient glow orbs
  const orb1 = ctx.createRadialGradient(220, 260, 20, 220, 260, 520);
  orb1.addColorStop(0, theme.glow);
  orb1.addColorStop(1, "transparent");
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(860, 1020, 20, 860, 1020, 520);
  orb2.addColorStop(0, theme.glow);
  orb2.addColorStop(1, "transparent");
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);

  // 2. Header
  ctx.fillStyle = theme.accent;
  ctx.font = "700 26px Inter, system-ui, sans-serif";
  ctx.fillText("MUSSY RECAP", 72, 92);

  ctx.fillStyle = theme.muted;
  ctx.font = "600 24px Inter, system-ui, sans-serif";
  const rangeWidth = ctx.measureText(rangeLabel).width;
  ctx.fillText(rangeLabel, W - 72 - rangeWidth, 92);

  // Persona headline
  ctx.fillStyle = theme.ink;
  ctx.font = "800 54px Inter, system-ui, sans-serif";
  const personaTitle = isVi ? summary.persona.vi : summary.persona.en;
  ctx.fillText(truncateCanvasText(ctx, personaTitle, W - 144), 72, 168);

  ctx.fillStyle = theme.muted;
  ctx.font = "500 26px Inter, system-ui, sans-serif";
  const personaDesc = isVi ? summary.persona.descVi : summary.persona.descEn;
  ctx.fillText(truncateCanvasText(ctx, personaDesc, W - 144), 72, 212);

  // 3. Stats Row (Total Minutes & Top Artist)
  const mins = Math.max(1, Math.round(summary.totalSeconds / 60));
  const topArtist = summary.topArtists[0]?.artistName ?? "Mussy";

  ctx.fillStyle = theme.cardBg;
  drawRoundedRect(ctx, 72, 250, 450, 132, 24);
  ctx.fill();
  drawRoundedRect(ctx, 558, 250, 450, 132, 24);
  ctx.fill();

  ctx.fillStyle = theme.muted;
  ctx.font = "600 22px Inter, system-ui, sans-serif";
  ctx.fillText(isVi ? "THỜI GIAN NGHE" : "LISTENING TIME", 104, 294);
  ctx.fillText(isVi ? "NGHỆ SĨ HÀNG ĐẦU" : "TOP ARTIST", 590, 294);

  ctx.fillStyle = theme.ink;
  ctx.font = "800 44px Inter, system-ui, sans-serif";
  ctx.fillText(
    isVi ? `${mins} phút` : `${mins} mins`,
    104,
    350,
  );
  ctx.fillText(truncateCanvasText(ctx, topArtist, 390), 590, 350);

  // 4. Top #1 Spotlight Cover + Top Tracks Card
  ctx.fillStyle = theme.cardBg;
  drawRoundedRect(ctx, 72, 412, W - 144, 720, 32);
  ctx.fill();

  const top1 = summary.topTracks[0];
  if (top1) {
    if (top1.coverUrl) {
      const img = await loadImageCorsSafe(top1.coverUrl);
      if (img) {
        ctx.save();
        drawRoundedRect(ctx, 108, 448, 176, 176, 22);
        ctx.clip();
        ctx.drawImage(img, 108, 448, 176, 176);
        ctx.restore();
      }
    }
    ctx.fillStyle = theme.accent;
    ctx.font = "700 21px Inter, system-ui, sans-serif";
    ctx.fillText(isVi ? "BÀI HÁT NGHE NHIỀU NHẤT" : "TOP TRACK", 312, 488);

    ctx.fillStyle = theme.ink;
    ctx.font = "800 40px Inter, system-ui, sans-serif";
    ctx.fillText(truncateCanvasText(ctx, top1.title, 630), 312, 544);

    ctx.fillStyle = theme.muted;
    ctx.font = "600 28px Inter, system-ui, sans-serif";
    ctx.fillText(truncateCanvasText(ctx, top1.artistName, 630), 312, 592);
  }

  // Top 5 list
  summary.topTracks.forEach((tr, i) => {
    const rowY = 678 + i * 86;
    ctx.fillStyle = i === 0 ? theme.accent : theme.muted;
    ctx.font = "800 28px Inter, system-ui, sans-serif";
    ctx.fillText(`0${i + 1}`, 112, rowY);

    ctx.fillStyle = theme.ink;
    ctx.font = "700 28px Inter, system-ui, sans-serif";
    ctx.fillText(truncateCanvasText(ctx, tr.title, 560), 178, rowY - 2);

    ctx.fillStyle = theme.muted;
    ctx.font = "500 22px Inter, system-ui, sans-serif";
    ctx.fillText(truncateCanvasText(ctx, tr.artistName, 560), 178, rowY + 30);

    const trMins = Math.max(1, Math.round(tr.seconds / 60));
    const durLabel = isVi ? `${trMins}p` : `${trMins}m`;
    ctx.font = "600 22px Inter, system-ui, sans-serif";
    const dw = ctx.measureText(durLabel).width;
    ctx.fillText(durLabel, W - 112 - dw, rowY + 6);
  });

  // 5. Footer Watermark
  ctx.fillStyle = theme.muted;
  ctx.font = "600 22px Inter, system-ui, sans-serif";
  ctx.fillText("mussy.app · Windows Hi-Fi Player", 72, H - 72);

  // 6. User-placed Stickers
  for (const st of stickers) {
    const def = RECAP_STICKER_PACK.find((s) => s.id === st.stickerId);
    if (!def) continue;
    const cx = (st.xPct / 100) * W;
    const cy = (st.yPct / 100) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((st.rotation * Math.PI) / 180);
    ctx.scale(st.scale, st.scale);

    if (def.kind === "stamp" && def.text) {
      ctx.font = "800 30px Inter, system-ui, sans-serif";
      const tw = ctx.measureText(def.text).width;
      const pw = tw + 44;
      const ph = 58;
      ctx.fillStyle = def.bg;
      drawRoundedRect(ctx, -pw / 2, -ph / 2, pw, ph, 16);
      ctx.fill();
      ctx.fillStyle = def.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(def.text, 0, 2);
    } else {
      ctx.fillStyle = def.bg;
      drawRoundedRect(ctx, -46, -46, 92, 92, 26);
      ctx.fill();
      ctx.font = "50px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(def.emojiOrIcon, 0, 4);
    }
    ctx.restore();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export PNG"));
    }, "image/png");
  });
}
