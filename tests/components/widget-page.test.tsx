import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WidgetPage } from "@/pages/WidgetPage";

const mockSetWindowAlwaysOnTop = vi.fn().mockResolvedValue(undefined);
const mockResizeWidgetWindow = vi.fn().mockResolvedValue(undefined);
const mockEmitRequestSync = vi.fn().mockResolvedValue(undefined);
const mockEmitWidgetStyleChanged = vi.fn().mockResolvedValue(undefined);
const listeners = new Map<string, (payload: unknown) => void>();
const mockListenEvent = vi.fn(
  async (eventName: string, handler: (payload: unknown) => void) => {
    listeners.set(eventName, handler);
    return () => {
      listeners.delete(eventName);
    };
  },
);

vi.mock("@/lib/desktop/tauri-bridge", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desktop/tauri-bridge")>(
    "@/lib/desktop/tauri-bridge",
  );
  return {
    ...actual,
    setWindowAlwaysOnTop: (...args: unknown[]) => mockSetWindowAlwaysOnTop(...args),
    resizeWidgetWindow: (...args: unknown[]) => mockResizeWidgetWindow(...args),
    emitRequestSync: (...args: unknown[]) => mockEmitRequestSync(...args),
    emitWidgetStyleChanged: (...args: unknown[]) => mockEmitWidgetStyleChanged(...args),
    listenEvent: (...args: unknown[]) =>
      mockListenEvent(args[0] as string, args[1] as (payload: unknown) => void),
  };
});

describe("WidgetPage full-bleed redesign, always-on-top pin & live style sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
    listeners.clear();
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
    expect(
      screen.getByRole("button", { name: "Ghim luôn nổi trên cùng" }),
    ).toBeInTheDocument();
  });

  it("defaults to full-bleed poster (268x300) and centers Mussy logo & name when idle", async () => {
    render(<WidgetPage />);

    await waitFor(() => {
      expect(mockResizeWidgetWindow).toHaveBeenCalledWith(268, 300);
    });

    expect(screen.getByTestId("desktop-widget-root")).toHaveAttribute(
      "data-widget-style",
      "poster",
    );

    const idleBrand = screen.getByTestId("widget-poster-idle-brand");
    expect(idleBrand).toHaveClass(
      "left-1/2",
      "-translate-x-1/2",
      "group-hover:opacity-0",
    );
    expect(idleBrand.querySelector("svg")).not.toBeNull();
    expect(within(idleBrand).getByText("Mussy")).toBeInTheDocument();
    expect(screen.queryByText(/C-60 STEREO/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/SIDE A/i)).not.toBeInTheDocument();
  });

  it("cycles cleanly through all 4 full-bleed styles with exact resize dimensions and broadcasts style changes", async () => {
    render(<WidgetPage />);

    await waitFor(() => {
      expect(mockResizeWidgetWindow).toHaveBeenCalledWith(268, 300);
    });

    const expectedCycle: Array<{
      style: string;
      label: string;
      width: number;
      height: number;
    }> = [
      { style: "cinema", label: "Ngang tràn viền", width: 372, height: 188 },
      { style: "lyrics", label: "Lời nhạc tràn viền", width: 300, height: 360 },
      { style: "pill", label: "Thanh gọn", width: 364, height: 84 },
      { style: "poster", label: "Tràn viền", width: 268, height: 300 },
    ];

    for (const step of expectedCycle) {
      const styleBtn = screen.getByRole("button", { name: /Đổi kiểu Widget/i });
      fireEvent.click(styleBtn);

      await waitFor(() => {
        expect(screen.getByTestId("desktop-widget-root")).toHaveAttribute(
          "data-widget-style",
          step.style,
        );
        expect(mockResizeWidgetWindow).toHaveBeenLastCalledWith(
          step.width,
          step.height,
        );
      });

      expect(mockEmitWidgetStyleChanged).toHaveBeenLastCalledWith(step.style);
      expect(window.localStorage.getItem("mussy:widget-style:v1")).toBe(
        step.style,
      );
      expect(screen.getByTestId("widget-style-toast")).toHaveTextContent(
        step.label,
      );
      expect(screen.queryByText(/C-60 STEREO/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/SIDE A/i)).not.toBeInTheDocument();
    }
  });

  it("migrates legacy cassette / card / vinyl / compact stored styles cleanly", async () => {
    window.localStorage.setItem("mussy:widget-style:v1", "cassette");
    const { unmount } = render(<WidgetPage />);

    await waitFor(() => {
      expect(screen.getByTestId("desktop-widget-root")).toHaveAttribute(
        "data-widget-style",
        "cinema",
      );
      expect(mockResizeWidgetWindow).toHaveBeenCalledWith(372, 188);
    });
    expect(window.localStorage.getItem("mussy:widget-style:v1")).toBe("cinema");
    expect(screen.queryByText(/C-60 STEREO/i)).not.toBeInTheDocument();
    unmount();

    mockResizeWidgetWindow.mockClear();
    window.localStorage.setItem("mussy:widget-style:v1", "vinyl");
    const { unmount: unmountVinyl } = render(<WidgetPage />);
    await waitFor(() => {
      expect(screen.getByTestId("desktop-widget-root")).toHaveAttribute(
        "data-widget-style",
        "lyrics",
      );
      expect(mockResizeWidgetWindow).toHaveBeenCalledWith(300, 360);
    });
    unmountVinyl();

    mockResizeWidgetWindow.mockClear();
    window.localStorage.setItem("mussy:widget-style:v1", "compact");
    render(<WidgetPage />);
    await waitFor(() => {
      expect(screen.getByTestId("desktop-widget-root")).toHaveAttribute(
        "data-widget-style",
        "pill",
      );
      expect(mockResizeWidgetWindow).toHaveBeenCalledWith(364, 84);
    });
  });

  it("updates widget layout & resizes live when mussy:widget-style-changed arrives from Settings", async () => {
    render(<WidgetPage />);

    await waitFor(() => {
      expect(listeners.has("mussy:widget-style-changed")).toBe(true);
    });

    act(() => {
      listeners.get("mussy:widget-style-changed")?.("lyrics");
    });

    await waitFor(() => {
      expect(screen.getByTestId("desktop-widget-root")).toHaveAttribute(
        "data-widget-style",
        "lyrics",
      );
      expect(mockResizeWidgetWindow).toHaveBeenLastCalledWith(300, 360);
    });
    expect(window.localStorage.getItem("mussy:widget-style:v1")).toBe("lyrics");

    // Self-echo of the current style must short-circuit without duplicate resize
    mockResizeWidgetWindow.mockClear();
    act(() => {
      listeners.get("mussy:widget-style-changed")?.("lyrics");
    });
    expect(mockResizeWidgetWindow).not.toHaveBeenCalled();
  });
});
