import { useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Ticket,
  TrendingUp,
  X,
} from "lucide-react";
import { eventsApi } from "../api/client";
import type {
  EventItem,
  OrganizerItem,
  RecommendedEvent,
  SearchFilterParams,
  SmartSearchResponse,
} from "../types/api";
import { formatCurrency, formatEventDate, isPastDate } from "../utils/format";
import { EventArt } from "./EventArt";

interface EventsDashboardProps {
  events: EventItem[];
  recommendations: RecommendedEvent[];
  loading: boolean;
  hostFilter?: OrganizerItem | null;
  onClearHostFilter?: () => void;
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

const EMPTY_FILTERS: SearchFilterParams = {
  name: "",
  venue: "",
  category: "all",
  min_price: "",
  max_price: "",
  start_date: "",
  end_date: "",
  annual_only: false,
};

function validateRangeFilters(f: SearchFilterParams): string | null {
  const minVal = f.min_price?.trim() ? Number(f.min_price) : null;
  const maxVal = f.max_price?.trim() ? Number(f.max_price) : null;
  if (minVal !== null && maxVal !== null && minVal > maxVal) {
    return "Minimum price cannot exceed maximum price.";
  }
  if (f.start_date && f.end_date && f.start_date > f.end_date) {
    return "Start date cannot be later than end date.";
  }
  return null;
}

interface ActiveFilterChip {
  key: keyof SearchFilterParams;
  label: string;
}

function getActiveFilterChips(f: SearchFilterParams): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  if (f.name?.trim()) chips.push({ key: "name", label: `Name: ${f.name.trim()}` });
  if (f.venue?.trim()) chips.push({ key: "venue", label: `Venue: ${f.venue.trim()}` });
  if (f.category && f.category !== "all") chips.push({ key: "category", label: `Category: ${f.category}` });
  if (f.min_price?.trim()) chips.push({ key: "min_price", label: `Min ₹${f.min_price.trim()}` });
  if (f.max_price?.trim()) chips.push({ key: "max_price", label: `Max ₹${f.max_price.trim()}` });
  if (f.start_date) chips.push({ key: "start_date", label: `From ${f.start_date}` });
  if (f.end_date) chips.push({ key: "end_date", label: `Until ${f.end_date}` });
  if (f.annual_only) chips.push({ key: "annual_only", label: "Yearly Classics Only" });
  return chips;
}

