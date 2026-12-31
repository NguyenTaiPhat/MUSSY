export type ChangeCategory = "feature" | "ui" | "fix" | "system";

export interface LocalizedText {
  vi: string;
  en: string;
}

export interface ReleaseAsset {
  name: string;
  url: string;
  sizeBytes: number | null;
  downloadCount: number;
  format: "exe" | "msi" | "apk";
}

export interface ReleaseChangeItem {
  category: ChangeCategory;
  text: LocalizedText;
}

export interface ReleaseEntry {
  version: string;
  tag: string;
  publishedAt: string;
  title: LocalizedText;
  summary: LocalizedText;
  highlights: LocalizedText[];
  changes: ReleaseChangeItem[];
  htmlUrl: string;
  assets: {
    exe: ReleaseAsset | null;
    msi: ReleaseAsset | null;
    apk?: ReleaseAsset | null;
  };
  totalDownloads: number;
  isLatest: boolean;
  isLiveAutoDetected?: boolean;
  rawNotes?: string;
}

export interface GitHubReleaseAssetApi {
  name: string;
  browser_download_url: string;
  size: number;
  download_count: number;
}

export interface GitHubReleaseApiItem {
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string;
  draft: boolean;
  prerelease: boolean;
  assets: GitHubReleaseAssetApi[];
}

export interface ReleasesResult {
  releases: ReleaseEntry[];
  source: "live" | "cache" | "fallback";
  syncedAt: string | null;
}
