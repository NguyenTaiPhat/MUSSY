import { beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import {
  fetchMussyReleases,
  isGenericReleaseBody,
  parseGitHubReleases,
} from "@/lib/github-releases";
import type { GitHubReleaseApiItem } from "@/types/release";

describe("github-releases parser & fetcher", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("includes curated bilingual changelogs for v1.0.5 through v1.0.12 without boilerplate", () => {
    const expectedTags = [
      "v1.0.12",
      "v1.0.11",
      "v1.0.10",
      "v1.0.9",
      "v1.0.8",
      "v1.0.7",
      "v1.0.6",
      "v1.0.5",
    ];
    for (const tag of expectedTags) {
      const entry = CURATED_RELEASES.find((r) => r.tag === tag);
      expect(entry, `Missing curated release ${tag}`).toBeDefined();
      expect(entry!.changes.length).toBeGreaterThanOrEqual(2);
      expect(isGenericReleaseBody(entry!.summary.vi)).toBe(false);
    }
  });

  it("detects generic Tauri release boilerplate accurately", () => {
    expect(
      isGenericReleaseBody(
        "Cập nhật Mussy cho Windows. Tải file `.exe` (NSIS) hoặc `.msi` bên dưới, hoặc cập nhật tự động ngay trong ứng dụng.",
      ),
    ).toBe(true);
    expect(
      isGenericReleaseBody("- Added 10-band studio equalizer\n- Fixed tray icon tooltip"),
    ).toBe(false);
  });

  it("extracts .exe and .msi installer assets while ignoring .sig and updater bundles", () => {
    const mockApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.12",
        name: "Mussy v1.0.12",
        body: "Cập nhật Mussy cho Windows. Tải file `.exe` (NSIS) hoặc `.msi` bên dưới, hoặc cập nhật tự động ngay trong ứng dụng.",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.12",
        published_at: "2026-12-04T04:44:13Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.12_x64-setup.exe.sig",
            browser_download_url: "https://example.com/setup.exe.sig",
            size: 512,
            download_count: 3,
          },
          {
            name: "Mussy_1.0.12_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.12_x64-setup.exe",
            size: 9_840_000,
            download_count: 120,
          },
          {
            name: "Mussy_1.0.12_x64_en-US.msi.sig",
            browser_download_url: "https://example.com/app.msi.sig",
            size: 512,
            download_count: 1,
          },
          {
            name: "Mussy_1.0.12_x64_en-US.msi",
            browser_download_url: "https://example.com/Mussy_1.0.12_x64_en-US.msi",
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
    const v1012 = parsed.find((r) => r.tag === "v1.0.12");

    expect(v1012).toBeDefined();
    expect(v1012?.assets.exe?.url).toBe("https://example.com/Mussy_1.0.12_x64-setup.exe");
    expect(v1012?.assets.exe?.sizeBytes).toBe(9_840_000);
    expect(v1012?.assets.msi?.url).toBe("https://example.com/Mussy_1.0.12_x64_en-US.msi");
    expect(v1012?.assets.msi?.sizeBytes).toBe(11_200_000);
    expect(v1012?.totalDownloads).toBe(165);
    expect(v1012?.changes.length).toBeGreaterThanOrEqual(2);
  });

  it("prepends unseen newer versions (e.g. v1.0.13) and categorizes markdown bullet notes", () => {
    const mockApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.13",
        name: "Mussy v1.0.13",
        body: "### Có gì mới\n- feat(audio): Added 10-band studio equalizer\n- fix(tray): Fixed tray icon tooltip on Windows 11\n\nTải file `.exe` (NSIS) hoặc `.msi` bên dưới.",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.13",
        published_at: "2026-12-10T09:00:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.13_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.13_x64-setup.exe",
            size: 10_100_000,
            download_count: 14,
          },
        ],
      },
    ];

    const parsed = parseGitHubReleases(mockApi, CURATED_RELEASES);

    expect(parsed[0]?.tag).toBe("v1.0.13");
    expect(parsed[0]?.isLatest).toBe(true);
    expect(parsed[0]?.isLiveAutoDetected).toBe(true);
    expect(parsed[0]?.changes).toHaveLength(2);
    expect(parsed[0]?.changes[0]?.category).toBe("feature");
    expect(parsed[0]?.changes[0]?.text.vi).toBe("Added 10-band studio equalizer");
    expect(parsed[0]?.changes[1]?.category).toBe("fix");
    expect(parsed[0]?.changes[1]?.text.vi).toBe("Fixed tray icon tooltip on Windows 11");
    expect(parsed[1]?.tag).toBe("v1.0.12");
    expect(parsed[1]?.isLatest).toBe(false);
  });

  it("enriches a future release with generic boilerplate body via GitHub Compare API commits", async () => {
    const mockReleasesApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.13",
        name: "Mussy v1.0.13",
        body: "Cập nhật Mussy cho Windows. Tải file `.exe` (NSIS) hoặc `.msi` bên dưới, hoặc cập nhật tự động ngay trong ứng dụng.",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.13",
        published_at: "2026-12-10T09:00:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.13_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.13_x64-setup.exe",
            size: 10_100_000,
            download_count: 10,
          },
        ],
      },
    ];

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/releases?")) {
        return {
          ok: true,
          json: async () => mockReleasesApi,
        } as Response;
      }
      if (url.includes("/compare/v1.0.12...v1.0.13")) {
        return {
          ok: true,
          json: async () => ({
            commits: [
              { commit: { message: "feat(eq): add 10-band graphic equalizer preset" } },
              { commit: { message: "fix(player): eliminate seek jitter on track resume" } },
            ],
          }),
        } as Response;
      }
      return { ok: false, json: async () => ({}) } as Response;
    });

    const result = await fetchMussyReleases({
      forceRefresh: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result.source).toBe("live");
    expect(result.releases[0]?.tag).toBe("v1.0.13");
    expect(result.releases[0]?.changes).toHaveLength(2);
    expect(result.releases[0]?.changes[0]?.category).toBe("feature");
    expect(result.releases[0]?.changes[0]?.text.vi).toContain("10-band graphic equalizer");
    expect(result.releases[0]?.changes[1]?.category).toBe("fix");
  });

  it("falls back cleanly to curated releases when GitHub API returns 403 or network fails", async () => {
    const failingFetch = vi.fn().mockRejectedValue(new Error("Network offline"));

    const result = await fetchMussyReleases({
      forceRefresh: true,
      fetchImpl: failingFetch as unknown as typeof fetch,
    });

    expect(result.source).toBe("fallback");
    expect(result.releases).toHaveLength(CURATED_RELEASES.length);
    expect(result.releases[0]?.tag).toBe("v1.0.12");
  });
});
