import {
  CURATED_RELEASES,
  GITHUB_API_COMPARE_BASE_URL,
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

const CACHE_KEY = "mussy-landing:releases:v3";
const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;
const MAX_COMPARE_ENRICHMENTS = 3;
const PROXY_RELEASES_URL = "/api/releases";

interface ProxyReleasesResponse {
  source?: "github-api" | "github-atom" | "unavailable";
  releases?: GitHubReleaseApiItem[];
}

interface CachedReleasesPayload {
  syncedAt: string;
  releases: ReleaseEntry[];
}

interface GitHubCompareApiResponse {
  commits?: Array<{
    commit?: {
      message?: string;
    };
  }>;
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

export function isGenericReleaseBody(body: string | null | undefined): boolean {
  if (!body || !body.trim()) return true;
  const cleaned = body.replace(/`([^`]+)`/g, "$1").replace(/\s+/g, " ").trim();
  if (!cleaned) return true;
  if (/^cập nhật mussy cho windows\.?\s*tải file \.exe/i.test(cleaned)) {
    return true;
  }
  if (/^tải file \.exe \(nsis\) hoặc \.msi bên dưới/i.test(cleaned)) {
    return true;
  }
  return false;
}

function parseConventionalLine(rawLine: string): {
  category: ChangeCategory;
  cleanedText: string;
} {
  let text = rawLine
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s*\(v\d+\.\d+\.\d+\)\s*$/i, "")
    .trim();

  let explicitCategory: ChangeCategory | null = null;
  const convMatch = text.match(/^([a-z]+)(?:\(([^)]+)\))?!?:\s*(.+)$/i);

  if (convMatch) {
    const type = convMatch[1]!.toLowerCase();
    const scope = (convMatch[2] ?? "").toLowerCase();
    let rest = convMatch[3]!.trim();

    if (type === "release") {
      rest = rest.replace(/^v?\d+\.\d+\.\d+\s*[-:—]?\s*/i, "").trim();
    }

    if (type === "fix" || type === "bugfix" || type === "hotfix") {
      explicitCategory = "fix";
    } else if (
      type === "style" ||
      type === "polish" ||
      /\b(ui|ux|theme|ambient|artwork|splash|widget)\b/.test(scope)
    ) {
      explicitCategory = "ui";
    } else if (type === "feat") {
      explicitCategory = "feature";
    } else if (
      type === "chore" ||
      type === "build" ||
      type === "ci" ||
      type === "perf" ||
      type === "refactor"
    ) {
      explicitCategory = "system";
    }

    text = rest || text;
  }

  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  return {
    category: explicitCategory ?? inferCategory(text),
    cleanedText: text,
  };
}

function inferCategory(text: string): ChangeCategory {
  const lower = text.toLowerCase();
  if (/(fix|sửa|khắc phục|bug|lỗi|patch|resolve|clamp|prevent|stall|jitter)/.test(lower)) {
    return "fix";
  }
  if (
    /(ui|giao diện|theme|sáng|tối|animation|layout|card|shelf|hero|icon|visual|design|aurora|skeleton|glass|blur)/.test(
      lower,
    )
  ) {
    return "ui";
  }
  if (
    /(installer|nsis|msi|updater|rust|tauri|ci|build|system|hệ thống|cập nhật tự động|vram|gpu)/.test(
      lower,
    )
  ) {
    return "system";
  }
  return "feature";
}

function isInstallerFooterLine(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    lower.startsWith("tải file .exe") ||
    lower.startsWith("cập nhật mussy cho windows. tải file") ||
    lower.startsWith("download .exe")
  );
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

  const bulletLines = cleanedBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^([-*•]|\d+\.)\s+/.test(line))
    .map((line) => line.replace(/^([-*•]|\d+\.)\s+/, "").trim())
    .filter((line) => Boolean(line) && !isInstallerFooterLine(line));

  if (bulletLines.length > 0) {
    return bulletLines.slice(0, 10).map((line) => {
      const { category, cleanedText } = parseConventionalLine(line);
      return {
        category,
        text: { vi: cleanedText, en: cleanedText },
      };
    });
  }

  const nonEmptyLines = cleanedBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => Boolean(line) && !line.startsWith("#") && !isInstallerFooterLine(line));

  const compact = (nonEmptyLines.join(" ") || cleanedBody)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

  const { category, cleanedText } = parseConventionalLine(compact);
  return [
    {
      category,
      text: { vi: cleanedText, en: cleanedText },
    },
  ];
}

const CATEGORY_ORDER: Record<ChangeCategory, number> = {
  feature: 0,
  ui: 1,
  fix: 2,
  system: 3,
};

function commitsToReleaseChanges(messages: string[]): ReleaseChangeItem[] {
  const items: ReleaseChangeItem[] = [];
  const seen = new Set<string>();

  for (const rawMsg of messages) {
    const firstLine = rawMsg.split(/\r?\n/)[0]?.trim() ?? "";
    if (!firstLine) continue;
    if (/^merge\b/i.test(firstLine)) continue;
    if (/^(feat|fix|polish|chore|docs)\(landing\):/i.test(firstLine)) continue;

    const { category, cleanedText } = parseConventionalLine(firstLine);
    if (!cleanedText || seen.has(cleanedText.toLowerCase())) continue;
    seen.add(cleanedText.toLowerCase());
    items.push({
      category,
      text: { vi: cleanedText, en: cleanedText },
    });
  }

  return items
    .sort((a, b) => CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category])
    .slice(0, 10);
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
    // Ignore platform-prefixed release tags (e.g. android-v1.0.0) in the Windows desktop release feed
    if (!/^v?\d+\.\d+\.\d+/i.test(raw.tag_name.trim())) continue;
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

async function enrichGenericLiveReleases(
  releases: ReleaseEntry[],
  fetchFn: typeof fetch,
  signal: AbortSignal,
): Promise<ReleaseEntry[]> {
  const candidates: Array<{ idx: number; tag: string; prevTag: string }> = [];

  for (let i = 0; i < releases.length - 1; i += 1) {
    const current = releases[i]!;
    const prev = releases[i + 1]!;
    if (current.isLiveAutoDetected && isGenericReleaseBody(current.rawNotes)) {
      candidates.push({ idx: i, tag: current.tag, prevTag: prev.tag });
      if (candidates.length >= MAX_COMPARE_ENRICHMENTS) break;
    }
  }

  if (candidates.length === 0) return releases;

  const updated = [...releases];

  await Promise.all(
    candidates.map(async ({ idx, tag, prevTag }) => {
      try {
        const res = await fetchFn(
          `${GITHUB_API_COMPARE_BASE_URL}/${encodeURIComponent(prevTag)}...${encodeURIComponent(tag)}`,
          {
            headers: { Accept: "application/vnd.github+json" },
            signal,
          },
        );
        if (!res.ok) return;
        const data = (await res.json()) as GitHubCompareApiResponse;
        const messages = (data.commits ?? [])
          .map((c) => c.commit?.message ?? "")
          .filter(Boolean)
          .reverse();
        const changes = commitsToReleaseChanges(messages);
        if (changes.length === 0) return;

        const target = updated[idx]!;
        const leadText = changes[0]!.text;
        updated[idx] = {
          ...target,
          title:
            target.title.vi === `Mussy ${target.tag}` ? leadText : target.title,
          summary: leadText,
          highlights: changes.slice(0, 3).map((c) => c.text),
          changes,
        };
      } catch {
        // Ignore individual compare fetch failures silently
      }
    }),
  );

  return updated;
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
    let raw: GitHubReleaseApiItem[] | null = null;
    let shouldEnrichWithCompare = true;

    try {
      const proxyResponse = await fetchFn(PROXY_RELEASES_URL, {
        headers: {
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      const contentType = proxyResponse.headers?.get("content-type") ?? "";
      if (proxyResponse.ok && contentType.includes("application/json")) {
        const payload = (await proxyResponse.json()) as
          | ProxyReleasesResponse
          | GitHubReleaseApiItem[];
        if (Array.isArray(payload) && payload.length > 0) {
          raw = payload;
        } else if (
          !Array.isArray(payload) &&
          Array.isArray(payload?.releases) &&
          payload.releases.length > 0
        ) {
          raw = payload.releases;
          if (payload.source === "github-atom") {
            shouldEnrichWithCompare = false;
          }
        }
      }
    } catch {
      // Proxy unavailable (e.g. static preview or local vite dev); fall back to GitHub API
    }

    if (!raw) {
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

      const apiRaw = (await response.json()) as GitHubReleaseApiItem[];
      if (!Array.isArray(apiRaw) || apiRaw.length === 0) {
        return {
          releases: CURATED_RELEASES,
          source: "fallback",
          syncedAt: null,
        };
      }
      raw = apiRaw;
    }

    const parsed = parseGitHubReleases(raw, CURATED_RELEASES);
    const releases = shouldEnrichWithCompare
      ? await enrichGenericLiveReleases(parsed, fetchFn, controller.signal)
      : parsed;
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
