import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChangelogModal } from "@/components/desktop/ChangelogModal";
import { UpdateBanner } from "@/components/desktop/UpdateBanner";
import { SettingsSystemAccountSection } from "@/components/settings/SettingsSystemAccountSection";
import {
  APP_CHANGELOG,
  CURRENT_APP_TAG,
  parseUpdateNotesLines,
} from "@/data/changelog";
import { useDesktopStore } from "@/stores/desktop-store";
import { useLanguageStore } from "@/stores/language-store";

describe("In-App Changelog Modal & UpdateBanner Release Notes", () => {
  beforeEach(() => {
    useLanguageStore.setState({ language: "vi" });
    useDesktopStore.setState({
      updateStatus: "idle",
      availableVersion: null,
      updateNotes: null,
      updateError: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("portals ChangelogModal into document.body at z-[120] with opaque surface above PlayerDock", () => {
    const onClose = vi.fn();
    const { container } = render(
      <div className="relative z-10" data-testid="trapped-parent">
        <ChangelogModal open onClose={onClose} />
      </div>,
    );

    const trappedParent = container.querySelector('[data-testid="trapped-parent"]')!;
    // Modal must NOT live inside the trapped parent stacking context
    expect(within(trappedParent as HTMLElement).queryByRole("dialog")).not.toBeInTheDocument();

    const dialog = screen.getByRole("dialog", { name: /Nhật ký cập nhật Mussy/i });
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveClass("z-[120]");

    const surface = within(dialog).getByTestId("changelog-modal-surface");
    expect(surface).toHaveClass("bg-[rgb(var(--card-rgb)/0.98)]");

    // Backdrop click closes cleanly
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("opens ChangelogModal from Settings, navigates via Version Jump Rail, filters by category, and closes via Escape", () => {
    const scrollIntoViewMock = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    render(
      <MemoryRouter>
        <SettingsSystemAccountSection />
      </MemoryRouter>,
    );

    const openBtn = screen.getByRole("button", { name: /Xem thay đổi/i });
    fireEvent.click(openBtn);

    const dialog = screen.getByRole("dialog", { name: /Nhật ký cập nhật Mussy/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.parentElement).toBe(document.body);
    expect(within(dialog).getAllByText(CURRENT_APP_TAG).length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getAllByText("Mới nhất").length).toBeGreaterThanOrEqual(1);
    expect(
      within(dialog).getByText(/Pure-Rust WASAPI/i),
    ).toBeInTheDocument();

    // Version Jump Rail lists versions and scrolls smoothly to selected release
    const rail = within(dialog).getByTestId("changelog-version-rail");
    const v1030Jump = within(rail).getByRole("button", { name: /v1\.0\.30/i });
    fireEvent.click(v1030Jump);
    expect(v1030Jump).toHaveAttribute("aria-current", "location");
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });

    // Filter to "Sửa lỗi" (fix)
    const fixTab = within(dialog).getByRole("tab", { name: /Sửa lỗi/i });
    fireEvent.click(fixTab);
    expect(fixTab).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).getAllByText("v1.0.34").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getAllByText("v1.0.33").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getAllByText("v1.0.32").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getAllByText("v1.0.27").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).queryByText("v1.0.26")).not.toBeInTheDocument();

    // Close via Escape
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("portals UpdateBanner to document.body at bottom-[96px] z-[105] with opaque surface, strips raw git prefixes, and avoids line-clamp-2 truncation", () => {
    useDesktopStore.setState({
      updateStatus: "available",
      availableVersion: "1.0.35",
      updateNotes:
        "### Có gì mới\n- release: v1.0.35 artist page sorting & filtering, redesigned ChangelogModal, and full-bleed Desktop Widgets\n- feat(audio): pure-Rust WASAPI audio engine\n- fix: smooth tray wake resync\n\nTải file `.exe` (NSIS) hoặc `.msi` bên dưới.",
    });

    const { container } = render(
      <div className="relative z-10" data-testid="banner-trapped-parent">
        <UpdateBanner />
      </div>,
    );

    const trappedParent = container.querySelector('[data-testid="banner-trapped-parent"]')!;
    expect(within(trappedParent as HTMLElement).queryByTestId("update-banner")).not.toBeInTheDocument();

    const banner = screen.getByTestId("update-banner");
    expect(banner.parentElement).toBe(document.body);
    expect(banner).toHaveClass("bottom-[96px]", "z-[105]", "bg-[rgb(var(--card-rgb)/0.98)]");
    expect(banner).not.toHaveClass("top-12");
    expect(banner).not.toHaveClass("mussy-dock-glass");

    expect(within(banner).getByText("Có bản cập nhật mới")).toBeInTheDocument();
    expect(within(banner).getByText("v1.0.35")).toBeInTheDocument();

    const notesList = within(banner).getByTestId("update-banner-notes");
    expect(notesList.querySelector(".line-clamp-2")).toBeNull();
    expect(
      within(notesList).getByText(
        "Artist page sorting & filtering, redesigned ChangelogModal, and full-bleed Desktop Widgets",
      ),
    ).toBeInTheDocument();
    expect(within(notesList).getByText("Pure-Rust WASAPI audio engine")).toBeInTheDocument();
    expect(within(notesList).getByText("Smooth tray wake resync")).toBeInTheDocument();
    expect(within(banner).queryByText(/release:\s*v1\.0\.35/i)).not.toBeInTheDocument();
    expect(within(banner).queryByText(/Tải file/i)).not.toBeInTheDocument();
  });

  it("keeps APP_CHANGELOG latest entry synced with CURRENT_APP_TAG and strips boilerplate & git prefixes", () => {
    expect(APP_CHANGELOG[0]?.tag).toBe(CURRENT_APP_TAG);
    expect(
      parseUpdateNotesLines(
        "### Có gì mới\n- Item A\n- `Item B`\n- release: v1.0.33 artist page sorting\n- chore(release): bump version\n- refactor(ui): simplify header\n- polish(widget): tighten hover hitbox\nCập nhật Mussy cho Windows. Tải file `.exe` bên dưới.",
      ),
    ).toEqual([
      "Item A",
      "Item B",
      "Artist page sorting",
      "Bump version",
      "Simplify header",
      "Tighten hover hitbox",
    ]);
  });
});
