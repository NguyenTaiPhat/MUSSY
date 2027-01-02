import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import * as githubReleases from "@/lib/github-releases";

describe("Mussy Landing Page UI & Real Desktop + Mobile Showcase", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.setAttribute("data-theme", "dark");
    document.documentElement.lang = "vi";

    vi.spyOn(githubReleases, "fetchMussyReleases").mockResolvedValue({
      releases: CURATED_RELEASES,
      source: "fallback",
      syncedAt: null,
    });
  });

  it("renders real Mussy desktop & mobile screenshots with platform switcher and fullscreen lightbox", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const screenTabs = screen.getByRole("tablist", { name: /Mussy real app screenshots/i });
    const playerTab = within(screenTabs).getByRole("tab", { name: "Trình phát & Lời" });
    fireEvent.click(playerTab);
    expect(playerTab).toHaveAttribute("aria-selected", "true");

    // Switch Hero preview platform to Android Mobile demo
    const mobilePlatformBtn = screen.getByRole("button", { name: /^Điện thoại$/i });
    fireEvent.click(mobilePlatformBtn);
    expect(mobilePlatformBtn).toHaveAttribute("aria-pressed", "true");

    const updatedTabs = screen.getByRole("tablist", { name: /Mussy real app screenshots/i });
    const studioTab = within(updatedTabs).getByRole("tab", { name: "Sound Studio" });
    fireEvent.click(studioTab);
    expect(studioTab).toHaveAttribute("aria-selected", "true");

    const zoomBtn = screen.getByRole("button", { name: /^Phóng to$/i });
    fireEvent.click(zoomBtn);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: /Đóng xem phóng to/i });
    fireEvent.click(closeBtn);
  });

  it("renders all 4 platforms with live Windows & Android statuses in Vietnamese", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const downloadSection = document.getElementById("download") as HTMLElement;
    const winCard = downloadSection.querySelector('[data-platform="windows"]') as HTMLElement;
    expect(within(winCard).getByText("Windows 10 / 11")).toBeInTheDocument();
    expect(within(winCard).getByText("Sẵn sàng")).toBeInTheDocument();

    const androidCard = downloadSection.querySelector('[data-platform="android"]') as HTMLElement;
    expect(within(androidCard).getByText("Android (APK)")).toBeInTheDocument();
    expect(within(androidCard).getByText("Sẵn sàng")).toBeInTheDocument();

    const macCard = downloadSection.querySelector('[data-platform="macos"]') as HTMLElement;
    expect(within(macCard).getByText("macOS")).toBeInTheDocument();
    expect(within(macCard).getByText("Đang ra mắt")).toBeInTheDocument();

    const iosCard = downloadSection.querySelector('[data-platform="ios"]') as HTMLElement;
    expect(within(iosCard).getByText("iOS")).toBeInTheDocument();
    expect(within(iosCard).getByText("Chưa sẵn sàng")).toBeInTheDocument();
  });

  it("triggers direct Windows (.msi) and Android (.apk) downloads with platform-specific guide toasts", async () => {
    const downloadSpy = vi
      .spyOn(githubReleases, "triggerDirectDownload")
      .mockImplementation(() => {});

    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const downloadSection = document.getElementById("download") as HTMLElement;
    const msiRadio = within(downloadSection).getByRole("radio", { name: /Gói \.msi/i });
    fireEvent.click(msiRadio);
    expect(msiRadio).toHaveAttribute("aria-checked", "true");

    const downloadBtn = within(downloadSection).getByRole("button", {
      name: /Tải trực tiếp ngay \(MSI\)/i,
    });
    fireEvent.click(downloadBtn);

    expect(downloadSpy).toHaveBeenCalledWith(
      expect.stringContaining(".msi"),
      expect.stringContaining(".msi"),
    );
    expect(await screen.findByText(/Đã bắt đầu tải xuống/i)).toBeInTheDocument();

    const androidCard = downloadSection.querySelector('[data-platform="android"]') as HTMLElement;
    const apkBtn = within(androidCard).getByRole("button", {
      name: /Tải trực tiếp \(\.APK\)/i,
    });
    fireEvent.click(apkBtn);

    expect(downloadSpy).toHaveBeenCalledWith(
      "./downloads/Mussy-v1.0.4-release.apk",
      "Mussy-v1.0.4-release.apk",
    );
    expect(await screen.findByText(/Cho phép từ nguồn này/i)).toBeInTheDocument();
  });

  it("filters Changelog entries and toggles language (VI -> EN) and theme (dark -> light)", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const changelogSection = document.getElementById("changelog") as HTMLElement;
    const fixTab = within(changelogSection).getByRole("tab", { name: "Sửa lỗi" });
    fireEvent.click(fixTab);
    expect(fixTab).toHaveAttribute("aria-selected", "true");
    expect(within(changelogSection).getByText("v1.0.11")).toBeInTheDocument();
    expect(within(changelogSection).queryByText("v1.0.2")).not.toBeInTheDocument();

    // Switch Changelog to Android mobile release history (v1.0.4 + v1.0.3 + v1.0.2 + v1.0.1 + v1.0.0 + archived betas)
    const androidChangelogBtn = within(changelogSection).getByRole("button", { name: /^Android$/i });
    fireEvent.click(androidChangelogBtn);
    expect(androidChangelogBtn).toHaveAttribute("aria-pressed", "true");
    expect(within(changelogSection).getByText("android-v1.0.4")).toBeInTheDocument();
    expect(within(changelogSection).getByText("android-v1.0.3")).toBeInTheDocument();
    expect(within(changelogSection).getByText("android-v1.0.2")).toBeInTheDocument();
    expect(within(changelogSection).getByText("android-v1.0.1")).toBeInTheDocument();
    expect(within(changelogSection).getByText("android-v1.0.0")).toBeInTheDocument();
    expect(within(changelogSection).getByText("v0.9.0-beta")).toBeInTheDocument();
    expect(within(changelogSection).getByText("v0.8.0-beta")).toBeInTheDocument();
    expect(within(changelogSection).getByText("v0.7.0-beta")).toBeInTheDocument();
    expect(within(changelogSection).getAllByRole("button", { name: /Tải \.apk/i })).toHaveLength(5);

    const enBtn = screen.getByRole("button", { name: /^en$/i });
    fireEvent.click(enBtn);
    expect(document.documentElement.lang).toBe("en");

    const downloadSection = document.getElementById("download") as HTMLElement;
    expect(within(downloadSection).getAllByText("Available")).toHaveLength(2);
    expect(within(downloadSection).getAllByText("Coming Soon")).toHaveLength(1);
    expect(within(downloadSection).getByText("Not Ready Yet")).toBeInTheDocument();

    const themeBtn = screen.getByRole("button", { name: /Toggle Dark \/ Light theme/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("renders installation guide for both Windows and Android with FAQ accordions, QR, SHA-256, and Mussy Connect", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const guideSection = document.getElementById("install-guide") as HTMLElement;
    expect(guideSection).toBeInTheDocument();

    // Default Windows walkthrough is visible with SmartScreen guidance
    const tablist = within(guideSection).getByRole("tablist", {
      name: /Chọn thiết bị cần hướng dẫn cài đặt/i,
    });
    const winTab = within(tablist).getByRole("tab", { name: /Windows 10 \/ 11/i });
    const androidTab = within(tablist).getByRole("tab", { name: /Android \(APK\)/i });
    expect(winTab).toHaveAttribute("aria-selected", "true");
    expect(androidTab).toHaveAttribute("aria-selected", "false");
    expect(
      within(guideSection).getByText(/Vượt qua màn hình Windows SmartScreen/i),
    ).toBeInTheDocument();

    // Expand a Windows troubleshooting item
    const winFaqBtn = within(guideSection).getByRole("button", {
      name: /Cửa sổ trắng hoặc báo thiếu WebView2/i,
    });
    fireEvent.click(winFaqBtn);
    expect(winFaqBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      within(guideSection).getByText(/Microsoft Edge WebView2 Runtime/i),
    ).toBeInTheDocument();

    // Clicking the Android guide link inside DownloadHub switches InstallGuide to Android
    const downloadSection = document.getElementById("download") as HTMLElement;
    const androidGuideLink = within(downloadSection).getByRole("link", {
      name: /Hướng dẫn cài APK/i,
    });
    fireEvent.click(androidGuideLink);

    await waitFor(() => {
      expect(androidTab).toHaveAttribute("aria-selected", "true");
    });

    // Android walkthrough shows sideload permission, Play Protect, QR image, and SHA-256
    expect(
      within(guideSection).getByText(/Cấp quyền "Cho phép từ nguồn này" để cài APK/i),
    ).toBeInTheDocument();
    expect(
      within(guideSection).getByRole("img", {
        name: /Quét QR để tải thẳng về điện thoại/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(guideSection).getAllByText(/Mussy-v1\.0\.4-release\.apk/i).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      within(guideSection).queryByText(/Mussy-v1\.0\.3-release\.apk/i),
    ).not.toBeInTheDocument();
    expect(
      within(guideSection).getByText(
        /64ac22351b50f7f1bd78413b70356eae090f3ebbdf7f1fe659939666221287a7/i,
      ),
    ).toBeInTheDocument();

    // Cross-device Mussy Connect bridge stays visible for both platforms
    expect(
      within(guideSection).getByText(/Kết nối tức thì với Mussy Connect/i),
    ).toBeInTheDocument();

    // English language toggle updates InstallGuide copy cleanly
    fireEvent.click(screen.getByRole("button", { name: /^en$/i }));
    expect(
      within(guideSection).getByText(/Installation guide/i),
    ).toBeInTheDocument();
    expect(
      within(guideSection).getByText(/Approve Google Play Protect prompt/i),
    ).toBeInTheDocument();
  }, 15_000);
});
