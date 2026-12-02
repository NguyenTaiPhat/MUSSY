import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import { AppShell } from "@/components/layout/AppShell";
import { PlayerDock } from "@/components/layout/PlayerDock";
import { ThemeSync } from "@/components/theme/ThemeSync";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { useUIStore } from "@/stores/ui-store";

const mockUsePathname = vi.fn(() => "/");

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("AppShell", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    mockUsePathname.mockReturnValue("/");
    document.documentElement.removeAttribute("data-theme");
    useUIStore.setState({
      sidebarCollapsed: false,
      rightPanelOpen: false,
      rightPanelTab: "queue",
      theme: "dark",
    });
  });

  it("renders primary navigation links and opens RightPanel when Queue is toggled", () => {
    render(
      <ToastProvider>
        <AppShell>
          <div>Main content slot</div>
        </AppShell>
        <PlayerDock />
      </ToastProvider>,
    );

    expect(screen.getAllByText("Home").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Search").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Explore").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Your library").length).toBeGreaterThan(0);
    expect(screen.getByText("Main content slot")).toBeInTheDocument();

    const sidebar = screen.getByRole("complementary", { name: "Primary sidebar" });
    expect(sidebar).toHaveClass("md:overflow-y-auto");

    const topBarSearch = screen.getByRole("searchbox", {
      name: "Search tracks, artists, albums",
    });
    expect(topBarSearch).toHaveClass("min-w-0");
    expect(topBarSearch).toHaveAttribute(
      "placeholder",
      "Search tracks, artists, albums",
    );

    const signInLink = screen.getByRole("link", { name: "Sign in" });
    expect(signInLink.parentElement).toHaveClass("shrink-0");

    expect(screen.queryByRole("complementary", { name: "Context panel" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Toggle queue panel" }));
    const rightPanel = screen.getByRole("complementary", { name: "Context panel" });
    expect(rightPanel).toBeInTheDocument();
    expect(rightPanel).toHaveClass(
      "animate-panel-enter",
      "md:inset-x-auto",
      "md:right-0",
      "md:bottom-[84px]",
      "md:w-[320px]",
      "lg:sticky",
      "lg:h-dvh",
    );
    expect(screen.getByText("Queue is empty")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close context panel" }));
    expect(screen.queryByRole("complementary", { name: "Context panel" })).not.toBeInTheDocument();
    expect(document.querySelector('[data-state="closed"]')).toHaveClass("animate-panel-exit");
  });

  it("syncs theme between dark and light on document attribute without a duplicate TopBar toggle", () => {
    render(
      <ToastProvider>
        <ThemeSync />
        <AppShell>
          <div>Main</div>
        </AppShell>
      </ToastProvider>,
    );

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(
      screen.queryByRole("button", { name: /Switch to (light|dark) mode/i }),
    ).not.toBeInTheDocument();

    act(() => {
      useUIStore.getState().setTheme("light");
    });
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });

  it("collapses and expands the primary sidebar and marks active route with aria-current", () => {
    render(
      <ToastProvider>
        <AppShell>
          <div>Main</div>
        </AppShell>
      </ToastProvider>,
    );

    const activeHomeLinks = screen
      .getAllByRole("link", { name: "Home" })
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(activeHomeLinks).toHaveLength(2);

    expect(screen.getByText("Discover")).toBeInTheDocument();
    const collapseButton = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(collapseButton).toHaveClass("shrink-0");
    expect(collapseButton.parentElement).toHaveClass("justify-between");

    fireEvent.click(collapseButton);
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);
    expect(screen.queryByText("Discover")).not.toBeInTheDocument();

    const expandButton = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expandButton).toHaveClass("shrink-0");
    expect(expandButton.parentElement).toHaveClass("flex-col", "items-center");

    fireEvent.click(expandButton);
    expect(useUIStore.getState().sidebarCollapsed).toBe(false);
    expect(screen.getByText("Discover")).toBeInTheDocument();
  });

  it("switches RightPanel tabs with ARIA tab semantics, updates dock aria-pressed, and hides PlayerDock on auth routes", () => {
    render(
      <ToastProvider>
        <AppShell>
          <div>Main</div>
        </AppShell>
        <PlayerDock />
      </ToastProvider>,
    );

    expect(screen.getByText("00:00 / 00:00")).toBeInTheDocument();

    const queueButton = screen.getByRole("button", { name: "Toggle queue panel" });
    const lyricsButton = screen.getByRole("button", { name: "Toggle lyrics panel" });
    expect(queueButton).toHaveAttribute("aria-pressed", "false");
    expect(lyricsButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(lyricsButton);
    expect(lyricsButton).toHaveAttribute("aria-pressed", "true");
    expect(queueButton).toHaveAttribute("aria-pressed", "false");

    const tablist = screen.getByRole("tablist", { name: "Context views" });
    expect(tablist).toHaveClass("px-1", "-mx-1", "py-1", "-my-1");

    const lyricsTab = screen.getByRole("tab", { name: "Lyrics" });
    expect(lyricsTab).toHaveAttribute("aria-selected", "true");
    expect(lyricsTab).toHaveAttribute("id", "right-panel-tab-lyrics");
    expect(lyricsTab).toHaveAttribute("aria-controls", "right-panel-panel-lyrics");

    const tabpanel = screen.getByRole("tabpanel");
    expect(tabpanel).toHaveAttribute("id", "right-panel-panel-lyrics");
    expect(tabpanel).toHaveAttribute("aria-labelledby", "right-panel-tab-lyrics");
    expect(screen.getByText("No synchronized lyrics")).toBeInTheDocument();

    const artistTab = screen.getByRole("tab", { name: "Artist" });
    fireEvent.click(artistTab);
    expect(lyricsButton).toHaveAttribute("aria-pressed", "false");
    expect(lyricsTab).toHaveAttribute("aria-selected", "false");
    expect(artistTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      "right-panel-tab-artist",
    );
    expect(screen.getByText("No active track")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close context panel" }));
    expect(screen.queryByRole("complementary", { name: "Context panel" })).not.toBeInTheDocument();

    cleanup();
    mockUsePathname.mockReturnValue("/login");
    render(
      <ToastProvider>
        <PlayerDock />
      </ToastProvider>,
    );
    expect(screen.queryByRole("region", { name: "Playback dock" })).not.toBeInTheDocument();
  });

  it("renders accessible heading hierarchy on LoginPage", () => {
    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("wires all expected navigation destinations", () => {
    render(
      <ToastProvider>
        <AppShell>
          <div>Main</div>
        </AppShell>
      </ToastProvider>,
    );

    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));

    for (const expectedRoute of [
      "/",
      "/search",
      "/explore",
      "/library",
      "/liked",
      "/settings/profile",
      "/login",
    ]) {
      expect(hrefs).toContain(expectedRoute);
    }
  });
});
