import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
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

  it("opens ChangelogModal from Settings, lists v1.0.32 latest changes, and filters by category", () => {
    render(
      <MemoryRouter>
        <SettingsSystemAccountSection />
      </MemoryRouter>,
    );

    const openBtn = screen.getByRole("button", { name: /Xem thay đổi/i });
    fireEvent.click(openBtn);

    const dialog = screen.getByRole("dialog", { name: /Nhật ký cập nhật Mussy/i });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getAllByText(CURRENT_APP_TAG).length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText("Mới nhất")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Pure-Rust WASAPI/i),
    ).toBeInTheDocument();

    // Filter to "Sửa lỗi" (fix)
    const fixTab = within(dialog).getByRole("tab", { name: "Sửa lỗi" });
    fireEvent.click(fixTab);
    expect(fixTab).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).getAllByText("v1.0.32").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText("v1.0.27")).toBeInTheDocument();
    expect(within(dialog).queryByText("v1.0.26")).not.toBeInTheDocument();

    // Close via Escape
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders parsed release notes inside UpdateBanner when an update is available", () => {
    useDesktopStore.setState({
      updateStatus: "available",
      availableVersion: "1.0.33",
      updateNotes:
        "### Có gì mới\n- feat: Pure-Rust WASAPI audio engine\n- fix: Smooth tray wake resync\n\nTải file `.exe` (NSIS) hoặc `.msi` bên dưới.",
    });

    render(<UpdateBanner />);

    expect(screen.getByText(/Có bản cập nhật mới v1\.0\.33/i)).toBeInTheDocument();
    expect(screen.getByText(/Pure-Rust WASAPI audio engine/i)).toBeInTheDocument();
    expect(screen.getByText(/Smooth tray wake resync/i)).toBeInTheDocument();
    expect(screen.queryByText(/Tải file/i)).not.toBeInTheDocument();
  });

  it("keeps APP_CHANGELOG latest entry synced with CURRENT_APP_TAG and strips boilerplate", () => {
    expect(APP_CHANGELOG[0]?.tag).toBe(CURRENT_APP_TAG);
    expect(
      parseUpdateNotesLines(
        "### Có gì mới\n- Item A\n- `Item B`\nCập nhật Mussy cho Windows. Tải file `.exe` bên dưới.",
      ),
    ).toEqual(["Item A", "Item B"]);
  });
});
