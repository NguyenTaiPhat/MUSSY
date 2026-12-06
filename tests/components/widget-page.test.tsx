import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WidgetPage } from "@/pages/WidgetPage";

const mockSetWindowAlwaysOnTop = vi.fn().mockResolvedValue(undefined);
const mockResizeWidgetWindow = vi.fn().mockResolvedValue(undefined);
const mockEmitRequestSync = vi.fn().mockResolvedValue(undefined);
const mockListenEvent = vi.fn().mockResolvedValue(() => {});

vi.mock("@/lib/desktop/tauri-bridge", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desktop/tauri-bridge")>(
    "@/lib/desktop/tauri-bridge",
  );
  return {
    ...actual,
    setWindowAlwaysOnTop: (...args: unknown[]) => mockSetWindowAlwaysOnTop(...args),
    resizeWidgetWindow: (...args: unknown[]) => mockResizeWidgetWindow(...args),
    emitRequestSync: (...args: unknown[]) => mockEmitRequestSync(...args),
    listenEvent: (...args: unknown[]) => mockListenEvent(...args),
  };
});

describe("WidgetPage always-on-top pin & poster idle Mussy brand", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("defaults to pinned always-on-top and toggles/persists pin preference cleanly", async () => {
    render(<WidgetPage />);

    await waitFor(() => {
      expect(mockSetWindowAlwaysOnTop).toHaveBeenCalledWith("widget", true);
    });

    const unpinBtn = screen.getByRole("button", { name: "Bỏ ghim trên cùng" });
    fireEvent.click(unpinBtn);

    await waitFor(() => {
      expect(mockSetWindowAlwaysOnTop).toHaveBeenCalledWith("widget", false);
    });

    const stored = JSON.parse(
      window.localStorage.getItem("mussy:desktop-settings:v1") ?? "{}",
    ) as { widgetAlwaysOnTop?: boolean };
    expect(stored.widgetAlwaysOnTop).toBe(false);
    expect(screen.getByRole("button", { name: "Ghim luôn nổi trên cùng" })).toBeInTheDocument();
  });

  it("centers Mussy logo and name at top of poster widget when not hovered", async () => {
    window.localStorage.setItem("mussy:widget-style:v1", "poster");
    render(<WidgetPage />);

    await waitFor(() => {
      expect(mockResizeWidgetWindow).toHaveBeenCalledWith(268, 300);
    });

    const idleBrand = screen.getByTestId("widget-poster-idle-brand");
    expect(idleBrand).toHaveClass("left-1/2", "-translate-x-1/2", "group-hover:opacity-0");
    expect(idleBrand.querySelector("svg")).not.toBeNull();
    expect(within(idleBrand).getByText("Mussy")).toBeInTheDocument();
  });
});
