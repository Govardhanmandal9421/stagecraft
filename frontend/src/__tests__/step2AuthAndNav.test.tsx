import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthView } from "../components/AuthView";
import { Navbar } from "../components/Navbar";

describe("Step 2: Dark AuthView and Slim Blurred Navbar", () => {
  it("renders dark prototype AuthView with show-password toggle, demo fill, and inline login errors", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Invalid email or password." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchSpy);

    render(<AuthView onAuthenticated={vi.fn()} />);

    expect(screen.getByRole("heading", { name: /every night/i })).toBeInTheDocument();

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    const toggleBtn = screen.getByRole("button", { name: /show password/i });
    await user.click(toggleBtn);
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: /fill demo attendee/i }));
    await user.click(screen.getByRole("button", { name: /sign in to stagecraft/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/invalid email or password/i);
    });

    vi.unstubAllGlobals();
  });

  it("renders slim blurred Navbar with section dropdown, Book now, and role-gated Admin Studio", async () => {
    const user = userEvent.setup();
    const onSelectTab = vi.fn();
    const onJumpToSection = vi.fn();
    const onBookNow = vi.fn();
    const onLogout = vi.fn();

    const { rerender } = render(
      <Navbar
        user={{
          id: 2,
          name: "Govardhan Mandal",
          email: "govardhan@stagecraft.dev",
          role: "user",
          created_at: "2026-12-11T00:00:00Z",
        }}
        activeTab="events"
        activeSection="top"
        onSelectTab={onSelectTab}
        onJumpToSection={onJumpToSection}
        onBookNow={onBookNow}
        onLogout={onLogout}
      />
    );

    expect(screen.getByLabelText(/jump to section/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /admin studio/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /book now/i }));
    expect(onBookNow).toHaveBeenCalledTimes(1);

    rerender(
      <Navbar
        user={{
          id: 1,
          name: "StageCraft Admin",
          email: "admin@stagecraft.dev",
          role: "admin",
          created_at: "2026-12-11T00:00:00Z",
        }}
        activeTab="events"
        activeSection="live"
        onSelectTab={onSelectTab}
        onJumpToSection={onJumpToSection}
        onBookNow={onBookNow}
        onLogout={onLogout}
      />
    );

    expect(screen.getByRole("button", { name: /admin studio/i })).toBeInTheDocument();
  });
});
