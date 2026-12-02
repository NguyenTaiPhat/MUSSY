import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Music } from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { ToastProvider, useToast } from "@/components/ui/ToastProvider";

afterEach(() => {
  vi.useRealTimers();
});

function ToastHarness() {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() => toast({ title: "Saved to library", tone: "positive" })}
    >
      Trigger toast
    </button>
  );
}

function MultiToastHarness() {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast({ title: "Toast 1" });
        toast({ title: "Toast 2" });
        toast({ title: "Toast 3" });
        toast({ title: "Toast 4" });
        toast({ title: "Toast 5" });
      }}
    >
      Trigger five toasts
    </button>
  );
}

function InvalidToastConsumer() {
  useToast();
  return null;
}

describe("UI Primitives", () => {
  it("renders decorative SVG with single Mussy wordmark when not compact", () => {
    const { container } = render(<MussyLogo />);
    expect(screen.getAllByText("Mussy")).toHaveLength(1);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).not.toHaveAttribute("role");
    expect(svg).not.toHaveAttribute("aria-label");
  });

  it("renders accessible img role and hides wordmark in compact mode", () => {
    render(<MussyLogo compact />);
    expect(screen.queryByText("Mussy")).not.toBeInTheDocument();

    const logo = screen.getByRole("img", { name: "Mussy" });
    expect(logo).toBeInTheDocument();
    expect(logo).not.toHaveAttribute("aria-hidden");
  });

  it("renders Button variants and triggers click", () => {
    const onClick = vi.fn();
    render(
      <Button variant="accent" onClick={onClick}>
        Play track
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Play track" });
    expect(button).toHaveClass("hover:opacity-90");
    expect(
      button.className.split(/\s+/).filter((cls) => cls === "font-medium"),
    ).toHaveLength(1);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders Skeleton with aria-hidden and custom className", () => {
    const { container } = render(<Skeleton className="h-4 w-24" />);
    const el = container.firstElementChild;
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el).toHaveClass("h-4", "w-24");
  });

  it("renders StateCard with h2 default heading and optional action button", () => {
    const retry = vi.fn();
    render(
      <StateCard
        icon={Music}
        title="Nothing queued"
        description="Select a track to start listening"
        actionLabel="Browse catalog"
        onAction={retry}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Nothing queued" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Browse catalog" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("renders StateCard with error tone and configurable headingAs level", () => {
    const { container } = render(
      <StateCard
        icon={Music}
        title="Playback failed"
        description="Unable to load track metadata"
        tone="error"
        headingAs="h3"
      />,
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Playback failed" }),
    ).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveClass(
      "text-[var(--status-negative)]",
    );
  });

  it("shows and dismisses a toast notification and clears its timer", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Trigger toast" }));
    const toastCard = screen.getByRole("status");
    expect(toastCard).toHaveClass("rounded-full", "backdrop-blur-2xl", "pl-3.5", "pr-2");
    expect(toastCard.parentElement).toHaveClass(
      "inset-x-0",
      "top-4",
      "items-center",
      "md:top-5",
    );
    expect(screen.getByText("Saved to library")).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(1);

    // Firing an identical toast replaces/refreshes instead of stacking duplicates
    fireEvent.click(screen.getByRole("button", { name: "Trigger toast" }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);

    const dismissButton = screen.getByRole("button", {
      name: "Dismiss notification",
    });
    expect(dismissButton).toHaveClass(
      "h-6",
      "w-6",
      "rounded-full",
      "transition-colors",
      "duration-150",
      "ease-[var(--ease-mussy)]",
    );
    fireEvent.click(dismissButton);
    expect(screen.queryByText("Saved to library")).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("auto-dismisses toast notifications after 3600ms", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Trigger toast" }));
    expect(screen.getByText("Saved to library")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3599);
    });
    expect(screen.getByText("Saved to library")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText("Saved to library")).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears evicted toast timers and pending timers on unmount", () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <ToastProvider>
        <MultiToastHarness />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Trigger five toasts" }));
    expect(screen.getAllByRole("status")).toHaveLength(4);
    expect(screen.queryByText("Toast 1")).not.toBeInTheDocument();
    expect(screen.getByText("Toast 5")).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(4);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("throws when useToast is called outside ToastProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => render(<InvalidToastConsumer />)).toThrow(
        "useToast must be used within ToastProvider",
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});
