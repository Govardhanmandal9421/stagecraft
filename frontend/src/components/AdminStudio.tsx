import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Edit3,
  Plus,
  PlusCircle,
  QrCode,
  Trash2,
  X,
} from "lucide-react";
import { bookingsApi, eventsApi } from "../api/client";
import type {
  AnalyticsSummary,
  BookingVerifyResponse,
  EventItem,
  EventPayload,
  OrganizerItem,
} from "../types/api";
import { formatCurrency, formatShortDate, isPastDate } from "../utils/format";

interface AdminStudioProps {
  events: EventItem[];
  analytics: AnalyticsSummary | null;
  organizers?: OrganizerItem[];
  initialDraft?: EventPayload | null;
  onClearDraft?: () => void;
  onRefreshAll: () => Promise<void>;
}

const DEFAULT_FORM: EventPayload = {
  event_code: "",
  name: "",
  venue: "",
  category: "conference",
  description: "",
  date_time: "",
  ticket_price: 999,
  seats_available: 50,
  organizer_id: null,
  is_annual: false,
  edition_number: null,
  series_slug: null,
  past_avg_attendance_pct: null,
};

function toDatetimeLocalValue(iso: string): string {
  const dt = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

/**
 * Admin Control Studio providing Demand & Revenue Intelligence, Committee/Firm performance,
 * event CRUD forms preserving inputs on errors, and cascade-delete confirmation safeguards.
 */
export function AdminStudio({
  events,
  analytics,
  organizers = [],
  initialDraft = null,
  onClearDraft,
  onRefreshAll,
}: AdminStudioProps) {
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [form, setForm] = useState<EventPayload>(DEFAULT_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [seatTarget, setSeatTarget] = useState<EventItem | null>(null);
  const [extraSeats, setExtraSeats] = useState(25);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyRef, setVerifyRef] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<BookingVerifyResponse | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialDraft) return;
    setEditingEvent(null);
    setForm({
      ...initialDraft,
      date_time: toDatetimeLocalValue(initialDraft.date_time),
    });
    setFormError(null);
    setShowEventModal(true);
    onClearDraft?.();
  }, [initialDraft, onClearDraft]);

  function openCreateModal() {
    setEditingEvent(null);
    const defaultDt = new Date(Date.now() + 7 * 86400_000).toISOString();
    setForm({ ...DEFAULT_FORM, date_time: toDatetimeLocalValue(defaultDt) });
    setFormError(null);
    setShowEventModal(true);
  }

  function openEditModal(ev: EventItem) {
    setEditingEvent(ev);
    const hostingOrg = organizers.find((o) => o.hosted_event_ids.includes(ev.id));
    setForm({
      event_code: ev.event_code,
      name: ev.name,
      venue: ev.venue,
      category: ev.category,
      description: ev.description,
      date_time: toDatetimeLocalValue(ev.date_time),
      ticket_price: ev.ticket_price,
      seats_available: ev.seats_available,
      organizer_id: hostingOrg?.id ?? null,
      is_annual: ev.is_annual ?? false,
      edition_number: ev.edition_number ?? null,
      series_slug: ev.series_slug ?? null,
      past_avg_attendance_pct: ev.past_avg_attendance_pct ?? null,
    });
    setFormError(null);
    setShowEventModal(true);
  }

  async function handleEventSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload: EventPayload = {
        ...form,
        date_time: new Date(form.date_time).toISOString(),
        ticket_price: Number(form.ticket_price),
        seats_available: Number(form.seats_available),
      };
      if (editingEvent) {
        await eventsApi.update(editingEvent.id, payload);
      } else {
        await eventsApi.create(payload);
      }
      setShowEventModal(false);
      await onRefreshAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save event.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddSeatsSubmit(e: FormEvent) {
    e.preventDefault();
    if (!seatTarget) return;
    setError(null);
    setSubmitting(true);
    try {
      await eventsApi.addSeats(seatTarget.id, Number(extraSeats));
      setSeatTarget(null);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add seats.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickReplenish(eventId: number, seats: number) {
    setError(null);
    try {
      await eventsApi.addSeats(eventId, seats);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to replenish seats.");
    }
  }

  async function confirmDeleteEvent() {
    if (!deleteTarget) return;
    setError(null);
    setSubmitting(true);
    try {
      await eventsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete event.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifySubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = verifyRef.trim();
    if (!cleaned) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const result = await bookingsApi.verify(cleaned);
      setVerifyResult(result);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "Failed to verify ticket code.");
      setVerifyResult(null);
    } finally {
      setVerifying(false);
    }
  }

  const maxCategoryRevenue = Math.max(
    1,
    ...(analytics?.category_breakdown.map((c) => c.revenue) ?? [1])
  );

  const rankedOrganizers = [...organizers].sort(
    (a, b) => b.tickets_sold - a.tickets_sold || b.success_rate_pct - a.success_rate_pct
  );

  return (
    <div className="space-y-8 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Admin Control Studio
            </h1>
            <span className="rounded-full border border-accent/40 bg-accent/15 px-3 py-0.5 text-[11px] font-semibold text-accent">
              Admin Profile • {events.length} Events •{" "}
              {events.reduce((s, ev) => s + ev.total_seats, 0)} Total Seats
            </span>
          </div>
          <p className="mt-1 text-sm text-stage-muted">
            Manage event inventory, replenish capacity, and monitor real-time demand intelligence.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-[#111] shadow-sm transition hover:brightness-105"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Event
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/40 bg-rose-950/75 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Demand & Revenue Intelligence */}
      <section className="space-y-5 rounded-[24px] border border-white/10 bg-[#161617] p-6 shadow-xl">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-accent" aria-hidden="true" />
          <h2 className="text-xl font-semibold text-white">Demand &amp; Revenue Intelligence</h2>
        </div>

        {analytics && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-semibold text-stage-muted">Confirmed Revenue</p>
                <p className="mt-1 text-2xl font-bold text-white tabular-nums">
                  {formatCurrency(analytics.total_revenue, false)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-semibold text-stage-muted">Tickets Sold</p>
                <p className="mt-1 text-2xl font-bold text-white tabular-nums">
                  {analytics.total_tickets_sold}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-semibold text-stage-muted">Upcoming / Total Events</p>
                <p className="mt-1 text-2xl font-bold text-white tabular-nums">
                  {analytics.upcoming_events} / {analytics.total_events}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-semibold text-stage-muted">Cancellation Rate</p>
                <p className="mt-1 text-2xl font-bold text-accent tabular-nums">
                  {analytics.cancellation_rate_pct}%
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-white/10 bg-black/30 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stage-muted">
                  Revenue by Category
                </h3>
                <div className="mt-4 space-y-3.5">
                  {analytics.category_breakdown.map((cat) => (
                    <div key={cat.category}>
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="capitalize text-stage-text">
                          {cat.category} ({cat.tickets_sold} sold)
                        </span>
                        <span className="text-white tabular-nums">
                          {formatCurrency(cat.revenue, false)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-accent transition-all duration-700"
                          style={{
                            width: `${cat.revenue > 0 ? Math.max(6, Math.round((cat.revenue / maxCategoryRevenue) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-white/10 bg-black/30 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stage-muted">
                  Sell-Out Velocity Alerts
                </h3>
                <div className="mt-4 space-y-2.5">
                  {analytics.demand_insights.slice(0, 4).map((insight) => (
                    <div
                      key={insight.event_id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              insight.sell_out_risk === "HIGH"
                                ? "bg-rose-500/20 text-rose-300"
                                : insight.sell_out_risk === "MEDIUM"
                                  ? "bg-amber-500/20 text-amber-300"
                                  : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {insight.sell_out_risk === "HIGH" && (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {insight.sell_out_risk} RISK
                          </span>
                          <p className="min-w-0 truncate text-xs font-bold text-white">
                            {insight.name}
                          </p>
                        </div>
                        <p className="mt-1 text-[11px] text-stage-muted">{insight.insight_note}</p>
                      </div>

                      {insight.recommended_extra_seats > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleQuickReplenish(
                              insight.event_id,
                              insight.recommended_extra_seats
                            )
                          }
                          className="min-h-[36px] shrink-0 rounded-lg border border-accent/40 bg-accent/15 px-3 text-[11px] font-bold text-accent transition hover:bg-accent hover:text-[#111]"
                        >
                          +{insight.recommended_extra_seats} Seats
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Committee & Production Firm Performance Leaderboard */}
            {((analytics.committee_performance && analytics.committee_performance.length > 0) ||
              rankedOrganizers.length > 0) && (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stage-muted">
                  <Award className="h-4 w-4 text-accent" aria-hidden="true" />
                  Organizing Committees &amp; Partner Firms Performance
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {analytics.committee_performance && analytics.committee_performance.length > 0
                    ? analytics.committee_performance.slice(0, 6).map((item) => (
                        <div
                          key={item.organizer_id}
                          className="min-w-0 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-semibold text-white">{item.name}</p>
                            <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] capitalize text-stage-muted">
                              {item.kind}
                            </span>
                          </div>
                          <p className="mt-1.5 text-stage-muted tabular-nums">
                            <strong className="text-accent">
                              {formatCurrency(item.confirmed_revenue, false)}
                            </strong>{" "}
                            rev • <strong className="text-emerald-300">{item.fill_rate_pct}%</strong>{" "}
                            fill
                          </p>
                          <p className="mt-0.5 text-[11px] text-stage-muted">
                            {item.annual_events_count} annual flagship(s)
                            {item.partner_firms_count > 0
                              ? ` • ${item.partner_firms_count} partner firm(s)`
                              : ""}
                          </p>
                        </div>
                      ))
                    : rankedOrganizers.slice(0, 6).map((org) => (
                        <div
                          key={org.id}
                          className="min-w-0 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-semibold text-white">{org.name}</p>
                            <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] capitalize text-stage-muted">
                              {org.kind}
                            </span>
                          </div>
                          <p className="mt-1 text-stage-muted">
                            <strong className="text-emerald-300">{org.success_rate_pct}%</strong> fill •{" "}
                            {org.tickets_sold} sold • {org.subscriber_count} sub(s)
                          </p>
                        </div>
                      ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* QR Gate Check-In Verification */}
      <section
        aria-labelledby="gate-checkin-heading"
        className="space-y-4 rounded-[24px] border border-white/10 bg-[#161617] p-6 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 id="gate-checkin-heading" className="text-xl font-semibold text-white">
              QR Gate Check-In
            </h2>
          </div>
          <span className="text-xs text-stage-muted">
            Verify SC booking codes at venue entry and prevent duplicate gate scans
          </span>
        </div>

        <form onSubmit={handleVerifySubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={verifyRef}
            onChange={(e) => setVerifyRef(e.target.value)}
            aria-label="Booking Reference Code"
            placeholder="Enter booking reference (e.g. SC-SEED1001)"
            className="min-h-[44px] flex-1 rounded-xl border border-white/20 bg-white/5 px-4 font-mono text-sm uppercase text-white placeholder:normal-case placeholder:text-stage-muted/60 outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={verifying}
            className="min-h-[44px] rounded-xl bg-accent px-6 text-sm font-semibold text-[#111] transition hover:brightness-105 disabled:opacity-60"
          >
            {verifying ? "Checking..." : "Verify Ticket"}
          </button>
        </form>

        {verifyError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-950/75 px-4 py-2.5 text-xs text-rose-200"
          >
            {verifyError}
          </div>
        )}

        {verifyResult && (
          <div
            role="status"
            className={`rounded-2xl border p-4 text-xs ${
              verifyResult.status === "valid"
                ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-100"
                : verifyResult.status === "checked_in"
                  ? "border-amber-400/45 bg-amber-500/15 text-amber-100"
                  : "border-rose-400/45 bg-rose-500/15 text-rose-100"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold uppercase tracking-wider">
                {verifyResult.status === "valid"
                  ? "VALID • ENTRY GRANTED"
                  : verifyResult.status === "checked_in"
                    ? "ALREADY CHECKED IN"
                    : verifyResult.status === "cancelled"
                      ? "CANCELLED • INVALID"
                      : "NOT FOUND"}
              </span>
              <span className="font-mono text-[11px]">{verifyResult.booking_reference}</span>
            </div>
            <p className="mt-1.5 font-medium">{verifyResult.message}</p>
            {verifyResult.event_name && (
              <p className="mt-1 opacity-90">
                {verifyResult.event_name} • {verifyResult.attendee_name ?? "Attendee"} (
                {verifyResult.tickets ?? 1} ticket(s))
              </p>
            )}
          </div>
        )}
      </section>

      {/* Events Inventory: Responsive Cards on Mobile, Table on Desktop */}
      <section className="overflow-hidden rounded-[24px] border border-white/10 bg-[#161617] shadow-xl">
        <div className="border-b border-white/10 px-6 py-4">
          <h2 className="text-lg font-semibold text-white">
            All Events Inventory ({events.length})
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-white/10 md:hidden">
          {events.map((ev) => (
            <div key={ev.id} className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-accent">{ev.event_code}</span>
                <span className="text-xs font-semibold text-white tabular-nums">
                  {formatCurrency(ev.ticket_price)}
                </span>
              </div>
              <p className="font-semibold text-white">{ev.name}</p>
              <p className="text-xs text-stage-muted">
                {formatShortDate(ev.date_time)} • {ev.seats_available}/{ev.total_seats} seats
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSeatTarget(ev);
                    setExtraSeats(25);
                    setError(null);
                  }}
                  className="min-h-[38px] flex-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200"
                >
                  + Seats
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(ev)}
                  className="min-h-[38px] flex-1 rounded-lg border border-white/20 px-3 text-xs font-semibold text-white"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(ev)}
                  className="min-h-[38px] flex-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 text-xs font-semibold text-rose-200"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="bg-black/40 text-[11px] font-bold uppercase tracking-wider text-stage-muted">
              <tr>
                <th className="px-5 py-3.5">Code</th>
                <th className="px-5 py-3.5">Event &amp; Venue</th>
                <th className="px-5 py-3.5">Schedule</th>
                <th className="px-5 py-3.5">Price</th>
                <th className="px-5 py-3.5">Seats</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {events.map((ev) => {
                const past = isPastDate(ev.date_time);
                return (
                  <tr key={ev.id} className="hover:bg-white/5">
                    <td className="px-5 py-3.5 font-mono font-semibold text-accent">
                      {ev.event_code}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-white">{ev.name}</p>
                      <p className="text-stage-muted">
                        {ev.category} • {ev.venue}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-stage-text">
                      <span>{formatShortDate(ev.date_time)}</span>
                      {past && (
                        <span className="ml-2 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-stage-muted">
                          PAST
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-white tabular-nums">
                      {formatCurrency(ev.ticket_price)}
                    </td>
                    <td className="px-5 py-3.5 font-mono font-semibold text-stage-text tabular-nums">
                      {ev.seats_available} / {ev.total_seats}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSeatTarget(ev);
                            setExtraSeats(25);
                            setError(null);
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 font-semibold text-emerald-200 hover:bg-emerald-500 hover:text-[#111]"
                        >
                          <PlusCircle className="h-3.5 w-3.5" />
                          Seats
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          aria-label={`Edit ${ev.name}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/20 px-2.5 font-semibold text-white hover:bg-white/10"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ev)}
                          aria-label={`Delete ${ev.name}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 font-semibold text-rose-200 hover:bg-rose-600 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create / Edit Event Modal (Preserves inputs on errors) */}
      {showEventModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={editingEvent ? "Update Event" : "Create New Event"}
        >
          <div className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-[24px] border border-white/15 bg-[#1c1c1e] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-xl font-semibold text-white">
                {editingEvent ? "Update Event" : "Create New Event"}
              </h3>
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                aria-label="Close event form"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-stage-muted hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-rose-400/40 bg-rose-950/75 px-3.5 py-2.5 text-xs font-medium text-rose-200"
              >
                {formError}
              </p>
            )}

            <form onSubmit={(e) => void handleEventSubmit(e)} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-stage-text">Event Code</label>
                  <input
                    required
                    value={form.event_code}
                    onChange={(e) => setForm({ ...form, event_code: e.target.value })}
                    placeholder="SC-CONF-901"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 font-mono text-xs text-white outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stage-text">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-[#121216] px-3 text-xs text-white outline-none focus:border-accent"
                  >
                    <option value="concert">Concert</option>
                    <option value="conference">Conference</option>
                    <option value="sports">Sports</option>
                    <option value="theatre">Theatre</option>
                    <option value="workshop">Workshop</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-stage-text">Event Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Event title"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-xs text-white outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stage-text">Venue</label>
                <input
                  required
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  placeholder="City & Arena"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-xs text-white outline-none focus:border-accent"
                />
              </div>

              {organizers.length > 0 && (
                <div>
                  <label
                    htmlFor="admin-org-select"
                    className="text-xs font-semibold text-stage-text"
                  >
                    Organising Committee / Firm (Notifies Subscribers)
                  </label>
                  <select
                    id="admin-org-select"
                    value={form.organizer_id ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        organizer_id: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-[#121216] px-3 text-xs text-white outline-none focus:border-accent"
                  >
                    <option value="">Independent StageCraft Host</option>
                    {organizers.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name} ({org.kind} • {org.city})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-stage-text">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.date_time}
                    onChange={(e) => setForm({ ...form, date_time: e.target.value })}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-2.5 text-xs text-white outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stage-text">Price (INR)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={form.ticket_price}
                    onChange={(e) => setForm({ ...form, ticket_price: Number(e.target.value) })}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-xs text-white outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stage-text">Seats</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.seats_available}
                    onChange={(e) =>
                      setForm({ ...form, seats_available: Number(e.target.value) })
                    }
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-xs text-white outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-stage-text">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs text-white outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/5 p-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-white">
                  <input
                    type="checkbox"
                    checked={Boolean(form.is_annual)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        is_annual: e.target.checked,
                        edition_number: e.target.checked ? form.edition_number || 1 : null,
                      })
                    }
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  Annual Flagship Series
                </label>
                {form.is_annual && (
                  <div>
                    <label className="text-[11px] font-semibold text-stage-muted">Edition #</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={form.edition_number ?? 1}
                      onChange={(e) =>
                        setForm({ ...form, edition_number: Number(e.target.value) || 1 })
                      }
                      className="mt-1 min-h-[36px] w-full rounded-lg border border-white/20 bg-black/40 px-2.5 text-xs text-white outline-none focus:border-accent"
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEventModal(false)}
                  className="min-h-[44px] flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] flex-1 rounded-xl bg-accent text-xs font-semibold text-[#111] hover:brightness-105 disabled:opacity-60"
                >
                  {submitting ? "Saving..." : editingEvent ? "Save Changes" : "Create Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cascade Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Event Deletion"
        >
          <div className="w-full max-w-md rounded-[24px] border border-white/15 bg-[#1c1c1e] p-6 text-white shadow-2xl">
            <div className="flex items-center gap-2 text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-white">Delete {deleteTarget.name}?</h3>
            </div>
            <p className="mt-3 text-sm text-stage-muted">
              Deleting this event permanently removes <strong className="text-white">{deleteTarget.event_code}</strong>{" "}
              and also deletes that event&apos;s bookings from attendee histories.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15"
              >
                Keep Event
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void confirmDeleteEvent()}
                className="min-h-[44px] flex-1 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {submitting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Seats Modal */}
      {seatTarget && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Add Extra Seats"
        >
          <div className="w-full max-w-sm rounded-[24px] border border-white/15 bg-[#1c1c1e] p-6 text-white shadow-2xl">
            <h3 className="text-lg font-semibold text-white">
              Add Seats • {seatTarget.event_code}
            </h3>
            <p className="mt-1 text-xs text-stage-muted">
              Current availability: {seatTarget.seats_available} seats open
            </p>
            <form onSubmit={(e) => void handleAddSeatsSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold text-stage-text">Seats to Add</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={extraSeats}
                  onChange={(e) => setExtraSeats(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/20 bg-white/5 px-3 text-sm font-semibold text-white outline-none focus:border-accent"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSeatTarget(null)}
                  className="min-h-[44px] flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 text-xs font-semibold text-[#111] hover:bg-emerald-400"
                >
                  Add {extraSeats} Seats
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
