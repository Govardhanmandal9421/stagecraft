import { useState } from "react";
import { Calendar, MapPin, QrCode, Ticket, XCircle } from "lucide-react";
import type { BookingItem } from "../types/api";
import { formatCurrency, formatEventDate } from "../utils/format";
import { TicketPassModal } from "./TicketPassModal";

interface MyBookingsViewProps {
  bookings: BookingItem[];
  holderName: string;
  loading: boolean;
  onCancelBooking: (bookingId: number) => Promise<void>;
  onBrowseEvents: () => void;
}

export function MyBookingsView({
  bookings,
  holderName,
  loading,
  onCancelBooking,
  onBrowseEvents,
}: MyBookingsViewProps) {
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [selectedPass, setSelectedPass] = useState<BookingItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmedBookings = bookings.filter((b) => b.status === "confirmed");
  const totalSpent = confirmedBookings.reduce((sum, b) => sum + b.total_price, 0);
  const totalTickets = confirmedBookings.reduce((sum, b) => sum + b.tickets, 0);

  async function handleCancel(bookingId: number) {
    setError(null);
    setCancellingId(bookingId);
    try {
      await onCancelBooking(bookingId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">My Bookings</h1>
          <p className="text-sm text-slate-500">
            View confirmed passes, inspect locked booking prices, or cancel before event start.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-center shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Active Passes</p>
            <p className="font-display text-lg font-bold text-slate-900">
              {confirmedBookings.length}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-center shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Tickets Held</p>
            <p className="font-display text-lg font-bold text-slate-900">{totalTickets}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-center shadow-sm">
            <p className="text-[11px] font-semibold uppercase text-slate-400">Total Invested</p>
            <p className="font-display text-lg font-bold text-emerald-700">
              {formatCurrency(totalSpent)}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-3xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 font-display text-lg font-bold text-slate-800">
            No ticket bookings yet
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Explore upcoming concerts, workshops, and conferences to reserve your first seat.
          </p>
          <button
            type="button"
            onClick={onBrowseEvents}
            className="mt-4 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Browse Upcoming Events
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === "confirmed";
            return (
              <article
                key={booking.id}
                className={`flex flex-col justify-between gap-4 rounded-3xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center ${
                  isConfirmed ? "border-stone-200" : "border-stone-200/70 opacity-75"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                        isConfirmed
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-800">
                      {booking.booking_reference}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      • {booking.event.event_code}
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {booking.event.name}
                  </h3>

                  <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {formatEventDate(booking.event.date_time)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {booking.event.venue}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Booked on {formatEventDate(booking.booked_at)} • {booking.tickets} ×{" "}
                    {formatCurrency(booking.unit_price)}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-3 border-t border-stone-100 pt-3 sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] font-semibold uppercase text-slate-400">Total Paid</p>
                    <p className="font-display text-xl font-bold text-slate-900">
                      {formatCurrency(booking.total_price)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isConfirmed && (
                      <button
                        type="button"
                        onClick={() => setSelectedPass(booking)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-stone-50"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        View E-Ticket
                      </button>
                    )}

                    {booking.can_cancel && (
                      <button
                        type="button"
                        disabled={cancellingId === booking.id}
                        onClick={() => void handleCancel(booking.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-600 hover:text-white disabled:opacity-60"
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
