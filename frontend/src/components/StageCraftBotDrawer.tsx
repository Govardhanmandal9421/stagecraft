import { useEffect, useState, type FormEvent } from "react";
import {
  Bot,
  CalendarClock,
  CheckCircle2,
  Compass,
  Send,
  Sparkles,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { eventsApi } from "../api/client";
import {
  parseBotPrompt,
  recommendConceptsForAttendee,
  suggestNextConceptForAdmin,
  type BotPreferences,
} from "../services/showrunnerAgent";
import type {
  AnalyticsSummary,
  BookingItem,
  EventItem,
  EventPayload,
  OrganizerItem,
  RecommendedEvent,
  UserRole,
} from "../types/api";
import { formatCurrency, formatShortDate } from "../utils/format";

export interface StageCraftBotDrawerProps {
  userRole: UserRole;
  events: EventItem[];
  bookings: BookingItem[];
  analytics: AnalyticsSummary | null;
  organizers?: OrganizerItem[];
  onSelectEventToBook: (event: EventItem, tickets: number) => void;
  onDraftConcept?: (draft: EventPayload) => void;
}

type BotTab = "concierge" | "advisor";

const PARTY_OPTIONS = [1, 2, 4] as const;
const BUDGET_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: "Any Budget", value: null },
  { label: "Free Only", value: 0 },
  { label: "≤ ₹1,000", value: 1000 },
  { label: "≤ ₹1,500", value: 1500 },
];
const CATEGORY_PREFS = ["all", "concert", "conference", "workshop", "sports", "theatre"];

const QUICK_STARTERS = [
  "Best annual events",
  "Events under ₹1000",
  "How do I cancel?",
] as const;

function buildPolicyOrGuardrailReply(
  rawPrompt: string
): { kind: "policy" | "fallback"; message: string } | null {
  const lower = rawPrompt.trim().toLowerCase();
  if (
    /\b(cancel|refund|policy|policies|e-?ticket|print|qr|idempoten|check.?in)\b/i.test(lower)
  ) {
    return {
      kind: "policy",
      message:
        "StageCraft Policy: You can cancel confirmed upcoming bookings anytime before event start from My Bookings—seats return immediately and your booking unit price stays locked at reservation time. Each booking also issues an offline printable e-ticket with a unique SC reference verified at venue entry.",
    };
  }
  const hasDiscoverySignal =
    /\b(concert|music|conference|tech|ai|summit|workshop|bootcamp|hack|sports|marathon|theatre|play|comedy|annual|flagship|classic|free|under|below|max|mumbai|pune|delhi|bangalore|bengaluru|hyderabad|ahmedabad|ticket|seat|recommend|event|show|next|weekend)\b/i.test(
      lower
    );
  if (!hasDiscoverySignal) {
    return {
      kind: "fallback",
      message:
        "I only answer using verified StageCraft events, live seat counts, and booking policies. Try asking for annual flagships, events under ₹1000, a city/category, or how cancellations work.",
    };
  }
  return null;
}

