import { beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import { fetchMussyReleases, parseGitHubReleases } from "@/lib/github-releases";
import type { GitHubReleaseApiItem } from "@/types/release";

describe("github-releases parser & fetcher", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("extracts .exe and .msi installer assets while ignoring .sig and updater bundles", () => {
    const mockApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.3",
        name: "Mussy v1.0.3",
        body: "Release notes for 1.0.3",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.3",
        published_at: "2026-12-02T12:35:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.3_x64-setup.exe.sig",
            browser_download_url: "https://example.com/setup.exe.sig",
            size: 512,
            download_count: 3,
          },
          {
            name: "Mussy_1.0.3_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.3_x64-setup.exe",
            size: 9_840_000,
            download_count: 120,
          },
          {
            name: "Mussy_1.0.3_x64_en-US.msi.sig",
            browser_download_url: "https://example.com/app.msi.sig",
            size: 512,
            download_count: 1,
          },
          {
            name: "Mussy_1.0.3_x64_en-US.msi",
            browser_download_url: "https://example.com/Mussy_1.0.3_x64_en-US.msi",
            size: 11_200_000,
            download_count: 45,
          },
          {
            name: "latest.json",
            browser_download_url: "https://example.com/latest.json",
            size: 800,
            download_count: 500,
          },
        ],
      },
    ];

    const parsed = parseGitHubReleases(mockApi, CURATED_RELEASES);
    const v103 = parsed.find((r) => r.tag === "v1.0.3");

    expect(v103).toBeDefined();
    expect(v103?.assets.exe?.url).toBe("https://example.com/Mussy_1.0.3_x64-setup.exe");
    expect(v103?.assets.exe?.sizeBytes).toBe(9_840_000);
    expect(v103?.assets.msi?.url).toBe("https://example.com/Mussy_1.0.3_x64_en-US.msi");
    expect(v103?.assets.msi?.sizeBytes).toBe(11_200_000);
    // Counts only real installer downloads (120 + 45), not latest.json or .sig
    expect(v103?.totalDownloads).toBe(165);
    // Keeps curated bilingual details
    expect(v103?.changes.length).toBeGreaterThanOrEqual(3);
  });

  it("prepends unseen newer versions (e.g. v1.0.5) automatically as latest", () => {
    const mockApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.5",
        name: "Mussy v1.0.5 — Audio Equalizer",
        body: "- Added 10-band studio equalizer\n- Fixed tray icon tooltip on Windows 11",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.5",
        published_at: "2026-12-10T09:00:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.5_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.5_x64-setup.exe",
            size: 10_100_000,
            download_count: 14,
          },
        ],
      },
    ];

    const parsed = parseGitHubReleases(mockApi, CURATED_RELEASES);

    expect(parsed[0]?.tag).toBe("v1.0.5");
    expect(parsed[0]?.isLatest).toBe(true);
    expect(parsed[0]?.isLiveAutoDetected).toBe(true);
    expect(parsed[0]?.changes).toHaveLength(2);
    expect(parsed[0]?.assets.exe?.url).toBe("https://example.com/Mussy_1.0.5_x64-setup.exe");
    expect(parsed[1]?.tag).toBe("v1.0.4");
    expect(parsed[1]?.isLatest).toBe(false);
  });

  it("falls back cleanly to curated releases when GitHub API returns 403 or network fails", async () => {
    const failingFetch = vi.fn().mockRejectedValue(new Error("Network offline"));

    const result = await fetchMussyReleases({
      forceRefresh: true,
      fetchImpl: failingFetch as unknown as typeof fetch,
    });

    expect(result.source).toBe("fallback");
    expect(result.releases).toHaveLength(CURATED_RELEASES.length);
    expect(result.releases[0]?.tag).toBe("v1.0.4");
  });
});
