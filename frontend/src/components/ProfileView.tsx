import { useEffect, useState, type FormEvent } from "react";
import { Lock, Save, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import type { ProfileSummary, UserPreferencesUpdate } from "../types/api";

export interface ProfileViewProps {
  summary: ProfileSummary | null;
  loading: boolean;
  onSavePreferences: (payload: UserPreferencesUpdate) => Promise<void>;
}

const PREF_CATEGORIES = ["concert", "conference", "workshop", "sports", "theatre", "comedy"];

/**
 * User Profile & Responsible AI Preference Engine allowing cold-start discovery
 * setup, Privacy-by-Design history consent control, and role activity overview.
 */
export function ProfileView({ summary, loading, onSavePreferences }: ProfileViewProps) {
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [preferredCity, setPreferredCity] = useState("");
  const [maxBudgetInput, setMaxBudgetInput] = useState("");
  const [allowHistory, setAllowHistory] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!summary) return;
    setSelectedCats(summary.preferences.preferred_categories);
    setPreferredCity(summary.preferences.preferred_city);
    setMaxBudgetInput(
      summary.preferences.max_budget !== null ? String(summary.preferences.max_budget) : ""
    );
    setAllowHistory(summary.preferences.allow_history_personalization);
  }, [summary]);

  function toggleCategory(category: string) {
    setSelectedCats((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const trimmedBudget = maxBudgetInput.trim();
      await onSavePreferences({
        preferred_categories: selectedCats,
        preferred_city: preferredCity.trim(),
        max_budget: trimmedBudget ? Number(trimmedBudget) : null,
        allow_history_personalization: allowHistory,
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading || !summary) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-[24px] border border-white/10 bg-[#161617]" />
        <div className="h-72 animate-pulse rounded-[24px] border border-white/10 bg-[#161617]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7 text-white">
      {/* Header Identity & Role Stats */}
      <section className="rounded-[24px] border border-white/10 bg-[#161617] p-6 shadow-xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-xl font-bold text-[#111]">
              {summary.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold text-white">{summary.name}</h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/15 px-2.5 py-0.5 text-xs font-semibold uppercase text-accent">
                  {summary.role === "admin" && (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {summary.role}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-stage-muted">{summary.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-center">
              <p className="text-[11px] uppercase text-stage-muted">Bookings</p>
              <p className="text-lg font-bold text-white tabular-nums">
                {summary.confirmed_bookings}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-center">
              <p className="text-[11px] uppercase text-stage-muted">Subscribed Hosts</p>
              <p className="text-lg font-bold text-accent tabular-nums">
                {summary.active_subscriptions}
              </p>
            </div>
            {summary.role === "admin" && (
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-center">
                <p className="text-[11px] uppercase text-stage-muted">Managed Events</p>
                <p className="text-lg font-bold text-emerald-300 tabular-nums">
                  {summary.managed_events}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Preference Engine & Privacy Consent Controls */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-6 rounded-[24px] border border-white/10 bg-[#161617] p-6 shadow-xl sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-white">
              <SlidersHorizontal className="h-5 w-5 text-accent" aria-hidden="true" />
              Discovery Preferences &amp; Responsible AI
            </h2>
            <p className="mt-1 text-xs text-stage-muted">
              Set your preferences so day-1 recommendations tailor cleanly—even before your first booking.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-200">
            <Lock className="h-3 w-3" aria-hidden="true" />
            100% Deterministic • Offline
          </span>
        </div>

        {/* Preferred Categories */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-stage-muted">
            Preferred Event Categories
          </label>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {PREF_CATEGORIES.map((category) => {
              const active = selectedCats.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCategory(category)}
                  className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold capitalize transition ${
                    active
                      ? "bg-accent text-[#111] shadow"
                      : "border border-white/15 bg-white/5 text-stage-text hover:bg-white/10"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-city" className="block text-xs font-semibold text-stage-text">
              Preferred City
            </label>
            <input
              id="pref-city"
              type="text"
              value={preferredCity}
              onChange={(e) => setPreferredCity(e.target.value)}
              placeholder="e.g. Pune, Mumbai, Bangalore"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/20 bg-white/5 px-3.5 text-sm text-white outline-none focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor="pref-budget" className="block text-xs font-semibold text-stage-text">
              Maximum Ticket Budget (INR)
            </label>
            <input
              id="pref-budget"
              type="number"
              min={0}
              step="50"
              value={maxBudgetInput}
              onChange={(e) => setMaxBudgetInput(e.target.value)}
              placeholder="Leave blank for any budget"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/20 bg-white/5 px-3.5 text-sm text-white outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Responsible AI: Privacy-by-Design Toggle */}
        <div className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-black/40 p-4">
          <div className="space-y-1">
            <label
              htmlFor="privacy-consent-switch"
              className="block text-sm font-semibold text-white"
            >
              Use my booking history for personalized recommendations
            </label>
            <p className="text-xs text-stage-muted">
              Privacy-by-Design control: turning this OFF stops profiling past purchases and limits
              suggestions to generic upcoming showcases. Zero personal data leaves StageCraft to any
              external third-party LLM.
            </p>
          </div>
          <button
            id="privacy-consent-switch"
            type="button"
            role="switch"
            aria-checked={allowHistory}
            onClick={() => setAllowHistory((prev) => !prev)}
            className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${
              allowHistory ? "bg-accent" : "bg-white/20"
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-[#111] shadow transition-transform ${
                allowHistory ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="inline-flex items-center gap-1.5 text-xs text-stage-muted">
            <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Recommender always reserves 1 exploratory diversity slot outside your usual picks.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-6 text-xs font-semibold text-[#111] transition hover:brightness-105 disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </form>
    </div>
  );
}