export function StageCraftBotDrawer({
  userRole,
  events,
  bookings,
  analytics,
  organizers = [],
  onSelectEventToBook,
  onDraftConcept,
}: StageCraftBotDrawerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BotTab>("concierge");
  const [promptInput, setPromptInput] = useState("");
  const [prefs, setPrefs] = useState<BotPreferences>({
    partySize: 1,
    category: "all",
    city: undefined,
    maxBudget: null,
    onlySubscribed: false,
  });
  const [annualOnly, setAnnualOnly] = useState(false);
  const [botNotice, setBotNotice] = useState<{ kind: "policy" | "fallback"; message: string } | null>(
    null
  );
  const [smartSignals, setSmartSignals] = useState<string[]>([]);
  const [smartMatches, setSmartMatches] = useState<EventItem[] | null>(null);
  const [serverRecs, setServerRecs] = useState<RecommendedEvent[]>([]);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function syncServerRecommendations(nextPrefs: BotPreferences) {
    if (typeof fetch !== "function") return;
    setSyncing(true);
    try {
      const data = await eventsApi.recommendations({
        category: nextPrefs.category,
        venue: nextPrefs.city,
        max_price: nextPrefs.maxBudget ?? undefined,
        tickets: nextPrefs.partySize,
        limit: 4,
      });
      setServerRecs(Array.isArray(data) ? data : []);
    } catch {
      // Fall back silently to local deterministic agent scoring when unmocked/offline
    } finally {
      setSyncing(false);
    }
  }

  async function runPromptQuery(rawText: string) {
    const cleaned = rawText.trim();
    if (!cleaned) return;
    setPromptInput(cleaned);

    const policyOrFallback = buildPolicyOrGuardrailReply(cleaned);
    if (policyOrFallback) {
      setBotNotice(policyOrFallback);
      setSmartSignals([]);
      setSmartMatches(null);
      return;
    }

    setBotNotice(null);
    const wantsAnnual = /\b(annual|flagship|classic|yearly)\b/i.test(cleaned);
    setAnnualOnly(wantsAnnual);

    const parsed = parseBotPrompt(cleaned);
    const updated: BotPreferences = {
      partySize: parsed.partySize,
      category: parsed.category ?? "all",
      city: parsed.city,
      maxBudget: parsed.maxBudget ?? null,
      onlySubscribed: parsed.onlySubscribed ?? false,
    };
    setPrefs(updated);

    if (wantsAnnual) {
      setSyncing(true);
      try {
        const annualRows = await eventsApi.search({ annual_only: true });
        setSmartSignals(["annual_flagship: true"]);
        setSmartMatches(Array.isArray(annualRows) ? annualRows : null);
      } catch {
        setSmartSignals(["annual_flagship: true"]);
        setSmartMatches(null);
      } finally {
        setSyncing(false);
      }
      return;
    }

    setSyncing(true);
    try {
      const [smartResp, recResp] = await Promise.all([
        eventsApi.smartSearch(cleaned).catch(() => null),
        eventsApi
          .recommendations({
            category: updated.category,
            venue: updated.city,
            max_price: updated.maxBudget ?? undefined,
            tickets: updated.partySize,
            limit: 4,
          })
          .catch(() => []),
      ]);
      if (smartResp) {
        setSmartSignals(smartResp.signals ?? []);
        setSmartMatches(smartResp.results ?? null);
      } else {
        setSmartSignals([]);
        setSmartMatches(null);
      }
      setServerRecs(Array.isArray(recResp) ? recResp : []);
    } finally {
      setSyncing(false);
    }
  }

  function applyPrompt(e: FormEvent) {
    e.preventDefault();
    void runPromptQuery(promptInput);
  }

  const candidateEvents = smartMatches ?? (annualOnly ? events.filter((ev) => ev.is_annual) : events);
  const attendeePicks = recommendConceptsForAttendee(
    candidateEvents,
    bookings,
    annualOnly ? { ...prefs, category: "all" } : prefs,
    organizers
  );
  const serverReasonById = new Map<number, RecommendedEvent>(
    serverRecs.map((rec) => [rec.event.id, rec])
  );
  const adminSuggestions =
    userRole === "admin" ? suggestNextConceptForAdmin(events, analytics, organizers) : [];

  return (
    <>
      {/* Floating Side Bot Launcher */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Toggle Showrunner Bot"
        className="no-print fixed bottom-5 right-5 z-40 inline-flex min-h-[48px] items-center gap-2.5 rounded-full border border-accent/40 bg-[#141418]/95 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_14px_35px_rgba(0,0,0,0.45)] backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 hover:border-accent"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-[#111]">
          <Bot className="h-4 w-4" aria-hidden="true" />
        </span>
        <span>Showrunner Bot</span>
      </button>

      {/* Slide-over Side Bot Panel */}
      {open && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm">
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="StageCraft Showrunner Bot"
            className="flex h-full w-full flex-col border-l border-white/15 bg-[#101015] text-white shadow-2xl sm:w-[420px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-[#111]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold leading-tight text-white">
                    Showrunner Bot
                  </h2>
                  <p className="text-xs text-stage-muted">
                    Grounded • Offline • Deterministic
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Showrunner Bot"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-stage-muted hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Dual-role Tabs for Admins */}
            {userRole === "admin" && (
              <div className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-black/40 p-2.5">
                <button
                  type="button"
                  onClick={() => setTab("concierge")}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
                    tab === "concierge"
                      ? "bg-white text-black shadow"
                      : "text-stage-muted hover:text-white"
                  }`}
                >
                  Preference Match
                </button>
                <button
                  type="button"
                  onClick={() => setTab("advisor")}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
                    tab === "advisor"
                      ? "bg-accent text-[#111] shadow"
                      : "text-stage-muted hover:text-white"
                  }`}
                >
                  Concept Advisor
                </button>
              </div>
            )}

            {/* Main Scroll Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {tab === "concierge" ? (
                <>
                  {/* Quick-Action Grounded Starters */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stage-muted">
                      Quick Actions
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => void runPromptQuery(starter)}
                          className="min-h-[34px] rounded-full border border-accent/35 bg-accent/10 px-3 text-xs font-medium text-accent transition hover:bg-accent hover:text-[#111]"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  </div>

                  {botNotice && (
                    <div
                      role="status"
                      className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
                        botNotice.kind === "policy"
                          ? "border-sky-400/40 bg-sky-500/15 text-sky-100"
                          : "border-amber-400/40 bg-amber-500/15 text-amber-100"
                      }`}
                    >
                      {botNotice.message}
                    </div>
                  )}

                  {smartSignals.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px]">
                      <span className="font-semibold text-accent">Live Query:</span>
                      {smartSignals.map((sig) => (
                        <span
                          key={sig}
                          className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white"
                        >
                          {sig}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Ticket Count / Group Size */}
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stage-muted">
                      <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      Tickets Needed
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {PARTY_OPTIONS.map((count) => {
                        const active = prefs.partySize === count;
                        const label = count === 1 ? "1 Ticket" : `${count} Tickets`;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => {
                              const next = { ...prefs, partySize: count };
                              setPrefs(next);
                              void syncServerRecommendations(next);
                            }}
                            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                              active
                                ? "bg-accent text-[#111]"
                                : "border border-white/15 bg-white/5 text-stage-text hover:bg-white/10"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() =>
                          setPrefs((prev) => ({
                            ...prev,
                            onlySubscribed: !prev.onlySubscribed,
                          }))
                        }
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                          prefs.onlySubscribed
                            ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                            : "border border-white/15 bg-white/5 text-stage-muted hover:text-white"
                        }`}
                      >
                        Followed Hosts Only
                      </button>
                    </div>
                  </div>

                  {/* Category & Budget Quick Preferences */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_PREFS.map((cat) => {
                        const active = (prefs.category ?? "all") === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              const next = { ...prefs, category: cat };
                              setPrefs(next);
                              void syncServerRecommendations(next);
                            }}
                            className={`min-h-[32px] rounded-full px-2.5 text-xs capitalize transition ${
                              active
                                ? "bg-white text-black font-semibold"
                                : "bg-white/5 text-stage-muted hover:bg-white/15 hover:text-white"
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {BUDGET_OPTIONS.map((opt) => {
                        const active = (prefs.maxBudget ?? null) === opt.value;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => {
                              const next = { ...prefs, maxBudget: opt.value };
                              setPrefs(next);
                              void syncServerRecommendations(next);
                            }}
                            className={`min-h-[32px] rounded-full px-2.5 text-xs transition ${
                              active
                                ? "border border-accent bg-accent/20 text-accent font-semibold"
                                : "border border-white/10 bg-white/5 text-stage-muted hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ranked Recommendations List */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between text-xs text-stage-muted">
                      <span>
                        Top picks for <strong className="text-white">{prefs.partySize}</strong>{" "}
                        {prefs.partySize === 1 ? "ticket" : "tickets"}
                      </span>
                      {syncing && <span className="text-accent">Syncing...</span>}
                    </div>

                    {attendeePicks.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/15 bg-white/5 p-5 text-center text-xs text-stage-muted">
                        No upcoming events have {prefs.partySize}+ open seats matching these filters.
                        Try clearing filters or switching off Followed Hosts Only.
                      </div>
                    ) : (
                      attendeePicks.slice(0, 4).map((pick) => {
                        const serverMatch = serverReasonById.get(pick.event.id);
                        return (
                          <article
                            key={pick.event.id}
                            className="rounded-2xl border border-white/10 bg-[#17171f] p-4 transition hover:border-white/25"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                                {pick.headlineTag} • {pick.score}%
                              </span>
                              <span className="text-xs font-semibold text-white tabular-nums">
                                {pick.groupTotal === 0
                                  ? "Free"
                                  : formatCurrency(pick.groupTotal, false)}
                              </span>
                            </div>

                            <h3 className="mt-2 text-sm font-semibold text-white">
                              {pick.event.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-stage-muted">
                              {formatShortDate(pick.event.date_time)} • {pick.event.venue}
                            </p>

                            {pick.hostName && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Host: {pick.hostName}
                              </p>
                            )}

                            <ul className="mt-2.5 space-y-1 text-[11px] text-stage-muted">
                              {pick.reasons.slice(0, 3).map((r) => (
                                <li key={r} className="flex items-start gap-1.5">
                                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                                  <span>{r}</span>
                                </li>
                              ))}
                              {serverMatch && (
                                <li className="flex items-start gap-1.5 text-sky-300">
                                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                                  <span>API Affinity: {serverMatch.reason}</span>
                                </li>
                              )}
                            </ul>

                            {pick.conflictEventName && (
                              <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[11px] text-amber-200">
                                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                                Overlaps with {pick.conflictEventName}
                              </p>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                onSelectEventToBook(pick.event, prefs.partySize);
                                setOpen(false);
                              }}
                              className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-[#111] transition hover:brightness-105"
                            >
                              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                              Book {prefs.partySize}{" "}
                              {prefs.partySize === 1 ? "Ticket" : "Tickets"}
                            </button>
                          </article>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                /* Admin Concept Advisor Tab */
                <div className="space-y-3">
                  <div className="rounded-2xl border border-accent/25 bg-accent/10 p-3.5 text-xs text-stage-text">
                    <p className="flex items-center gap-1.5 font-semibold text-accent">
                      <Compass className="h-4 w-4" aria-hidden="true" />
                      Best Concept Selector
                    </p>
                    <p className="mt-1 text-stage-muted">
                      Ranked by live occupancy velocity, sell-out risk, and active city/committee
                      coverage gaps.
                    </p>
                  </div>

                  {adminSuggestions.map((concept) => (
                    <article
                      key={concept.category}
                      className="rounded-2xl border border-white/10 bg-[#17171f] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                          {concept.category} • {concept.suggestedCity}
                        </span>
                        <span className="text-xs font-bold text-emerald-300 tabular-nums">
                          {concept.confidenceScore}% Fit
                        </span>
                      </div>

                      <h3 className="mt-2 text-sm font-semibold text-white">
                        {concept.conceptTitle}
                      </h3>
                      <p className="mt-1 text-xs text-stage-muted">
                        Suggested pricing {formatCurrency(concept.suggestedPrice, false)} •{" "}
                        {concept.suggestedSeats} seats
                      </p>

                      <ul className="mt-2.5 space-y-1 text-[11px] text-stage-muted">
                        {concept.rationale.map((line) => (
                          <li key={line} className="flex items-start gap-1.5">
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>

                      {onDraftConcept && (
                        <button
                          type="button"
                          onClick={() => {
                            onDraftConcept(concept.draftPayload);
                            setOpen(false);
                          }}
                          className="mt-3 min-h-[38px] w-full rounded-xl bg-white px-3 text-xs font-semibold text-[#111] transition hover:bg-accent"
                        >
                          Draft This Concept
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Prompt Input for Natural Language Preferences */}
            {tab === "concierge" && (
              <form
                onSubmit={applyPrompt}
                className="border-t border-white/10 bg-black/50 p-3.5"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    aria-label="Ask Showrunner Bot"
                    placeholder='e.g. "concert for 2 under 1500 in Mumbai"'
                    className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-white placeholder:text-stage-muted/60 outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    aria-label="Send preference prompt"
                    className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-accent px-3 text-[#111] transition hover:brightness-105"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
