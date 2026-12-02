"use client";

import { Link } from "@/lib/router";
import { useEffect, useState, type FormEvent } from "react";
import { ClipboardPaste, Library, Link2, Loader2, Trash2 } from "lucide-react";
import { TrackRow } from "@/components/catalog/TrackRow";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

const SUPPORTED_SOURCES = [
  "YouTube",
  "YouTube Music",
  "Audius",
  "Archive.org",
  ".mp3 / .wav / .m4a",
] as const;

export function ImportLinkView() {
  const { language, t } = useTranslation();
  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const importedTracks = useUserLibraryStore((s) => s.importedTracks);
  const addImportedTrack = useUserLibraryStore((s) => s.addImportedTrack);
  const removeImportedTrack = useUserLibraryStore((s) => s.removeImportedTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const { toast } = useToast();

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  async function handlePasteClipboard() {
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrl(text.trim());
        setErrorMessage(null);
      }
    } catch {
      // Clipboard read permission denied or unavailable; user can paste manually
    }
  }

  async function importTrack(playImmediately: boolean) {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setErrorMessage(t.pasteUrlFirst);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/tracks/import-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: trimmedUrl,
          title: title.trim() || undefined,
          artist: artist.trim() || undefined,
        }),
      });

      const json = (await response.json().catch(() => null)) as {
        data?: { track?: PlayerTrack } | null;
        error?: { message?: string } | null;
      } | null;

      if (!response.ok || !json?.data?.track) {
        setErrorMessage(json?.error?.message || t.couldNotImportLink);
        return;
      }

      const track = json.data.track;
      addImportedTrack(track);
      if (playImmediately) {
        playTrack(track, [track, ...importedTracks.filter((item) => item.id !== track.id)], 0);
      }
      toast({
        title:
          language === "vi"
            ? playImmediately
              ? `Đã thêm & đang phát "${track.title}"`
              : `Đã lưu "${track.title}" vào thư viện`
            : playImmediately
              ? `Added & playing "${track.title}"`
              : `Saved "${track.title}" to library`,
        tone: "positive",
      });
      setUrl("");
      setTitle("");
      setArtist("");
    } catch {
      setErrorMessage(t.networkErrorValidatingLink);
    } finally {
      setSubmitting(false);
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void importTrack(true);
  };

  return (
    <section className="mx-auto max-w-3xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--accent)] shadow-sm">
            <Link2 size={22} strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
              {t.importModalTitle}
            </h1>
            <p className="text-[14px] text-[var(--text-secondary)]">
              {t.importModalSubtitle}
            </p>
          </div>
        </div>

        <Link
          href="/library?tab=added"
          className="mussy-focus-ring inline-flex h-9 items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          <Library size={15} strokeWidth={1.5} />
          <span>{t.libraryTitle}</span>
        </Link>
      </header>

      <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap gap-1.5">
          {SUPPORTED_SOURCES.map((source) => (
            <span
              key={source}
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/60 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {source}
            </span>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="import-music-url"
                className="block text-[13px] font-medium text-[var(--text-primary)]"
              >
                {t.musicUrlLabel}
              </label>
              <button
                type="button"
                onClick={() => void handlePasteClipboard()}
                className="mussy-focus-ring inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--bg-raised)]"
              >
                <ClipboardPaste size={13} strokeWidth={1.75} />
                <span>{language === "vi" ? "Dán nhanh" : "Paste"}</span>
              </button>
            </div>
            <input
              id="import-music-url"
              aria-label="Music URL"
              type="text"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={t.musicUrlPlaceholder}
              className="mussy-focus-ring h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="import-music-title"
                className="block text-[12px] text-[var(--text-secondary)]"
              >
                {t.customTitleLabel}
              </label>
              <input
                id="import-music-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.autoDetectedIfBlank}
                className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="import-music-artist"
                className="block text-[12px] text-[var(--text-secondary)]"
              >
                {t.artistOptionalLabel}
              </label>
              <input
                id="import-music-artist"
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder={t.autoDetectedIfBlank}
                className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="animate-error-shake rounded-[8px] border border-[var(--status-negative)]/30 bg-[var(--status-negative)]/10 px-3 py-2 text-[12px] text-[var(--status-negative)]"
            >
              {errorMessage}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={submitting}
              onClick={() => void importTrack(false)}
            >
              {t.saveToLibrary}
            </Button>
            <Button type="submit" variant="accent" size="md" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={15} strokeWidth={1.5} className="animate-spin" />
                  <span>{t.resolving}</span>
                </>
              ) : (
                <span>{t.addAndPlay}</span>
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Recently Added Tracks by Link */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
            {t.tabAddedLinks} ({importedTracks.length})
          </h2>
        </div>

        {importedTracks.length === 0 ? (
          <StateCard
            icon={Link2}
            title={t.noAddedLinksYet}
            description={
              language === "vi"
                ? "Dán link YouTube, Audius hoặc file âm thanh ở khung phía trên để thêm và phát ngay."
                : "Paste a YouTube, Audius, or direct audio link above to save and play immediately."
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
            {importedTracks.map((track, index) => (
              <div key={track.id} className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <TrackRow track={track} queue={importedTracks} index={index} />
                </div>
                <button
                  type="button"
                  aria-label={`${language === "vi" ? "Xóa" : "Remove"} ${track.title}`}
                  onClick={() => removeImportedTrack(track.id)}
                  className="mussy-focus-ring mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--status-negative)]"
                >
                  <Trash2 size={14} strokeWidth={1.5} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
