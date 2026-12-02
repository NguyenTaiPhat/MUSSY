import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import * as githubReleases from "@/lib/github-releases";

describe("Mussy Landing Page UI & Interactions", () => {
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

  it("renders all 4 platforms with exact required statuses in Vietnamese", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const downloadSection = document.getElementById("download");
    expect(downloadSection).not.toBeNull();

    // Windows ready
    expect(within(downloadSection!).getByText("Windows 10 / 11")).toBeInTheDocument();
    expect(within(downloadSection!).getByText("Sẵn sàng")).toBeInTheDocument();

    // macOS coming soon
    const macCard = downloadSection!.querySelector('[data-platform="macos"]') as HTMLElement;
    expect(macCard).not.toBeNull();
    expect(within(macCard).getByText("macOS")).toBeInTheDocument();
    expect(within(macCard).getByText("Đang ra mắt")).toBeInTheDocument();

    // Android APK coming soon
    const androidCard = downloadSection!.querySelector('[data-platform="android"]') as HTMLElement;
    expect(androidCard).not.toBeNull();
    expect(within(androidCard).getByText("Android (APK)")).toBeInTheDocument();
    expect(within(androidCard).getByText("Đang ra mắt")).toBeInTheDocument();

    // iOS not ready yet
    const iosCard = downloadSection!.querySelector('[data-platform="ios"]') as HTMLElement;
    expect(iosCard).not.toBeNull();
    expect(within(iosCard).getByText("iOS")).toBeInTheDocument();
    expect(within(iosCard).getByText("Chưa sẵn sàng")).toBeInTheDocument();
  });

  it("switches Windows installer format (.exe / .msi) and triggers direct download + guide toast", async () => {
    const downloadSpy = vi
      .spyOn(githubReleases, "triggerDirectDownload")
      .mockImplementation(() => {});

    render(<App />);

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

  it("switches between all 3 Desktop Widget modes and filters Changelog entries", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

    const widgetTablist = screen.getByRole("tablist", { name: /Desktop widget styles/i });
    const vinylTab = within(widgetTablist).getByRole("tab", { name: "Đĩa xoay" });
    fireEvent.click(vinylTab);
    expect(vinylTab).toHaveAttribute("aria-selected", "true");

    const changelogSection = document.getElementById("changelog") as HTMLElement;
    const fixTab = within(changelogSection).getByRole("tab", { name: "Sửa lỗi" });
    fireEvent.click(fixTab);
    expect(fixTab).toHaveAttribute("aria-selected", "true");
    // v1.0.2 has no "fix" items so it should be filtered out, while v1.0.3 remains
    expect(within(changelogSection).getByText("v1.0.3")).toBeInTheDocument();
    expect(within(changelogSection).queryByText("v1.0.2")).not.toBeInTheDocument();
  });

  it("toggles language (VI -> EN) and theme (dark -> light)", async () => {
    render(<App />);
    await waitFor(() => {
      expect(githubReleases.fetchMussyReleases).toHaveBeenCalled();
    });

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
