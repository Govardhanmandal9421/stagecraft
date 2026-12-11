import { useState } from "react";
import { LogOut, Menu, ShieldCheck, X } from "lucide-react";
import type { StorySection } from "../hooks/useScrollProgress";
import type { User } from "../types/api";
import { Button } from "./ui/Button";

export type ActiveTab = "events" | "bookings" | "profile" | "admin";

interface NavbarProps {
  user: User;
  activeTab: ActiveTab;
  activeSection?: StorySection;
  onSelectTab: (tab: ActiveTab) => void;
  onJumpToSection?: (section: StorySection) => void;
  onBookNow?: () => void;
  onLogout: () => void;
}

export function Navbar({
  user,
  activeTab,
  activeSection = "top",
  onSelectTab,
  onJumpToSection,
  onBookNow,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const linkStyle = (tab: ActiveTab) =>
    `min-h-[36px] inline-flex items-center gap-1.5 px-2.5 text-sm whitespace-nowrap transition rounded-lg ${
      activeTab === tab
        ? "text-white font-semibold underline decoration-accent decoration-2 underline-offset-4"
        : "text-white/80 hover:text-white"
    }`;

  function handleNavTab(tab: ActiveTab) {
    setMobileMenuOpen(false);
    onSelectTab(tab);
  }

  function handleBookClick() {
    setMobileMenuOpen(false);
    if (onBookNow) {
      onBookNow();
    } else {
      onSelectTab("events");
    }
  }

  return (
    <header className="no-print fixed inset-x-0 top-0 z-30 bg-[#101012]/70 text-white backdrop-blur-xl backdrop-saturate-150">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-[1200px] items-center gap-2 px-4 py-1.5 sm:gap-3.5"
      >
        <button
          type="button"
          onClick={() => {
            handleNavTab("events");
            onJumpToSection?.("top");
          }}
          className="mr-auto min-h-[44px] text-left text-[19px] font-semibold tracking-tight text-white"
        >
          StageCraft
        </button>

        {activeTab === "events" && (
          <select
            id="jump"
            aria-label="Jump to section"
            value={activeSection}
            onChange={(e) => onJumpToSection?.(e.target.value as StorySection)}
            className="max-md:hidden max-w-[200px] min-h-[36px] rounded-[8px] bg-white/15 px-3 py-1.5 text-sm text-white"
          >
            <option value="top" className="text-black">
              Highlights
            </option>
            <option value="live" className="text-black">
              Live nights
            </option>
            <option value="why" className="text-black">
              Why book here
            </option>
            <option value="all" className="text-black">
              All events
            </option>
            <option value="committees" className="text-black">
              Committees
            </option>
            <option value="firms" className="text-black">
              Partner firms
            </option>
            <option value="feed" className="text-black">
              Subscriber updates
            </option>
          </select>
        )}

        <button
          type="button"
          onClick={() => handleNavTab("events")}
          aria-current={activeTab === "events" ? "page" : undefined}
          className={`max-md:hidden ${linkStyle("events")}`}
        >
          Discover Events
        </button>

        <button
          type="button"
          onClick={() => handleNavTab("bookings")}
          aria-current={activeTab === "bookings" ? "page" : undefined}
          className={`max-sm:hidden ${linkStyle("bookings")}`}
        >
          My Bookings
        </button>

        {user.role === "admin" && (
          <button
            type="button"
            onClick={() => handleNavTab("admin")}
            aria-current={activeTab === "admin" ? "page" : undefined}
            className={`max-md:hidden ${linkStyle("admin")}`}
          >
            Admin Studio
          </button>
        )}

        <Button size="nav" onClick={handleBookClick}>
          Book now
        </Button>

        <button
          type="button"
          onClick={() => handleNavTab("profile")}
          aria-current={activeTab === "profile" ? "page" : undefined}
          aria-label="Open User Profile and Preferences"
          className={`max-lg:hidden flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition ${
            activeTab === "profile"
              ? "border-accent bg-accent/20 text-accent"
              : "border-white/15 bg-white/10 text-white hover:border-accent"
          }`}
        >
          {user.role === "admin" && (
            <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          )}
          <span className="max-w-[130px] truncate font-medium">{user.name}</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          aria-label="Sign Out"
          className="max-md:hidden inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-sm text-white/80 hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span className="max-xl:hidden">Sign Out</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          className="md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white hover:bg-white/10"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#101012]/95 px-4 py-3 backdrop-blur-xl">
          <div className="flex flex-col gap-1.5">
            <div className="mb-1 flex items-center justify-between text-xs text-stage-muted">
              <span>{user.name}</span>
              <span className="rounded bg-white/10 px-2 py-0.5 uppercase text-white">
                {user.role}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleNavTab("events")}
              className={`min-h-[44px] rounded-lg px-3 text-left text-sm ${
                activeTab === "events" ? "bg-white/15 font-semibold text-white" : "text-white/80"
              }`}
            >
              Discover Events
            </button>
            <button
              type="button"
              onClick={() => handleNavTab("bookings")}
              className={`min-h-[44px] rounded-lg px-3 text-left text-sm ${
                activeTab === "bookings" ? "bg-white/15 font-semibold text-white" : "text-white/80"
              }`}
            >
              My Bookings
            </button>
            <button
              type="button"
              onClick={() => handleNavTab("profile")}
              className={`min-h-[44px] rounded-lg px-3 text-left text-sm ${
                activeTab === "profile" ? "bg-white/15 font-semibold text-white" : "text-white/80"
              }`}
            >
              Profile &amp; Preferences
            </button>
            {user.role === "admin" && (
              <button
                type="button"
                onClick={() => handleNavTab("admin")}
                className={`min-h-[44px] rounded-lg px-3 text-left text-sm ${
                  activeTab === "admin" ? "bg-white/15 font-semibold text-white" : "text-white/80"
                }`}
              >
                Admin Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLogout();
              }}
              className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white/10 px-3 text-sm font-medium text-red-200"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
