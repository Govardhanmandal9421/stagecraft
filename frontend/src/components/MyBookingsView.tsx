import { useState } from "react";
import { AlertTriangle, Calendar, MapPin, QrCode, Ticket, XCircle } from "lucide-react";
import type { BookingItem } from "../types/api";
import { formatCurrency, formatEventDate, isPastDate } from "../utils/format";
import { TicketPassModal } from "./TicketPassModal";

interface MyBookingsViewProps {
  bookings: BookingItem[];
  holderName: string;
  loading: boolean;
  onCancelBooking: (bookingId: number) => Promise<void>;
  onBrowseEvents: () => void;
}

type BookingFilterTab = "all" | "upcoming" | "past" | "cancelled";

/**
 * Full-page My Bookings console with Upcoming/Past/Cancelled tabs,
 * explicit cancel confirmation dialog, and E-Ticket pass viewer.
 */
export function MyBookingsView({
  bookings,
  holderName,
  loading,
  onCancelBooking,
  onBrowseEvents,
}: MyBookingsViewProps) {
  const [activeTab, setActiveTab] = useState<BookingFilterTab>("all");
  const [confirmCancelTarget, setConfirmCancelTarget] = useState<BookingItem | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [selectedPass, setSelectedPass] = useState<BookingItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmedBookings = bookings.filter((b) => b.status === "confirmed");
  const totalSpent = confirmedBookings.reduce((sum, b) => sum + b.total_price, 0);
  const totalTickets = confirmedBookings.reduce((sum, b) => sum + b.tickets, 0);

  const filteredBookings = bookings.filter((b) => {
    if (activeTab === "all") return true;
    if (activeTab === "cancelled") return b.status === "cancelled";
    const past = isPastDate(b.event.date_time);
    if (activeTab === "past") return b.status === "confirmed" && past;
    return b.status === "confirmed" && !past;
  });

  async function executeCancel(bookingId: number) {
    setError(null);
    setCancellingId(bookingId);
    try {
      await onCancelBooking(bookingId);
      setConfirmCancelTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setCancellingId(null);
    }
  }

  const tabs: Array<{ id: BookingFilterTab; label: string }> = [
    { id: "all", label: `All (${bookings.length})` },
    {
      id: "upcoming",
      label: `Upcoming (${confirmedBookings.filter((b) => !isPastDate(b.event.date_time)).length})`,
    },
    {
      id: "past",
      label: `Past (${confirmedBookings.filter((b) => isPastDate(b.event.date_time)).length})`,
    },
    {
      id: "cancelled",
      label: `Cancelled (${bookings.filter((b) => b.status === "cancelled").length})`,
    },
  ];

  return (
    <div className="space-y-7 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">My Bookings</h1>
          <p className="mt-1 text-sm text-stage-muted">
            View confirmed passes, inspect locked booking prices, or cancel before event start.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/10 bg-[#161617] px-4 py-3 text-center">
            <p className="text-[11px] font-semibold uppercase text-stage-muted">Active Passes</p>
            <p className="text-xl font-bold text-white tabular-nums">{confirmedBookings.length}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#161617] px-4 py-3 text-center">
            <p className="text-[11px] font-semibold uppercase text-stage-muted">Tickets Held</p>
            <p className="text-xl font-bold text-white tabular-nums">{totalTickets}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#161617] px-4 py-3 text-center">
            <p className="text-[11px] font-semibold uppercase text-stage-muted">Total Paid</p>
            <p className="text-xl font-bold text-accent tabular-nums">
              {formatCurrency(totalSpent)}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div role="tablist" aria-label="Filter bookings" className="inline-flex flex-wrap gap-1 rounded-xl bg-white/10 p-1">
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] rounded-[9px] px-4 text-xs font-semibold transition ${
                selected ? "bg-white text-black shadow" : "text-stage-text hover:text-accent"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/40 bg-rose-950/75 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[22px] border border-white/10 bg-[#161617]"
            />
          ))}
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-white/15 bg-[#161617] p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-stage-muted" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-white">
            {bookings.length === 0 ? "No ticket bookings yet" : `No ${activeTab} bookings`}
          </h2>
          <p className="mt-1 text-sm text-stage-muted">
            {bookings.length === 0
              ? "Explore upcoming concerts, workshops, and conferences to reserve your first seat."
              : "Switch tabs above or browse more upcoming events."}
          </p>
          <button
            type="button"
            onClick={onBrowseEvents}
            className="mt-4 min-h-[44px] rounded-xl bg-accent px-5 text-xs font-semibold text-[#111] hover:brightness-105"
          >
            Browse Upcoming Events
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((booking) => {
            const isConfirmed = booking.status === "confirmed";
            return (
              <article
                key={booking.id}
                className={`flex flex-col justify-between gap-4 rounded-[22px] border bg-[#161617] p-6 shadow-md sm:flex-row sm:items-center ${
                  isConfirmed ? "border-white/15" : "border-white/10 opacity-75"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                        isConfirmed
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-white/10 text-stage-muted"
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="font-mono text-xs font-bold text-white">
                      {booking.booking_reference}
                    </span>
                    <span className="font-mono text-[11px] text-stage-muted">
                      • {booking.event.event_code}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold text-white">{booking.event.name}</h3>

                  <div className="flex flex-wrap gap-4 text-xs text-stage-muted">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-accent" />
                      {formatEventDate(booking.event.date_time)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-accent" />
                      {booking.event.venue}
                    </span>
                  </div>

                  <p className="text-[11px] text-stage-muted">
                    Booked on {formatEventDate(booking.booked_at)} • {booking.tickets} ×{" "}
                    {formatCurrency(booking.unit_price)}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-3 border-t border-white/10 pt-3 sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] font-semibold uppercase text-stage-muted">
                      Total Paid
                    </p>
                    <p className="text-2xl font-bold text-white tabular-nums">
                      {formatCurrency(booking.total_price)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isConfirmed && (
                      <button
                        type="button"
                        onClick={() => setSelectedPass(booking)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 text-xs font-semibold text-white hover:border-accent"
                      >
                        <QrCode className="h-3.5 w-3.5 text-accent" />
                        View E-Ticket
                      </button>
                    )}

                    {booking.can_cancel && (
                      <button
                        type="button"
                        disabled={cancellingId === booking.id}
                        onClick={() => setConfirmCancelTarget(booking)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {cancellingId === booking.id ? "Cancelling..." : "Cancel Booking"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Explicit Cancel Confirmation Dialog */}
      {confirmCancelTarget && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Cancellation"
        >
          <div className="w-full max-w-md rounded-[24px] border border-white/15 bg-[#1c1c1e] p-6 text-white shadow-2xl">
            <div className="flex items-center gap-2 text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-white">Cancel this booking?</h3>
            </div>
            <p className="mt-3 text-sm text-stage-muted">
              Cancel <strong className="text-white">{confirmCancelTarget.tickets} ticket(s)</strong> for{" "}
              <strong className="text-white">{confirmCancelTarget.event.name}</strong> (
              {confirmCancelTarget.booking_reference})? Cancelled bookings cannot be undone, and your
              seats return to live availability immediately.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmCancelTarget(null)}
                className="min-h-[44px] flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancellingId === confirmCancelTarget.id}
                onClick={() => void executeCancel(confirmCancelTarget.id)}
                className="min-h-[44px] flex-1 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {cancellingId === confirmCancelTarget.id ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedPass && (
        <TicketPassModal
          booking={selectedPass}
          holderName={holderName}
          onClose={() => setSelectedPass(null)}
        />
      )}
    </div>
  );
}
