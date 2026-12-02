import {
  CURATED_RELEASES,
  GITHUB_API_RELEASES_URL,
  GITHUB_LATEST_RELEASE_URL,
} from "@/data/releases-fallback";
import type {
  ChangeCategory,
  GitHubReleaseApiItem,
  GitHubReleaseAssetApi,
  ReleaseAsset,
  ReleaseChangeItem,
  ReleaseEntry,
  ReleasesResult,
} from "@/types/release";

const CACHE_KEY = "mussy-landing:releases:v1";
const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;

interface CachedReleasesPayload {
  syncedAt: string;
  releases: ReleaseEntry[];
}

function normalizeTag(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith("v") ? trimmed : `v${trimmed}`;
}

function stripVersionPrefix(tag: string): string {
  return tag.trim().replace(/^v/i, "");
}

function compareSemverDesc(a: string, b: string): number {
  const pa = stripVersionPrefix(a)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const pb = stripVersionPrefix(b)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function pickInstallerAsset(
  assets: GitHubReleaseAssetApi[],
  format: "exe" | "msi",
): ReleaseAsset | null {
  const ext = `.${format}`;
  const candidates = assets.filter((asset) => {
    const lower = asset.name.toLowerCase();
    if (
      lower.endsWith(".sig") ||
      lower.endsWith(".zip") ||
      lower.endsWith(".json") ||
      lower.endsWith(".blockmap")
    ) {
      return false;
    }
    return lower.endsWith(ext);
  });

  if (candidates.length === 0) return null;

  const preferred =
    format === "exe"
      ? candidates.find((a) => a.name.toLowerCase().includes("setup")) ?? candidates[0]
      : candidates[0];

  if (!preferred) return null;

  return {
    name: preferred.name,
    url: preferred.browser_download_url,
    sizeBytes: typeof preferred.size === "number" && preferred.size > 0 ? preferred.size : null,
    downloadCount: typeof preferred.download_count === "number" ? preferred.download_count : 0,
    format,
  };
}

function inferCategory(text: string): ChangeCategory {
  const lower = text.toLowerCase();
  if (/(fix|sửa|khắc phục|bug|lỗi|patch|resolve|clamp|prevent)/.test(lower)) {
    return "fix";
  }
  if (/(ui|giao diện|theme|sáng|tối|animation|layout|card|shelf|hero|icon|visual|design)/.test(lower)) {
    return "ui";
  }
  if (/(installer|nsis|msi|updater|rust|tauri|ci|build|system|hệ thống|cập nhật tự động)/.test(lower)) {
    return "system";
  }
  return "feature";
}

function parseReleaseBodyToChanges(body: string | null): ReleaseChangeItem[] {
  if (!body || !body.trim()) {
    return [
      {
        category: "system",
        text: {
          vi: "Bản phát hành mới cho Windows kèm cải tiến hiệu năng và độ ổn định.",
          en: "New Windows release with stability and performance refinements.",
        },
      },
    ];
  }

  const cleanedBody = body.replace(/`([^`]+)`/g, "$1");

  const lines = cleanedBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^([-*•]|\d+\.)\s+/.test(line))
    .map((line) => line.replace(/^([-*•]|\d+\.)\s+/, "").trim())
    .filter(Boolean);

  if (lines.length === 0) {
    const compact = cleanedBody.replace(/\s+/g, " ").trim().slice(0, 220);
    return [
      {
        category: inferCategory(compact),
        text: { vi: compact, en: compact },
      },
    ];
  }

  return lines.slice(0, 8).map((line) => ({
    category: inferCategory(line),
    text: { vi: line, en: line },
  }));
}

export function parseGitHubReleases(
  rawReleases: GitHubReleaseApiItem[],
  fallback: ReleaseEntry[] = CURATED_RELEASES,
): ReleaseEntry[] {
  const curatedByTag = new Map<string, ReleaseEntry>();
  for (const item of fallback) {
    curatedByTag.set(normalizeTag(item.tag).toLowerCase(), item);
  }

  const mergedByTag = new Map<string, ReleaseEntry>();

  for (const item of fallback) {
    mergedByTag.set(normalizeTag(item.tag).toLowerCase(), {
      ...item,
      isLatest: false,
    });
  }

  for (const raw of rawReleases) {
    if (raw.draft || raw.prerelease || !raw.tag_name) continue;
    const tag = normalizeTag(raw.tag_name);
    const key = tag.toLowerCase();
    const version = stripVersionPrefix(tag);
    const exeAsset = pickInstallerAsset(raw.assets ?? [], "exe");
    const msiAsset = pickInstallerAsset(raw.assets ?? [], "msi");
    const liveDownloads = (exeAsset?.downloadCount ?? 0) + (msiAsset?.downloadCount ?? 0);

    const curated = curatedByTag.get(key);
    if (curated) {
      mergedByTag.set(key, {
        ...curated,
        publishedAt: raw.published_at || curated.publishedAt,
        htmlUrl: raw.html_url || curated.htmlUrl,
        assets: {
          exe: exeAsset ?? curated.assets.exe,
          msi: msiAsset ?? curated.assets.msi,
        },
        totalDownloads: liveDownloads,
        rawNotes: raw.body ?? undefined,
        isLatest: false,
      });
    } else {
      const parsedChanges = parseReleaseBodyToChanges(raw.body);
      const displayTitle = raw.name?.trim() || `Mussy ${tag}`;
      const summaryText =
        parsedChanges[0]?.text.vi ??
        "Phiên bản mới vừa được phát hành trên GitHub Releases.";
      mergedByTag.set(key, {
        version,
        tag,
        publishedAt: raw.published_at || new Date().toISOString(),
        title: { vi: displayTitle, en: displayTitle },
        summary: { vi: summaryText, en: summaryText },
        highlights: parsedChanges.slice(0, 3).map((c) => c.text),
        changes: parsedChanges,
        htmlUrl: raw.html_url || GITHUB_LATEST_RELEASE_URL,
        assets: {
          exe: exeAsset,
          msi: msiAsset,
        },
        totalDownloads: liveDownloads,
        isLatest: false,
        isLiveAutoDetected: true,
        rawNotes: raw.body ?? undefined,
      });
    }
  }

  const sorted = Array.from(mergedByTag.values()).sort((a, b) => {
    const semverOrder = compareSemverDesc(a.tag, b.tag);
    if (semverOrder !== 0) return semverOrder;
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });

  return sorted.map((entry, idx) => ({
    ...entry,
    isLatest: idx === 0,
  }));
}

function readCachedReleases(): CachedReleasesPayload | null {
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedReleasesPayload;
    if (!parsed || !Array.isArray(parsed.releases) || !parsed.syncedAt) return null;
    const age = Date.now() - new Date(parsed.syncedAt).getTime();
    if (age > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedReleases(payload: CachedReleasesPayload): void {
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export async function fetchMussyReleases(options?: {
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<ReleasesResult> {
  if (!options?.forceRefresh) {
    const cached = readCachedReleases();
    if (cached && cached.releases.length > 0) {
      return {
        releases: cached.releases,
        source: "cache",
        syncedAt: cached.syncedAt,
      };
    }
  }

  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return {
      releases: CURATED_RELEASES,
      source: "fallback",
      syncedAt: null,
    };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetchFn(GITHUB_API_RELEASES_URL, {
      headers: {
        Accept: "application/vnd.github+json",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        releases: CURATED_RELEASES,
        source: "fallback",
        syncedAt: null,
      };
    }

    const raw = (await response.json()) as GitHubReleaseApiItem[];
    if (!Array.isArray(raw) || raw.length === 0) {
      return {
        releases: CURATED_RELEASES,
        source: "fallback",
        syncedAt: null,
      };
    }

    const releases = parseGitHubReleases(raw, CURATED_RELEASES);
    const syncedAt = new Date().toISOString();
    writeCachedReleases({ releases, syncedAt });

    return {
      releases,
      source: "live",
      syncedAt,
    };
  } catch {
    return {
      releases: CURATED_RELEASES,
      source: "fallback",
      syncedAt: null,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function triggerDirectDownload(url: string, filename?: string): void {
  const link = document.createElement("a");
  link.href = url;
  if (filename) {
    link.download = filename;
  }
  link.rel = "noopener noreferrer";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
