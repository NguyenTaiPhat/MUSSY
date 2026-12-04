import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import * as githubReleases from "@/lib/github-releases";

describe("Mussy Landing Page UI & Real Screenshot Showcase", () => {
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

  it("renders real Mussy app screenshots with tab switcher and fullscreen lightbox", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const screenTabs = screen.getByRole("tablist", { name: /Mussy real app screenshots/i });
    const playerTab = within(screenTabs).getByRole("tab", { name: "Trình phát & Lời" });
    fireEvent.click(playerTab);
    expect(playerTab).toHaveAttribute("aria-selected", "true");

    const zoomBtn = screen.getByRole("button", { name: /^Phóng to$/i });
    fireEvent.click(zoomBtn);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: /Đóng xem phóng to/i });
    fireEvent.click(closeBtn);
  });

  it("renders all 4 platforms with exact required statuses in Vietnamese", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const downloadSection = document.getElementById("download") as HTMLElement;
    expect(within(downloadSection).getByText("Windows 10 / 11")).toBeInTheDocument();
    expect(within(downloadSection).getByText("Sẵn sàng")).toBeInTheDocument();

    const macCard = downloadSection.querySelector('[data-platform="macos"]') as HTMLElement;
    expect(within(macCard).getByText("macOS")).toBeInTheDocument();
    expect(within(macCard).getByText("Đang ra mắt")).toBeInTheDocument();

    const androidCard = downloadSection.querySelector('[data-platform="android"]') as HTMLElement;
    expect(within(androidCard).getByText("Android (APK)")).toBeInTheDocument();
    expect(within(androidCard).getByText("Đang ra mắt")).toBeInTheDocument();

    const iosCard = downloadSection.querySelector('[data-platform="ios"]') as HTMLElement;
    expect(within(iosCard).getByText("iOS")).toBeInTheDocument();
    expect(within(iosCard).getByText("Chưa sẵn sàng")).toBeInTheDocument();
  });

  it("switches Windows installer format (.exe / .msi) and triggers direct download + guide toast", async () => {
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

    const enBtn = screen.getByRole("button", { name: /^en$/i });
    fireEvent.click(enBtn);
    expect(document.documentElement.lang).toBe("en");

    const downloadSection = document.getElementById("download") as HTMLElement;
    expect(within(downloadSection).getByText("Available")).toBeInTheDocument();
    expect(within(downloadSection).getAllByText("Coming Soon")).toHaveLength(2);
    expect(within(downloadSection).getByText("Not Ready Yet")).toBeInTheDocument();

    const themeBtn = screen.getByRole("button", { name: /Toggle Dark \/ Light theme/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
