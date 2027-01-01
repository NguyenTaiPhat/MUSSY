import { beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import {
  fetchMussyReleases,
  isGenericReleaseBody,
  parseGitHubReleases,
} from "@/lib/github-releases";
import type { GitHubReleaseApiItem } from "@/types/release";
import { parseReleasesAtom } from "../../api/releases";

describe("github-releases parser & fetcher", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("includes curated bilingual changelogs for v1.0.5 through v1.0.36 without boilerplate", () => {
    for (let patch = 5; patch <= 36; patch += 1) {
      const tag = `v1.0.${patch}`;
      const entry = CURATED_RELEASES.find((r) => r.tag === tag);
      expect(entry, `Missing curated release ${tag}`).toBeDefined();
      expect(entry!.changes.length).toBeGreaterThanOrEqual(2);
      expect(isGenericReleaseBody(entry!.summary.vi)).toBe(false);
    }
    expect(CURATED_RELEASES[0]?.tag).toBe("v1.0.36");
    expect(CURATED_RELEASES[0]?.isLatest).toBe(true);
    expect(CURATED_RELEASES[1]?.tag).toBe("v1.0.35");
    expect(CURATED_RELEASES[1]?.isLatest).toBe(false);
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

  it("prepends unseen newer versions (e.g. v1.0.99) and categorizes markdown bullet notes", () => {
    const mockApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.99",
        name: "Mussy v1.0.99",
        body: "### Có gì mới\n- feat(audio): Added 10-band studio equalizer\n- fix(tray): Fixed tray icon tooltip on Windows 11\n\nTải file `.exe` (NSIS) hoặc `.msi` bên dưới.",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.99",
        published_at: "2026-12-10T09:00:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.99_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.99_x64-setup.exe",
            size: 10_100_000,
            download_count: 14,
          },
        ],
      },
    ];

    const parsed = parseGitHubReleases(mockApi, CURATED_RELEASES);

    expect(parsed[0]?.tag).toBe("v1.0.99");
    expect(parsed[0]?.isLatest).toBe(true);
    expect(parsed[0]?.isLiveAutoDetected).toBe(true);
    expect(parsed[0]?.changes).toHaveLength(2);
    expect(parsed[0]?.changes[0]?.category).toBe("feature");
    expect(parsed[0]?.changes[0]?.text.vi).toBe("Added 10-band studio equalizer");
    expect(parsed[0]?.changes[1]?.category).toBe("fix");
    expect(parsed[0]?.changes[1]?.text.vi).toBe("Fixed tray icon tooltip on Windows 11");
    expect(parsed[1]?.tag).toBe("v1.0.36");
    expect(parsed[1]?.isLatest).toBe(false);
  });

  it("enriches a future release with generic boilerplate body via GitHub Compare API commits", async () => {
    const mockReleasesApi: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.99",
        name: "Mussy v1.0.99",
        body: "Cập nhật Mussy cho Windows. Tải file `.exe` (NSIS) hoặc `.msi` bên dưới, hoặc cập nhật tự động ngay trong ứng dụng.",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.99",
        published_at: "2026-12-10T09:00:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.99_x64-setup.exe",
            browser_download_url: "https://example.com/Mussy_1.0.99_x64-setup.exe",
            size: 10_100_000,
            download_count: 10,
          },
        ],
      },
    ];

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/releases")) {
        return {
          ok: false,
          headers: new Headers(),
        } as Response;
      }
      if (url.includes("/releases?")) {
        return {
          ok: true,
          json: async () => mockReleasesApi,
        } as Response;
      }
      if (url.includes("/compare/v1.0.36...v1.0.99")) {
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
    expect(result.releases[0]?.tag).toBe("v1.0.99");
    expect(result.releases[0]?.changes).toHaveLength(2);
    expect(result.releases[0]?.changes[0]?.category).toBe("feature");
    expect(result.releases[0]?.changes[0]?.text.vi).toContain("10-band graphic equalizer");
    expect(result.releases[0]?.changes[1]?.category).toBe("fix");
  });

  it("uses /api/releases proxy first without hitting api.github.com when proxy succeeds", async () => {
    const proxyReleases: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.99",
        name: "Mussy v1.0.99",
        body: "### Có gì mới\n- feat(dsp): pure-Rust EQ preset sync",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.99",
        published_at: "2026-12-10T10:00:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy_1.0.99_x64-setup.exe",
            browser_download_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/download/v1.0.99/Mussy_1.0.99_x64-setup.exe",
            size: 0,
            download_count: 0,
          },
        ],
      },
    ];

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/releases") {
        return {
          ok: true,
          headers: new Headers({ "content-type": "application/json; charset=utf-8" }),
          json: async () => ({ source: "github-atom", releases: proxyReleases }),
        } as Response;
      }
      throw new Error(`Unexpected call to ${url}`);
    });

    const result = await fetchMussyReleases({
      forceRefresh: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result.source).toBe("live");
    expect(result.releases[0]?.tag).toBe("v1.0.99");
    expect(result.releases[0]?.changes[0]?.text.vi).toBe("Pure-Rust EQ preset sync");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("falls through from HTML/404 /api/releases response to direct GitHub Releases API", async () => {
    const directApiReleases: GitHubReleaseApiItem[] = [
      {
        tag_name: "v1.0.36",
        name: "Mussy v1.0.36",
        body: "- feat(ui): improved glass blur curve",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.36",
        published_at: "2027-01-01T11:30:00Z",
        draft: false,
        prerelease: false,
        assets: [],
      },
    ];

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/releases") {
        return {
          ok: true,
          headers: new Headers({ "content-type": "text/html" }),
          json: async () => {
            throw new Error("Should not parse HTML as JSON");
          },
        } as unknown as Response;
      }
      if (url.includes("api.github.com/repos/")) {
        return {
          ok: true,
          json: async () => directApiReleases,
        } as Response;
      }
      return { ok: false } as Response;
    });

    const result = await fetchMussyReleases({
      forceRefresh: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result.source).toBe("live");
    expect(result.releases[0]?.tag).toBe("v1.0.36");
  });

  it("parses GitHub releases.atom XML and enriches installer URLs from latest.json", () => {
    const atomXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1480360513/v1.0.31</id>
    <updated>2026-12-10T11:00:00Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/NguyenTaiPhat/MUSSY/releases/tag/v1.0.31"/>
    <title>Mussy v1.0.31</title>
    <content type="html">&lt;h3&gt;Có gì mới&lt;/h3&gt;
&lt;ul&gt;
&lt;li&gt;feat(audio): pure-Rust WASAPI &amp;amp; full DSP engine&lt;/li&gt;
&lt;/ul&gt;</content>
  </entry>
</feed>`;

    const parsed = parseReleasesAtom(atomXml, {
      version: "1.0.31",
      platforms: {
        "windows-x86_64-nsis": {
          url: "https://github.com/NguyenTaiPhat/MUSSY/releases/download/v1.0.31/Mussy_1.0.31_x64-setup.exe",
        },
        "windows-x86_64-msi": {
          url: "https://github.com/NguyenTaiPhat/MUSSY/releases/download/v1.0.31/Mussy_1.0.31_x64_en-US.msi",
        },
      },
    });

    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.tag_name).toBe("v1.0.31");
    expect(parsed[0]?.body).toContain("- feat(audio): pure-Rust WASAPI & full DSP engine");
    expect(parsed[0]?.assets[0]?.browser_download_url).toBe(
      "https://github.com/NguyenTaiPhat/MUSSY/releases/download/v1.0.31/Mussy_1.0.31_x64-setup.exe",
    );
    expect(parsed[0]?.assets[1]?.browser_download_url).toBe(
      "https://github.com/NguyenTaiPhat/MUSSY/releases/download/v1.0.31/Mussy_1.0.31_x64_en-US.msi",
    );
  });

  it("ignores platform-prefixed Android release tags in Windows desktop release list", () => {
    const merged = parseGitHubReleases([
      {
        tag_name: "android-v1.0.0",
        name: "Mussy Android v1.0.0",
        body: "### Mussy Android APK",
        html_url: "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/android-v1.0.0",
        published_at: "2026-12-31T10:30:00Z",
        draft: false,
        prerelease: false,
        assets: [
          {
            name: "Mussy-v1.0.0-release.apk",
            browser_download_url:
              "https://github.com/NguyenTaiPhat/MUSSY/releases/download/android-v1.0.0/Mussy-v1.0.0-release.apk",
            size: 4408804,
            download_count: 1,
          },
        ],
      },
    ]);

    expect(merged.some((r) => r.tag.includes("android"))).toBe(false);
    expect(merged[0]?.tag).toBe("v1.0.36");
  });

  it("falls back cleanly to curated releases when GitHub API returns 403 or network fails", async () => {
    const failingFetch = vi.fn().mockRejectedValue(new Error("Network offline"));

    const result = await fetchMussyReleases({
      forceRefresh: true,
      fetchImpl: failingFetch as unknown as typeof fetch,
    });

    expect(result.source).toBe("fallback");
    expect(result.releases).toHaveLength(CURATED_RELEASES.length);
    expect(result.releases[0]?.tag).toBe("v1.0.36");
  });
});
