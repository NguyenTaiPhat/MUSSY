export const CURRENT_APP_VERSION = "1.0.31";
export const CURRENT_APP_TAG = `v${CURRENT_APP_VERSION}`;
export const CHANGELOG_SEEN_STORAGE_KEY = "mussy:last-seen-changelog:v1";

/**
 * Extracts clean bullet lines from raw GitHub / Tauri updater release notes markdown.
 */
export function parseUpdateNotesLines(rawNotes: string | null | undefined): string[] {
  if (!rawNotes || !rawNotes.trim()) return [];
  return rawNotes
    .replace(/`([^`]+)`/g, "$1")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line || line.startsWith("#")) return false;
      const lower = line.toLowerCase();
      if (
        lower.startsWith("tải file .exe") ||
        lower.startsWith("download .exe") ||
        lower.startsWith("cập nhật mussy cho windows.")
      ) {
        return false;
      }
      return true;
    })
    .map((line) => line.replace(/^([-*•]|\d+\.)\s+/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
}
