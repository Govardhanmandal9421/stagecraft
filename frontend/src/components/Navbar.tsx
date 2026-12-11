import { BarChart3, CalendarDays, LogOut, ShieldCheck, Ticket } from "lucide-react";
import type { User } from "../types/api";

export type ActiveTab = "events" | "bookings" | "admin";

interface NavbarProps {
  user: User;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onLogout: () => void;
}

export function Navbar({ user, activeTab, onSelectTab, onLogout }: NavbarProps) {
  const navBtnBase =
    "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all";
  const activeStyle = "bg-slate-900 text-white shadow-sm";
  const idleStyle = "text-slate-600 hover:bg-slate-100 hover:text-slate-900";

  return (
    <header className="no-print sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-orange-500 text-white shadow-sm">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              StageCraft
            </span>
            <p className="text-[11px] font-medium text-slate-500">
              Event Ticketing &amp; Demand Intelligence
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1.5" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => onSelectTab("events")}
            className={`${navBtnBase} ${activeTab === "events" ? activeStyle : idleStyle}`}
          >
            <CalendarDays className="h-4 w-4" />
            Discover Events
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("bookings")}
            className={`${navBtnBase} ${activeTab === "bookings" ? activeStyle : idleStyle}`}
          >
            <Ticket className="h-4 w-4" />
            My Bookings
          </button>

          {user.role === "admin" && (
            <button
              type="button"
              onClick={() => onSelectTab("admin")}
              className={`${navBtnBase} ${activeTab === "admin" ? activeStyle : idleStyle}`}
            >
              <BarChart3 className="h-4 w-4" />
              Admin Studio
            </button>
          )}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 sm:flex">
            {user.role === "admin" && (
              <ShieldCheck className="h-4 w-4 text-rose-600" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold text-slate-800">{user.name}</span>
            <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </header>
  );
}