function formatOrdinalEdition(edition: number | null | undefined): string {
  if (!edition) return "Annual";
  const mod100 = edition % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${edition}th Edition`;
  const last = edition % 10;
  const suffix = last === 1 ? "st" : last === 2 ? "nd" : last === 3 ? "rd" : "th";
  return `${edition}${suffix} Edition`;
}

export function EventsDashboard({
  events,
  recommendations,
  loading,
  hostFilter = null,
  onClearHostFilter,
  onSelectEventToBook,
  onEventsChanged,
  onResetCatalog,
}: EventsDashboardProps) {
  const [smartQuery, setSmartQuery] = useState("");
  const [smartMeta, setSmartMeta] = useState<SmartSearchResponse | null>(null);
  const [filters, setFilters] = useState<SearchFilterParams>(EMPTY_FILTERS);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const railRef = useRef<HTMLDivElement | null>(null);
  const recRailRef = useRef<HTMLDivElement | null>(null);

  const rangeValidationError = validateRangeFilters(filters);
  const activeChips = getActiveFilterChips(filters);

  const displayedEvents = hostFilter
    ? events.filter((ev) => hostFilter.hosted_event_ids.includes(ev.id))
    : events;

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
    const inlineErr = validateRangeFilters(active);
    if (inlineErr) return;

    setSmartMeta(null);
    setSearchError(null);
    setSearching(true);
    try {
      const results = await eventsApi.search(active);
      onEventsChanged(results);
      setFilterDrawerOpen(false);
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
    setFilters(EMPTY_FILTERS);
    onClearHostFilter?.();
    await onResetCatalog();
  }

  function removeFilterChip(key: keyof SearchFilterParams) {
    const updated: SearchFilterParams = {
      ...filters,
      [key]: key === "category" ? "all" : key === "annual_only" ? false : "",
    };
    setFilters(updated);
    void handleStructuredSearch(undefined, updated);
  }

  function slideRail(ref: { current: HTMLDivElement | null }, direction: -1 | 1) {
    const container = ref.current;
    if (!container) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollBy({
      left: direction * 360,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }

  return (
    <div className="space-y-10">
      {/* Prototype Centered Search Console */}
      <section className="rounded-[28px] bg-[#161617] px-5 py-8 text-center text-white shadow-xl sm:px-10 sm:py-10">
        <div className="mx-auto max-w-2xl">
          <span
            title="100% deterministic offline parsing — no personal data sent to external LLMs"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-accent"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Smart Discovery • Deterministic &amp; Offline
          </span>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            Choose your night.
          </h2>
          <p className="mt-2.5 text-sm text-stage-muted">
            Search naturally by category, city, or budget—or use quick filters and scroll through live events.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSmartSearch();
            }}
            className="mx-auto mt-6 flex max-w-xl flex-col gap-2.5 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-stage-muted" />
              <input
                type="text"
                value={smartQuery}
                onChange={(e) => setSmartQuery(e.target.value)}
                placeholder='Try "music in Mumbai under 1500"'
                aria-label="Smart natural language event search"
                className="min-h-[46px] w-full rounded-xl border border-white/20 bg-white/10 py-2.5 pl-11 pr-4 text-sm text-white placeholder:text-stage-muted/70 outline-none focus:border-accent"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-[#111] transition hover:brightness-105 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] font-medium text-stage-muted">Try:</span>
            {SMART_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  setSmartQuery(prompt);
                  void handleSmartSearch(prompt);
                }}
                className="min-h-[34px] rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-stage-text transition hover:border-accent/50 hover:bg-white/15"
              >
                {prompt}
              </button>
            ))}
          </div>

          {smartMeta && (
            <div
              aria-live="polite"
              className="mx-auto mt-5 flex max-w-xl flex-wrap items-center gap-2 rounded-2xl border border-accent/35 bg-accent/10 px-4 py-2.5 text-left text-xs"
            >
              <span className="font-semibold text-accent">NLP Interpreted:</span>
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
                <span className="text-stage-muted">General match ({smartMeta.results.length})</span>
              )}
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset
              </button>
            </div>
          )}

          {/* Segmented Category Control + Filters Drawer Trigger */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <div
              role="group"
              aria-label="Category"
              className="inline-flex flex-wrap justify-center rounded-xl bg-white/10 p-1"
            >
              {CATEGORIES.map((cat) => {
                const active = (filters.category ?? "all") === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next = { ...filters, category: cat };
                      setFilters(next);
                      void handleStructuredSearch(undefined, next);
                    }}
                    className={`min-h-[38px] rounded-[9px] px-4 text-xs font-semibold capitalize transition duration-200 ${
                      active
                        ? "bg-white text-black shadow"
                        : "text-stage-text hover:text-accent"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={Boolean(filters.annual_only)}
              onClick={() => {
                const next = { ...filters, annual_only: !filters.annual_only };
                setFilters(next);
                void handleStructuredSearch(undefined, next);
              }}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold transition ${
                filters.annual_only
                  ? "border-accent bg-accent text-[#111]"
                  : "border-white/20 bg-white/5 text-white hover:border-accent"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Yearly Classics
            </button>

            <button
              type="button"
              onClick={() => setFilterDrawerOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 text-xs font-semibold text-white transition hover:border-accent"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
              {activeChips.length > 0 && (
                <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-[#111]">
                  {activeChips.length}
                </span>
              )}
            </button>

            {(activeChips.length > 0 || smartMeta || hostFilter) && (
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-stage-muted hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Removable Filter Chips & Host Filter Pill */}
      {(activeChips.length > 0 || hostFilter) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold opacity-70">Active filters:</span>
          {hostFilter && (
            <button
              type="button"
              onClick={() => onClearHostFilter?.()}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-accent bg-accent/15 px-3 py-1 text-xs font-semibold"
            >
              Host: {hostFilter.name}
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => removeFilterChip(chip.key)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/15 bg-[#1c1c21] px-3 py-1 text-xs font-medium text-white hover:border-accent"
            >
              {chip.label}
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {/* Error State with Retry */}
      {searchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-950/80 px-5 py-4 text-sm text-rose-100"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 text-rose-400" aria-hidden="true" />
            {searchError}
          </span>
          <button
            type="button"
            onClick={() => void handleClearAll()}
            className="min-h-[36px] rounded-xl bg-white px-3.5 text-xs font-semibold text-black hover:bg-accent"
          >
            Retry
          </button>
        </div>
      )}

      {/* Primary Snapping Horizontal Event Rail */}
      <section aria-labelledby="catalog-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="catalog-heading" className="text-2xl font-semibold tracking-tight text-current">
              Upcoming Events ({displayedEvents.length})
            </h2>
            <p className="text-xs opacity-70" aria-live="polite">
              Real seat counts and ticket prices—scroll sideways or use arrow buttons.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => slideRail(railRef, -1)}
              aria-label="Previous events"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#161617] text-lg font-semibold text-white transition hover:border-accent"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => slideRail(railRef, 1)}
              aria-label="Next events"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#161617] text-lg font-semibold text-white transition hover:border-accent"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="sc-no-scrollbar flex gap-5 overflow-x-auto pb-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[410px] w-[330px] shrink-0 animate-pulse rounded-[22px] bg-[#161617]/80"
              />
            ))}
          </div>
        ) : displayedEvents.length === 0 ? (
          <div className="rounded-[24px] border border-white/15 bg-[#161617] p-12 text-center text-white">
            <p className="text-xl font-semibold">No matching upcoming events found</p>
            <p className="mt-1.5 text-sm text-stage-muted">
              Try clearing your filters, choosing another category, or asking the Showrunner Bot.
            </p>
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="mt-5 min-h-[44px] rounded-xl bg-accent px-5 text-xs font-semibold text-[#111] hover:brightness-105"
            >
              Show All Upcoming Events
            </button>
          </div>
        ) : (
          <div
            ref={railRef}
            className="sc-no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 pt-1"
          >
            {displayedEvents.map((ev) => {
              const soldOut = ev.seats_available <= 0;
              const started = isPastDate(ev.date_time);
              const disabled = soldOut || started;
              const capacity = Math.max(ev.total_seats, ev.seats_available, 1);
              const remainingPct = Math.min(
                100,
                Math.round((ev.seats_available / capacity) * 100)
              );
              const lowSeats = !soldOut && !started && (ev.seats_available <= 10 || remainingPct <= 25);

              return (
                <article
                  key={ev.id}
                  className={`group flex w-[min(330px,84vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] bg-[#161617] text-white shadow-lg transition duration-300 hover:-translate-y-1.5 ${
                    disabled ? "opacity-80" : ""
                  }`}
                >
                  <div className="relative h-48 w-full overflow-hidden bg-[#0c0c10]">
                    <EventArt
                      category={ev.category}
                      title={ev.name}
                      seed={ev.id}
                      width={660}
                      height={440}
                      className={`h-full w-full object-cover transition duration-500 ease-out group-hover:scale-105 ${
                        disabled ? "grayscale-[45%] brightness-75" : ""
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/55"
                    />
                    <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                          {ev.category}
                        </span>
                        {ev.is_annual && (
                          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-bold text-[#111]">
                            Annual Flagship • {formatOrdinalEdition(ev.edition_number)}
                          </span>
                        )}
                      </div>
                      <span className="rounded-md bg-black/60 px-2 py-0.5 font-mono text-[11px] font-semibold backdrop-blur-md">
                        {ev.event_code}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="text-lg font-semibold leading-snug text-white">
                        {ev.name}
                      </h3>
                      {ev.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-stage-muted">
                          {ev.description}
                        </p>
                      )}

                      <div className="mt-4 space-y-1.5 text-xs text-stage-muted">
                        <p className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>{formatEventDate(ev.date_time)}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span className="truncate">{ev.venue}</span>
                        </p>
                        {ev.organizer_name && (
                          <p className="truncate text-[11px] text-white/80">
                            Host: <span className="font-medium text-white">{ev.organizer_name}</span>
                            {ev.committee_partner_firms && ev.committee_partner_firms.length > 0 && (
                              <span className="text-stage-muted">
                                {" "}
                                • {ev.committee_partner_firms.length} partner firms
                              </span>
                            )}
                          </p>
                        )}
                        {ev.is_annual && ev.past_avg_attendance_pct != null && (
                          <p className="text-[11px] font-medium text-emerald-300">
                            Past track record: {ev.past_avg_attendance_pct}% avg sell-through
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span
                            className={
                              soldOut
                                ? "text-rose-400"
                                : started
                                  ? "text-stage-muted"
                                  : lowSeats
                                    ? "text-amber-400"
                                    : "text-emerald-400"
                            }
                          >
                            {soldOut
                              ? "Sold out"
                              : started
                                ? "Started"
                                : ev.seats_available <= 10
                                  ? `Only ${ev.seats_available} left`
                                  : `${ev.seats_available} seats left`}
                          </span>
                          <span className="text-stage-muted tabular-nums">{ev.total_seats} cap</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full ${
                              soldOut
                                ? "bg-rose-500"
                                : lowSeats
                                  ? "bg-amber-400"
                                  : "bg-accent"
                            }`}
                            style={{ width: `${soldOut ? 100 : Math.max(8, remainingPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-stage-muted">
                            Per Ticket
                          </span>
                          <span className="text-xl font-bold text-white tabular-nums">
                            {formatCurrency(ev.ticket_price)}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onSelectEventToBook(ev)}
                          className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
                            disabled
                              ? "cursor-not-allowed bg-white/15 text-stage-muted"
                              : "bg-accent text-[#111] shadow-sm hover:brightness-105"
                          }`}
                        >
                          <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                          {soldOut ? "Sold Out" : started ? "Started" : "Book Tickets"}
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

      {/* Second Snapping Rail: Personalized Recommendations */}
      {recommendations.length > 0 && !smartMeta && !hostFilter && (
        <section aria-labelledby="rec-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 id="rec-heading" className="text-xl font-semibold tracking-tight text-current">
                Recommended For You
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden text-xs opacity-70 sm:inline">
                Ranked by affinity, subscriptions &amp; seat availability
              </span>
              <button
                type="button"
                onClick={() => slideRail(recRailRef, -1)}
                aria-label="Previous recommendations"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#161617] text-white"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => slideRail(recRailRef, 1)}
                aria-label="Next recommendations"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#161617] text-white"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={recRailRef}
            className="sc-no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
          >
            {recommendations.map((rec) => {
              const past = isPastDate(rec.event.date_time);
              const soldOut = rec.event.seats_available <= 0;
              return (
                <article
                  key={rec.event.id}
                  className="flex w-[min(320px,82vw)] shrink-0 snap-start flex-col justify-between rounded-[20px] border border-white/10 bg-[#161617] p-5 text-white shadow transition hover:border-accent/50"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-[11px] font-bold text-accent">
                        {Math.round(rec.score)}% Match
                      </span>
                      {rec.is_exploratory && (
                        <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                          Explore Outside Your Usual Picks
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-semibold text-stage-muted">
                        {rec.event.event_code}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-base font-semibold text-white">
                      {rec.event.name}
                    </h3>
                    <p className="mt-1.5 text-xs font-medium text-sky-300">{rec.reason}</p>
                    {rec.match_factors && rec.match_factors.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {rec.match_factors.slice(0, 3).map((factor) => (
                          <span
                            key={factor}
                            className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-stage-muted"
                          >
                            {factor}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                    <span className="text-base font-bold text-white tabular-nums">
                      {formatCurrency(rec.event.ticket_price)}
                    </span>
                    <button
                      type="button"
                      disabled={soldOut || past}
                      onClick={() => onSelectEventToBook(rec.event)}
                      className="min-h-[38px] rounded-xl bg-white px-3.5 text-xs font-semibold text-[#111] transition hover:bg-accent disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-stage-muted"
                    >
                      {soldOut ? "Sold Out" : past ? "Started" : "Quick Book"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Slide-In Structured Filter Panel */}
      {filterDrawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div
            role="region"
            aria-label="Filter events"
            className="flex h-full w-full flex-col border-l border-white/15 bg-[#121216] p-6 text-white shadow-2xl sm:w-[390px]"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="text-lg font-semibold">Filter Events</h3>
                <p className="text-xs text-stage-muted">Narrow results using structured criteria</p>
              </div>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                aria-label="Close filter panel"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-stage-muted hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleStructuredSearch(e)}
              className="mt-5 flex flex-1 flex-col justify-between gap-4 overflow-y-auto"
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="flt-name" className="block text-xs font-semibold text-stage-text">
                    Event Name
                  </label>
                  <input
                    id="flt-name"
                    type="text"
                    placeholder="e.g. Summit, Unplugged"
                    value={filters.name ?? ""}
                    onChange={(e) => setFilters({ ...filters, name: e.target.value })}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-sm text-white outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label htmlFor="flt-venue" className="block text-xs font-semibold text-stage-text">
                    Venue or City
                  </label>
                  <input
                    id="flt-venue"
                    type="text"
                    placeholder="e.g. Mumbai, Pune"
                    value={filters.venue ?? ""}
                    onChange={(e) => setFilters({ ...filters, venue: e.target.value })}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-sm text-white outline-none focus:border-accent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="flt-min-price"
                      className="block text-xs font-semibold text-stage-text"
                    >
                      Minimum Price (₹)
                    </label>
                    <input
                      id="flt-min-price"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={filters.min_price ?? ""}
                      onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-sm text-white outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="flt-max-price"
                      className="block text-xs font-semibold text-stage-text"
                    >
                      Maximum Price (₹)
                    </label>
                    <input
                      id="flt-max-price"
                      type="number"
                      min={0}
                      placeholder="5000"
                      value={filters.max_price ?? ""}
                      onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-sm text-white outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="flt-start"
                      className="block text-xs font-semibold text-stage-text"
                    >
                      Start Date
                    </label>
                    <input
                      id="flt-start"
                      type="date"
                      value={filters.start_date ?? ""}
                      onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-xs text-white outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label htmlFor="flt-end" className="block text-xs font-semibold text-stage-text">
                      End Date
                    </label>
                    <input
                      id="flt-end"
                      type="date"
                      value={filters.end_date ?? ""}
                      onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-xs text-white outline-none focus:border-accent"
                    />
                  </div>
                </div>

                {rangeValidationError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-400/40 bg-rose-950/80 px-3 py-2 text-xs font-medium text-rose-200"
                  >
                    {rangeValidationError}
                  </p>
                )}
              </div>

              <div className="flex gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="min-h-[44px] flex-1 rounded-xl border border-white/20 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Clear All
                </button>
                <button
                  type="submit"
                  disabled={searching || Boolean(rangeValidationError)}
                  className="min-h-[44px] flex-1 rounded-xl bg-accent text-xs font-semibold text-[#111] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {searching ? "Applying..." : "Apply Filters"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
