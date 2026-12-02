"use client";

import { Link } from "@/lib/router";
import { useEffect, useState, type CSSProperties } from "react";
import {
  Brain,
  CloudRain,
  Disc3,
  Guitar,
  Headphones,
  Heart,
  Music2,
  Piano,
  Sparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { GenreItem } from "@/components/catalog/HomeView";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import type { PlayerTrack } from "@/types/player";

interface GenreStyle {
  gradient: string;
  icon: LucideIcon;
  titleVi: string;
  taglineVi: string;
  taglineEn: string;
  searchQueryVi: string;
  searchQueryEn: string;
}

const GENRE_STYLES: Record<string, GenreStyle> = {
  ambient: {
    gradient: "from-[#ff6b3d] via-[#e64a19] to-[#87260b]",
    icon: CloudRain,
    titleVi: "Nhạc Thư Giãn",
    taglineVi: "Không gian tĩnh lặng",
    taglineEn: "Atmospheric",
    searchQueryVi: "nhạc chill thư giãn nhẹ nhàng",
    searchQueryEn: "ambient chill music",
  },
  lofi: {
    gradient: "from-[#f59e0b] via-[#d97706] to-[#78350f]",
    icon: Headphones,
    titleVi: "Lo-Fi Chill",
    taglineVi: "Thư giãn nhẹ nhàng",
    taglineEn: "Chill Beats",
    searchQueryVi: "nhạc lofi chill việt nam",
    searchQueryEn: "lofi chill beats",
  },
  synthwave: {
    gradient: "from-[#ec4899] via-[#9333ea] to-[#4c1d95]",
    icon: Sparkles,
    titleVi: "Indie & V-Pop",
    taglineVi: "Giai điệu trẻ trung",
    taglineEn: "Retro Neon",
    searchQueryVi: "nhạc indie việt nam hay nhất",
    searchQueryEn: "synthwave retro music",
  },
  electronic: {
    gradient: "from-[#3b82f6] via-[#2563eb] to-[#1e1b4b]",
    icon: Zap,
    titleVi: "EDM & Remix",
    taglineVi: "Nhịp điệu sôi động",
    taglineEn: "High Energy",
    searchQueryVi: "nhạc edm remix việt nam",
    searchQueryEn: "electronic dance music",
  },
  instrumental: {
    gradient: "from-[#10b981] via-[#0d9488] to-[#115e59]",
    icon: Piano,
    titleVi: "Nhạc Không Lời",
    taglineVi: "Piano & hòa tấu",
    taglineEn: "Pure Melody",
    searchQueryVi: "nhạc không lời piano thư giãn",
    searchQueryEn: "instrumental piano music",
  },
  focus: {
    gradient: "from-[#06b6d4] via-[#0284c7] to-[#0c4a6e]",
    icon: Brain,
    titleVi: "Tập Trung",
    taglineVi: "Học bài & làm việc",
    taglineEn: "Flow State",
    searchQueryVi: "nhạc tập trung học bài lofi",
    searchQueryEn: "deep focus study music",
  },
  downtempo: {
    gradient: "from-[#f43f5e] via-[#e11d48] to-[#881337]",
    icon: Heart,
    titleVi: "Ballad Tâm Trạng",
    taglineVi: "Chậm rãi sâu lắng",
    taglineEn: "Slow Groove",
    searchQueryVi: "nhạc ballad buồn việt nam",
    searchQueryEn: "downtempo chill music",
  },
  acoustic: {
    gradient: "from-[#22c55e] via-[#15803d] to-[#14532d]",
    icon: Guitar,
    titleVi: "Acoustic Việt",
    taglineVi: "Mộc mạc tự nhiên",
    taglineEn: "Unplugged",
    searchQueryVi: "nhạc acoustic guitar việt nam",
    searchQueryEn: "acoustic unplugged music",
  },
};

const COLLAGE_SLOTS = [
  {
    offset: 2,
    className:
      "right-10 -bottom-3 z-0 h-14 w-14 -rotate-[8deg] scale-90 opacity-80 group-hover:-rotate-[14deg] group-hover:-translate-x-1 group-hover:-translate-y-0.5 sm:right-12 sm:h-16 sm:w-16",
  },
  {
    offset: 1,
    className:
      "right-4 -bottom-2 z-10 h-[62px] w-[62px] rotate-[6deg] scale-95 opacity-95 group-hover:rotate-[2deg] group-hover:-translate-y-1 sm:right-5 sm:h-[70px] sm:w-[70px]",
  },
  {
    offset: 0,
    className:
      "-right-1.5 -bottom-2.5 z-20 h-[66px] w-[66px] rotate-[18deg] group-hover:rotate-[11deg] group-hover:scale-105 group-hover:-translate-y-1 sm:h-[74px] sm:w-[74px]",
  },
] as const;

// Client-side memory cache so navigating between Home & Explore never refetches genre covers
const clientGenreCoversCache: Partial<Record<"vi" | "en", Record<string, string[]>>> = {};

export function GenreCardsGrid({
  genres,
  className,
}: {
  genres: GenreItem[];
  sampleTracks?: PlayerTrack[];
  className?: string;
}) {
  const { language } = useTranslation();
  const [fetchedByLang, setFetchedByLang] = useState<
    Partial<Record<"vi" | "en", Record<string, string[]>>>
  >({});

  useEffect(() => {
    if (process.env.NODE_ENV === "test") return;
    if (clientGenreCoversCache[language]) return;

    let active = true;
    const controller = new AbortController();

    fetch(`/api/catalog/genre-covers?lang=${language}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: { covers?: Record<string, string[]> } } | null) => {
        if (!active) return;
        const map = json?.data?.covers;
        if (map && typeof map === "object") {
          clientGenreCoversCache[language] = map;
          setFetchedByLang((prev) => ({ ...prev, [language]: map }));
        }
      })
      .catch(() => {
        // Keep clean icon sleeves if offline
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [language]);

  const coversBySlug =
    clientGenreCoversCache[language] ?? fetchedByLang[language] ?? {};

  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", className)}>
      {genres.map((genre, idx) => {
        const stylePreset = GENRE_STYLES[genre.slug];
        const GenreIcon = stylePreset?.icon ?? Music2;
        const displayName =
          language === "vi" && stylePreset ? stylePreset.titleVi : genre.name;
        const searchQuery = stylePreset
          ? language === "vi"
            ? stylePreset.searchQueryVi
            : stylePreset.searchQueryEn
          : language === "vi"
            ? `nhạc ${genre.name} việt nam`
            : genre.name;
        const tagline = stylePreset
          ? language === "vi"
            ? stylePreset.taglineVi
            : stylePreset.taglineEn
          : language === "vi"
            ? "Khám phá ngay"
            : "Explore";
        const genreCovers = coversBySlug[genre.slug] ?? [];

        return (
          <Link
            key={genre.id}
            href={`/search?q=${encodeURIComponent(searchQuery)}`}
            style={
              {
                "--stagger-i": idx,
                ...(stylePreset
                  ? undefined
                  : {
                      background: `linear-gradient(135deg, ${genre.color_hex} 0%, #18181b 100%)`,
                    }),
              } as CSSProperties
            }
            className={cn(
              "animate-stagger-item mussy-focus-ring group relative flex h-28 flex-col justify-between overflow-hidden rounded-[14px] p-3.5 text-white ring-1 ring-inset ring-white/15 shadow-[0_12px_26px_-14px_rgba(0,0,0,0.45)] transition-[transform,box-shadow,filter] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] hover:-translate-y-1 hover:brightness-105 hover:shadow-[0_18px_32px_-12px_rgba(0,0,0,0.55)] active:scale-[0.98] sm:h-30 sm:p-4",
              stylePreset ? cn("bg-gradient-to-br", stylePreset.gradient) : undefined,
            )}
          >
            {/* Subtle top-left specular sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -left-8 h-24 w-24 rounded-full bg-white/20 blur-xl transition-transform duration-[var(--duration-medium)] group-hover:scale-125"
            />

            <div className="relative z-30 flex max-w-[66%] flex-col gap-1">
              <span className="inline-flex w-fit items-center rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white/90 backdrop-blur-sm">
                {tagline}
              </span>
            </div>

            <span className="relative z-30 max-w-[58%] truncate text-[16px] font-bold tracking-tight text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)] sm:text-[17px]">
              {displayName}
            </span>

            {/* 3-card fanned artwork collage strictly matched to this genre */}
            {COLLAGE_SLOTS.map((slot) => {
              const coverUrl = genreCovers[slot.offset] ?? null;
              return (
                <div
                  key={slot.offset}
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute overflow-hidden rounded-[10px] border border-white/30 bg-black/25 shadow-[0_10px_22px_rgba(0,0,0,0.48)] transition-transform duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)]",
                    slot.className,
                  )}
                >
                  {coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={coverUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-black/20 backdrop-blur-sm">
                      {slot.offset === 0 ? (
                        <GenreIcon size={22} strokeWidth={1.75} className="text-white/80" />
                      ) : (
                        <Disc3 size={18} strokeWidth={1.5} className="text-white/45" />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Link>
        );
      })}
    </div>
  );
}
