import { useState, type FormEvent } from "react";
import {
  Calendar,
  Filter,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Ticket,
  TrendingUp,
} from "lucide-react";
import { eventsApi } from "../api/client";
import type {
  EventItem,
  RecommendedEvent,
  SearchFilterParams,
  SmartSearchResponse,
} from "../types/api";
import { formatCurrency, formatEventDate, getCategoryTheme, isPastDate } from "../utils/format";
import { EventArt } from "./EventArt";

interface EventsDashboardProps {
  events: EventItem[];
  recommendations: RecommendedEvent[];
  loading: boolean;
  onSelectEventToBook: (event: EventItem) => void;
  onEventsChanged: (events: EventItem[]) => void;
  onResetCatalog: () => Promise<void>;
}

const CATEGORIES = ["all", "concert", "conference", "sports", "theatre", "workshop"];
const SMART_PROMPTS = [
  "Concerts in Mumbai under 1500",
  "Tech summits in Pune",
  "Free workshops in Mumbai",
  "Sports events under 1000",
];

export function EventsDashboard({
  events,
  recommendations,
  loading,
  onSelectEventToBook,
  onEventsChanged,
  onResetCatalog,
}: EventsDashboardProps) {
  const [smartQuery, setSmartQuery] = useState("");
  const [smartMeta, setSmartMeta] = useState<SmartSearchResponse | null>(null);
  const [filters, setFilters] = useState<SearchFilterParams>({
    name: "",
    venue: "",
    category: "all",
    min_price: "",
    max_price: "",
    start_date: "",
    end_date: "",
  });
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  async function handleSmartSearch(queryOverride?: string) {
    const q = (queryOverride ?? smartQuery).trim();
    if (!q) {
      await handleClearAll();
      return;
    }
    setSearchError(null);
    setSearching(true);
    try {
      const resp = await eventsApi.smartSearch(q);
      setSmartMeta(resp);
      onEventsChanged(resp.results);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Smart search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function handleStructuredSearch(e?: FormEvent, nextFilters?: SearchFilterParams) {
    e?.preventDefault();
    const active = nextFilters ?? filters;
    setSmartMeta(null);
    setSearchError(null);
    setSearching(true);
    try {
      const results = await eventsApi.search(active);
      onEventsChanged(results);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Filter query failed.");
    } finally {
      setSearching(false);
    }
  }

  async function handleClearAll() {
    setSmartQuery("");
    setSmartMeta(null);
    setSearchError(null);
    setFilters({
      name: "",
      venue: "",
      category: "all",
      min_price: "",
      max_price: "",
      start_date: "",
      end_date: "",
    });
    await onResetCatalog();
  }

  return (
    <div className="space-y-8">
      {/* NLP Smart Search Header */}
      <section className="relative overflow-hidden rounded-3xl bg-[#161617] p-6 text-white shadow-lg sm:p-8">
        <div className="relative z-10 max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            NLP Intent Search &amp; Real-Time Availability
          </span>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-4xl">
            Choose your night.
          </h2>
          <p className="mt-2 text-sm text-stage-muted">
            Search naturally by vibe, city, category, or budget—or filter manually below.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSmartSearch();
            }}
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={smartQuery}
                onChange={(e) => setSmartQuery(e.target.value)}
                placeholder='Try "music concerts in Mumbai under 1500"'
                aria-label="Smart natural language event search"
                className="w-full rounded-2xl border border-white/15 bg-white/10 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-400 outline-none backdrop-blur-sm focus:border-rose-400 focus:bg-white/15"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {searching ? "Searching..." : "Smart Search"}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400">Try:</span>
            {SMART_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  setSmartQuery(prompt);
                  void handleSmartSearch(prompt);
                }}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-200 transition hover:bg-white/15"
              >
                {prompt}
              </button>
            ))}
          </div>

          {smartMeta && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-400/30 bg-indigo-500/15 px-4 py-2.5 text-xs">
              <span className="font-semibold text-indigo-200">NLP Interpreted:</span>
              {smartMeta.signals.length > 0 ? (
                smartMeta.signals.map((sig) => (
                  <span
                    key={sig}
                    className="rounded-lg bg-white/15 px-2 py-0.5 font-mono text-[11px] text-white"
                  >
                    {sig}
                  </span>
                ))
              ) : (
                <span className="text-slate-300">Showing general text match</span>
              )}
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="ml-auto inline-flex items-center gap-1 text-rose-200 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Personalized Recommendations */}
      {recommendations.length > 0 && !smartMeta && (
        <section aria-labelledby="rec-heading">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-600" />
              <h2 id="rec-heading" className="font-display text-lg font-bold text-current">
                Recommended For You
              </h2>
            </div>
            <span className="text-xs opacity-70">
              Ranked by booking affinity &amp; availability
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {recommendations.slice(0, 3).map((rec) => {
              const past = isPastDate(rec.event.date_time);
              const soldOut = rec.event.seats_available <= 0;
              return (
                <div
                  key={rec.event.id}
                  className="flex flex-col justify-between rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm transition hover:border-indigo-300"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                        {Math.round(rec.score)}% Match
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-400">
                        {rec.event.event_code}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                      {rec.event.name}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-indigo-600">{rec.reason}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
                    <span className="font-display text-base font-bold text-slate-900">
                      {formatCurrency(rec.event.ticket_price)}
                    </span>
                    <button
                      type="button"
                      disabled={soldOut || past}
                      onClick={() => onSelectEventToBook(rec.event)}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
                    >
                      {soldOut ? "Sold Out" : past ? "Started" : "Quick Book"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Category Pills & Structured Filters */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = (filters.category ?? "all") === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    const next = { ...filters, category: cat };
                    setFilters(next);
                    void handleStructuredSearch(undefined, next);
                  }}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "bg-stone-100 text-slate-700 hover:bg-stone-200"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-50"
            >
              <Filter className="h-3.5 w-3.5" />
              {showAdvanced ? "Hide Filters" : "More Filters"}
            </button>
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-stone-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {showAdvanced && (
          <form
            onSubmit={(e) => void handleStructuredSearch(e)}
            className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-2 lg:grid-cols-6"
          >
            <input
              type="text"
              placeholder="Event name..."
              value={filters.name ?? ""}
              onChange={(e) => setFilters({ ...filters, name: e.target.value })}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
            />
            <input
              type="text"
              placeholder="Venue or city..."
              value={filters.venue ?? ""}
              onChange={(e) => setFilters({ ...filters, venue: e.target.value })}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
            />
            <input
              type="number"
              min={0}
              placeholder="Min ₹"
              value={filters.min_price ?? ""}
              onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
            />
            <input
              type="number"
              min={0}
              placeholder="Max ₹"
              value={filters.max_price ?? ""}
              onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
            />
            <input
              type="date"
              aria-label="Start date"
              value={filters.start_date ?? ""}
              onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
              className="rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
            />
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="End date"
                value={filters.end_date ?? ""}
                onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Apply
              </button>
            </div>
          </form>
        )}

        {searchError && (
          <p className="mt-3 text-xs font-medium text-rose-600" role="alert">
            {searchError}
          </p>
        )}
      </section>

      {/* Upcoming Events Catalog */}
      <section aria-labelledby="catalog-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="catalog-heading" className="font-display text-xl font-bold text-current">
            Upcoming Events ({events.length})
          </h2>
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-3xl border border-stone-200 bg-white p-6"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
            <p className="font-display text-lg font-bold text-slate-800">
              No matching upcoming events found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search query or adjusting price and date filters.
            </p>
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Show All Upcoming Events
            </button>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => {
              const theme = getCategoryTheme(ev.category);
              const soldOut = ev.seats_available <= 0;
              const started = isPastDate(ev.date_time);
              const disabled = soldOut || started;
              const capacity = Math.max(ev.total_seats, ev.seats_available, 1);
              const remainingPct = Math.min(100, Math.round((ev.seats_available / capacity) * 100));
              const lowSeats = !soldOut && remainingPct <= 25;

              return (
                <article
                  key={ev.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-[#101014] text-white">
                    <EventArt
                      category={ev.category}
                      title={ev.name}
                      seed={ev.id}
                      width={660}
                      height={440}
                      className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/55"
                    />
                    <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3.5">
                      <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                        {ev.category}
                      </span>
                      <span className="rounded-md bg-black/55 px-2 py-0.5 font-mono text-[11px] font-semibold backdrop-blur-md">
                        {ev.event_code}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="font-display text-lg font-bold leading-snug text-slate-900">
                        {ev.name}
                      </h3>
                      {ev.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {ev.description}
                        </p>
                      )}

                      <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                        <p className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{formatEventDate(ev.date_time)}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{ev.venue}</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span
                            className={
                              soldOut
                                ? "text-rose-600"
                                : lowSeats
                                  ? "text-amber-600"
                                  : "text-emerald-700"
                            }
                          >
                            {soldOut
                              ? "Sold Out"
                              : lowSeats
                                ? `Selling Fast • ${ev.seats_available} left`
                                : `${ev.seats_available} seats available`}
                          </span>
                          <span className="text-slate-400">{capacity} cap</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                          <div
                            className={`h-full rounded-full ${soldOut ? "bg-rose-400" : theme.bar}`}
                            style={{ width: `${Math.max(soldOut ? 0 : 6, remainingPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <span className="block text-[10px] font-semibold uppercase text-slate-400">
                            Per Ticket
                          </span>
                          <span className="font-display text-xl font-bold text-slate-900">
                            {formatCurrency(ev.ticket_price)}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onSelectEventToBook(ev)}
                          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                            disabled
                              ? "cursor-not-allowed bg-stone-200 text-stone-500"
                              : "bg-rose-600 text-white shadow-sm hover:bg-rose-700"
                          }`}
                        >
                          <Ticket className="h-4 w-4" />
                          {soldOut ? "Sold Out" : started ? "Event Started" : "Book Tickets"}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
