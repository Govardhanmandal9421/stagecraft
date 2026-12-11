import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BarChart3,
  Edit3,
  Plus,
  PlusCircle,
  Trash2,
  X,
} from "lucide-react";
import { eventsApi } from "../api/client";
import type { AnalyticsSummary, EventItem, EventPayload, OrganizerItem } from "../types/api";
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
};

function toDatetimeLocalValue(iso: string): string {
  const dt = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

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
  const [seatTarget, setSeatTarget] = useState<EventItem | null>(null);
  const [extraSeats, setExtraSeats] = useState(25);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialDraft) return;
    setEditingEvent(null);
    setForm({
      ...initialDraft,
      date_time: toDatetimeLocalValue(initialDraft.date_time),
    });
    setError(null);
    setShowEventModal(true);
    onClearDraft?.();
  }, [initialDraft, onClearDraft]);

  function openCreateModal() {
    setEditingEvent(null);
    const defaultDt = new Date(Date.now() + 7 * 86400_000).toISOString();
    setForm({ ...DEFAULT_FORM, date_time: toDatetimeLocalValue(defaultDt) });
    setError(null);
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
    });
    setError(null);
    setShowEventModal(true);
  }

  async function handleEventSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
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
      setError(err instanceof Error ? err.message : "Failed to save event.");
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

  async function handleDelete(eventId: number) {
    setError(null);
    try {
      await eventsApi.remove(eventId);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete event.");
    }
  }

  const maxCategoryRevenue = Math.max(
    1,
    ...(analytics?.category_breakdown.map((c) => c.revenue) ?? [1])
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Admin Control Studio
          </h1>
          <p className="text-sm text-slate-500">
            Manage event inventory, replenish capacity, and monitor real-time demand intelligence.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
        >
          <Plus className="h-4 w-4" />
          Create Event
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {/* Demand & Revenue Intelligence */}
      <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-indigo-600" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            Demand &amp; Revenue Intelligence
          </h2>
        </div>

        {analytics && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl bg-stone-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Confirmed Revenue</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                  {formatCurrency(analytics.total_revenue, false)}
                </p>
              </div>
              <div className="rounded-2xl bg-stone-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Tickets Sold</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                  {analytics.total_tickets_sold}
                </p>
              </div>
              <div className="rounded-2xl bg-stone-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Upcoming / Total Events</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                  {analytics.upcoming_events} / {analytics.total_events}
                </p>
              </div>
              <div className="rounded-2xl bg-stone-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Cancellation Rate</p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                  {analytics.cancellation_rate_pct}%
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-stone-100 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Revenue by Category
                </h3>
                <div className="mt-3 space-y-3">
                  {analytics.category_breakdown.map((cat) => (
                    <div key={cat.category}>
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="capitalize text-slate-700">
                          {cat.category} ({cat.tickets_sold} sold)
                        </span>
                        <span className="text-slate-900">
                          {formatCurrency(cat.revenue, false)}
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{
                            width: `${cat.revenue > 0 ? Math.max(6, Math.round((cat.revenue / maxCategoryRevenue) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-100 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Sell-Out Velocity Alerts
                </h3>
                <div className="mt-3 space-y-2.5">
                  {analytics.demand_insights.slice(0, 4).map((insight) => (
                    <div
                      key={insight.event_id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              insight.sell_out_risk === "HIGH"
                                ? "bg-rose-100 text-rose-700"
                                : insight.sell_out_risk === "MEDIUM"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {insight.sell_out_risk === "HIGH" && (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {insight.sell_out_risk}
                          </span>
                          <p className="truncate text-xs font-bold text-slate-900">
                            {insight.name}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">{insight.insight_note}</p>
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
                          className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-600 hover:text-white"
                        >
                          +{insight.recommended_extra_seats} Seats
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Events Inventory Table */}
      <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
        <div className="border-b border-stone-100 px-6 py-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            All Events Inventory ({events.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Event &amp; Venue</th>
                <th className="px-5 py-3">Schedule</th>
                <th className="px-5 py-3">Price</th>
                <th className="px-5 py-3">Seats</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {events.map((ev) => {
                const past = isPastDate(ev.date_time);
                return (
                  <tr key={ev.id} className="hover:bg-stone-50/70">
                    <td className="px-5 py-3.5 font-mono font-semibold text-slate-700">
                      {ev.event_code}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{ev.name}</p>
                      <p className="text-slate-500">
                        {ev.category} • {ev.venue}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <span>{formatShortDate(ev.date_time)}</span>
                      {past && (
                        <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          PAST
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {formatCurrency(ev.ticket_price)}
                    </td>
                    <td className="px-5 py-3.5 font-mono font-semibold text-slate-800">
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
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white"
                        >
                          <PlusCircle className="h-3.5 w-3.5" />
                          Seats
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          aria-label={`Edit ${ev.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-stone-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(ev.id)}
                          aria-label={`Delete ${ev.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-600 hover:text-white"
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

      {/* Create / Edit Event Modal */}
      {showEventModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-4">
              <h3 className="font-display text-xl font-bold text-slate-900">
                {editingEvent ? "Update Event" : "Create New Event"}
              </h3>
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleEventSubmit(e)} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Event Code</label>
                  <input
                    required
                    value={form.event_code}
                    onChange={(e) => setForm({ ...form, event_code: e.target.value })}
                    placeholder="SC-CONF-901"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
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
                <label className="text-xs font-semibold text-slate-700">Event Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Event title"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Venue</label>
                <input
                  required
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  placeholder="City & Arena"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              {organizers.length > 0 && (
                <div>
                  <label
                    htmlFor="admin-org-select"
                    className="text-xs font-semibold text-slate-700"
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
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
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
                  <label className="text-xs font-semibold text-slate-700">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.date_time}
                    onChange={(e) => setForm({ ...form, date_time: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Price (INR)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={form.ticket_price}
                    onChange={(e) => setForm({ ...form, ticket_price: Number(e.target.value) })}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Seats</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.seats_available}
                    onChange={(e) =>
                      setForm({ ...form, seats_available: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEventModal(false)}
                  className="flex-1 rounded-xl border border-stone-300 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  {submitting ? "Saving..." : editingEvent ? "Save Changes" : "Create Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Seats Modal */}
      {seatTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Add Seats • {seatTarget.event_code}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current availability: {seatTarget.seats_available} seats
            </p>
            <form onSubmit={(e) => void handleAddSeatsSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700">Seats to Add</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={extraSeats}
                  onChange={(e) => setExtraSeats(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSeatTarget(null)}
                  className="flex-1 rounded-xl border border-stone-300 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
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
