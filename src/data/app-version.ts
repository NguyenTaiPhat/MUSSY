export const CURRENT_APP_VERSION = "1.0.35";
export const CURRENT_APP_TAG = `v${CURRENT_APP_VERSION}`;
export const CHANGELOG_SEEN_STORAGE_KEY = "mussy:last-seen-changelog:v1";

const GIT_COMMIT_PREFIX_RE =
  /^(?:release:\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\s*|release\([^)]*\):\s*|(?:chore|feat|fix|polish|refactor)(?:\([^)]*\))?:\s*)/i;

function cleanUpdateNoteLine(rawLine: string): string {
  const withoutBullet = rawLine.replace(/^([-*•]|\d+\.)\s+/, "").trim();
  const withoutPrefix = withoutBullet.replace(GIT_COMMIT_PREFIX_RE, "").trim();
  if (!withoutPrefix) return "";
  return withoutPrefix.charAt(0).toUpperCase() + withoutPrefix.slice(1);
}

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
    .map(cleanUpdateNoteLine)
    .filter(Boolean)
    .slice(0, 6);
}
