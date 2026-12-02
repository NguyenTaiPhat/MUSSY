import { beforeEach, describe, expect, it } from "vitest";
import { useUIStore } from "@/stores/ui-store";

describe("useUIStore", () => {
  beforeEach(() => {
    useUIStore.setState({
      sidebarCollapsed: false,
      rightPanelOpen: false,
      rightPanelTab: "queue",
      theme: "dark",
    });
  });

  it("keeps right panel closed by default and toggles tab cleanly", () => {
    expect(useUIStore.getState().rightPanelOpen).toBe(false);

    useUIStore.getState().toggleRightPanelTab("lyrics");
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("lyrics");

    // Clicking the same active tab closes the panel
    useUIStore.getState().toggleRightPanelTab("lyrics");
    expect(useUIStore.getState().rightPanelOpen).toBe(false);
  });

  it("switches right panel tab while staying open", () => {
    useUIStore.getState().toggleRightPanelTab("queue");
    useUIStore.getState().toggleRightPanelTab("artist");
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("artist");
  });

  it("toggles sidebar and theme", () => {
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarCollapsed).toBe(false);

    useUIStore.getState().toggleTheme();
    expect(useUIStore.getState().theme).toBe("light");
    useUIStore.getState().toggleTheme();
    expect(useUIStore.getState().theme).toBe("dark");
  });

  it("opens specific right panel tabs, controls panel visibility, and sets theme directly", () => {
    useUIStore.getState().openRightPanelTab("now-playing");
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("now-playing");

    // Calling openRightPanelTab with the same active tab keeps it open
    useUIStore.getState().openRightPanelTab("now-playing");
    expect(useUIStore.getState().rightPanelOpen).toBe(true);

    useUIStore.getState().setRightPanelOpen(false);
    expect(useUIStore.getState().rightPanelOpen).toBe(false);
    expect(useUIStore.getState().rightPanelTab).toBe("now-playing");

    useUIStore.getState().setTheme("light");
    expect(useUIStore.getState().theme).toBe("light");
  });
});
