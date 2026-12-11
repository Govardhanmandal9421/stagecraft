import { useState, type FormEvent } from "react";
import { Calendar, MapPin, Minus, Plus, Ticket, X } from "lucide-react";
import type { EventItem } from "../types/api";
import { formatCurrency, formatEventDate } from "../utils/format";

interface BookModalProps {
  event: EventItem;
  initialTickets?: number;
  onClose: () => void;
  onConfirm: (eventId: number, tickets: number) => Promise<void>;
}

export function BookModal({ event, initialTickets = 1, onClose, onConfirm }: BookModalProps) {
  const maxAllowed = Math.max(1, event.seats_available);
  const [tickets, setTickets] = useState(() =>
    Math.min(maxAllowed, Math.max(1, Math.trunc(initialTickets || 1)))
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalCost = event.ticket_price * tickets;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > event.seats_available) {
      setError(`Choose a whole ticket count between 1 and ${event.seats_available}.`);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(event.id, tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete reservation.");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-modal-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-stone-100 px-6 py-5">
          <div>
            <span className="font-mono text-xs font-semibold text-rose-600">
              {event.event_code}
            </span>
            <h3 id="book-modal-title" className="mt-0.5 font-display text-xl font-bold text-ink">
              Confirm Ticket Reservation
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-stone-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
          <div className="rounded-2xl bg-stone-50 p-4">
            <p className="font-semibold text-slate-900">{event.name}</p>
            <div className="mt-2 space-y-1 text-xs text-slate-600">
              <p className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {formatEventDate(event.date_time)}
              </p>
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {event.venue}
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="ticket-qty" className="text-xs font-semibold text-slate-700">
                Number of Tickets
              </label>
              <span className="text-xs text-slate-500">
                {event.seats_available} seats left
              </span>
            </div>

            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease tickets"
                onClick={() => setTickets((q) => Math.max(1, q - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-slate-700 hover:bg-stone-50"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="ticket-qty"
                type="number"
                min={1}
                max={maxAllowed}
                step={1}
                value={tickets}
                onChange={(e) => setTickets(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 rounded-xl border border-stone-300 py-2 text-center font-mono text-base font-bold text-slate-900"
              />
              <button
                type="button"
                aria-label="Increase tickets"
                onClick={() => setTickets((q) => Math.min(maxAllowed, q + 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-slate-700 hover:bg-stone-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3">
            <div>
              <p className="text-xs text-slate-500">Total Locked Price</p>
              <p className="text-xs text-slate-500">
                {tickets} × {formatCurrency(event.ticket_price)}
              </p>
            </div>
            <p className="font-display text-2xl font-bold text-slate-900">
              {formatCurrency(totalCost)}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60"
            >
              <Ticket className="h-4 w-4" />
              {submitting ? "Reserving..." : "Confirm Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
