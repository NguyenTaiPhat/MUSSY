import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { TopBar } from "@/components/layout/TopBar";
import { AccountSettingsPanel } from "@/components/settings/AccountSettingsPanel";
import { ProfileSettingsForm } from "@/components/settings/ProfileSettingsForm";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";
import type { AuthSessionData } from "@/types/domain";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => "/login",
  useSearchParams: () => mockSearchParams,
}));

const sampleSession: AuthSessionData = {
  user: {
    id: "u1",
    email: "listener@example.com",
    role: "user",
    status: "active",
    emailVerifiedAt: "2026-01-01T00:00:00Z",
  },
  profile: {
    id: "p1",
    user_id: "u1",
    username: "listener_one",
    display_name: "Listener One With A Very Long Display Name",
    avatar_url: null,
    bio: "Listening late at night",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  preferences: {
    user_id: "u1",
    theme: "dark",
    crossfade_seconds: 4,
    gapless_enabled: true,
    autoplay_enabled: true,
    volume: 0.85,
    is_muted: false,
    preferred_genre_ids: [],
    updated_at: "2026-01-01T00:00:00Z",
  },
};

describe("Auth and Settings UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    useAuthStore.setState({
      status: "unauthenticated",
      user: null,
      profile: null,
      preferences: null,
    });
    useUIStore.setState({
      theme: "dark",
    });
  });

  it("submits login form to /api/auth/login and redirects on success", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { userId: "u1" }, error: null }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: sampleSession, error: null }), {
          status: 200,
        }),
      );

    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/login",
        expect.objectContaining({ method: "POST" }),
      );
      expect(mockPush).toHaveBeenCalledWith("/");
    });
  });

  it.each([
    ["account_suspended", /suspended/i],
    ["auth_callback_failed", /callback/i],
    ["verification_failed", /verification/i],
    ["supabase_unconfigured", /supabase/i],
  ])("maps ?error=%s on LoginPage to an accessible alert", (code, pattern) => {
    mockSearchParams = new URLSearchParams(`error=${code}`);

    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(pattern);
  });

  it("renders register fields and Google OAuth button", () => {
    render(
      <ToastProvider>
        <RegisterPage />
      </ToastProvider>,
    );

    expect(screen.getByLabelText("Display name")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).toBeInTheDocument();
  });

  it("submits forgot password and validates reset password mismatch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: { message: "Reset link sent if account exists." },
          error: null,
        }),
        { status: 200 },
      ),
    );

    render(
      <ToastProvider>
        <ForgotPasswordPage />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "listener@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/forgot-password",
        expect.objectContaining({ method: "POST" }),
      );
      expect(
        screen.getByText("Reset link sent if account exists."),
      ).toBeInTheDocument();
    });

    render(
      <ToastProvider>
        <ResetPasswordPage />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "Password123" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Mismatch123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match");
  });

  it("shows sign-in StateCard in ProfileSettingsForm when unauthenticated", () => {
    render(
      <ToastProvider>
        <ProfileSettingsForm />
      </ToastProvider>,
    );

    expect(
      screen.getByText("Sign in to manage your profile"),
    ).toBeInTheDocument();
  });

  it("allows guests without profile to configure language, theme, and crossfade in AccountSettingsPanel", () => {
    render(
      <ToastProvider>
        <AccountSettingsPanel />
      </ToastProvider>,
    );

    expect(screen.getByRole("button", { name: "Tiếng Việt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "English" })).toBeInTheDocument();
    expect(screen.getByLabelText("Crossfade seconds")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(useUIStore.getState().theme).toBe("light");
  });

  it("saves profile changes when authenticated", async () => {
    useAuthStore.setState({
      status: "authenticated",
      user: sampleSession.user,
      profile: sampleSession.profile,
      preferences: sampleSession.preferences,
    });

    const updatedProfile = {
      ...sampleSession.profile,
      display_name: "Updated Listener",
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: updatedProfile, error: null }), {
        status: 200,
      }),
    );

    render(
      <ToastProvider>
        <ProfileSettingsForm />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Updated Listener" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/me/profile",
        expect.objectContaining({ method: "PATCH" }),
      );
      expect(useAuthStore.getState().profile?.display_name).toBe(
        "Updated Listener",
      );
    });
  });

  it("renders AccountSettingsPanel preferences and handles sign out", async () => {
    useAuthStore.setState({
      status: "authenticated",
      user: sampleSession.user,
      profile: sampleSession.profile,
      preferences: sampleSession.preferences,
    });

    const crossfadePrefs = {
      ...sampleSession.preferences,
      crossfade_seconds: 9,
    };
    const updatedPrefs = {
      ...crossfadePrefs,
      theme: "light" as const,
    };

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: crossfadePrefs, error: null }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: updatedPrefs, error: null }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { signedOut: true }, error: null }), {
          status: 200,
        }),
      );

    render(
      <ToastProvider>
        <AccountSettingsPanel />
      </ToastProvider>,
    );

    expect(screen.getByText("listener@example.com")).toBeInTheDocument();
    const crossfadeSlider = screen.getByLabelText("Crossfade seconds");
    expect(crossfadeSlider).toHaveValue("4");

    // Dragging locally updates readout without spamming PATCH until pointer release
    fireEvent.change(crossfadeSlider, { target: { value: "7" } });
    fireEvent.change(crossfadeSlider, { target: { value: "9" } });
    expect(crossfadeSlider).toHaveValue("9");
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.pointerUp(crossfadeSlider);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/me/preferences",
        expect.objectContaining({ method: "PATCH" }),
      );
      expect(useUIStore.getState().theme).toBe("light");
    });

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("/api/auth/logout", {
        method: "POST",
      });
      expect(useAuthStore.getState().status).toBe("unauthenticated");
      expect(mockPush).toHaveBeenCalledWith("/");
    });
  });

  it("renders TopBar auth state, truncated display name, and role-gated Admin link", () => {
    useAuthStore.setState({
      status: "authenticated",
      user: sampleSession.user,
      profile: sampleSession.profile,
      preferences: sampleSession.preferences,
    });

    const { rerender } = render(<TopBar />);

    expect(
      screen.queryByRole("link", { name: "Admin dashboard" }),
    ).not.toBeInTheDocument();

    const accountLink = screen.getByRole("link", {
      name: sampleSession.profile.display_name,
    });
    expect(accountLink).toHaveClass("max-w-[140px]", "truncate");

    useAuthStore.setState({
      status: "authenticated",
      user: { ...sampleSession.user, role: "admin" },
      profile: sampleSession.profile,
      preferences: sampleSession.preferences,
    });
    rerender(<TopBar />);

    const adminLink = screen.getByRole("link", { name: "Admin dashboard" });
    expect(adminLink).toHaveAttribute("href", "/admin");
    expect(adminLink).toHaveClass("gap-2");
  });

  it("hydrates auth session and syncs theme preference in AuthProvider", async () => {
    const lightSession: AuthSessionData = {
      ...sampleSession,
      preferences: { ...sampleSession.preferences, theme: "light" },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: lightSession, error: null }), {
        status: 200,
      }),
    );

    render(
      <AuthProvider>
        <div>App Ready</div>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("/api/me", {
        credentials: "same-origin",
      });
      expect(useAuthStore.getState().status).toBe("authenticated");
      expect(useUIStore.getState().theme).toBe("light");
    });
  });
});
