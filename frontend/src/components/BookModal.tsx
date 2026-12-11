import { useEffect, useState, type FormEvent } from "react";
import { Calendar, MapPin, Minus, Plus, Ticket, X } from "lucide-react";
import type { EventItem } from "../types/api";
import { formatCurrency, formatEventDate } from "../utils/format";
import { EventArt } from "./EventArt";

interface BookModalProps {
  event: EventItem;
  initialTickets?: number;
  onClose: () => void;
  onConfirm: (eventId: number, tickets: number, idempotencyKey?: string) => Promise<void>;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Prototype-styled ticket reservation dialog with artwork header, quantity stepper,
 * Escape close support, double-submit protection, and inline server error feedback.
 */
export function BookModal({ event, initialTickets = 1, onClose, onConfirm }: BookModalProps) {
  const maxAllowed = Math.max(1, event.seats_available);
  const [tickets, setTickets] = useState(() =>
    Math.min(maxAllowed, Math.max(1, Math.trunc(initialTickets || 1)))
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());

  function updateTickets(nextCount: number) {
    const clamped = Math.max(1, Math.min(maxAllowed, nextCount));
    setTickets((prev) => {
      if (prev !== clamped) {
        setIdempotencyKey(generateIdempotencyKey());
      }
      return clamped;
    });
  }

  const totalCost = event.ticket_price * tickets;

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > event.seats_available) {
      setError(`Choose a whole ticket count between 1 and ${event.seats_available}.`);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(event.id, tickets, idempotencyKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete reservation.");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-modal-title"
    >
      <div className="max-h-[92svh] w-full max-w-[520px] overflow-y-auto rounded-[24px] border border-white/15 bg-[#1c1c1e] text-white shadow-2xl">
        <div className="relative h-44 w-full overflow-hidden bg-black">
          <EventArt
            category={event.category}
            title={event.name}
            seed={event.id}
            width={1040}
            height={400}
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1c1c1e] via-black/25 to-black/60"
          />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <span className="rounded-full bg-black/65 px-3 py-1 font-mono text-xs font-semibold text-accent backdrop-blur-md">
              {event.event_code}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close booking dialog"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-black/65 text-white transition hover:bg-black/90"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <h3 id="book-modal-title" className="text-xl font-semibold tracking-tight text-white">
              Confirm Ticket Reservation
            </h3>
            <p className="mt-1 text-base font-medium text-accent">{event.name}</p>
            <div className="mt-2.5 space-y-1 text-xs text-stage-muted">
              <p className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-accent" />
                {formatEventDate(event.date_time)}
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-accent" />
                {event.venue}
              </p>
              {event.organizer_name && (
                <p className="pt-1 text-[11px] text-white/85">
                  Presented by <span className="font-semibold text-white">{event.organizer_name}</span>
                  {event.committee_partner_firms && event.committee_partner_firms.length > 0 && (
                    <span className="text-stage-muted">
                      {" "}
                      in joint alliance with {event.committee_partner_firms.join(", ")}
                    </span>
                  )}
                </p>
              )}
              {event.is_annual && (
                <p className="inline-flex rounded-full bg-accent/20 px-2.5 py-0.5 text-[10px] font-bold text-accent">
                  Annual Flagship{event.edition_number ? ` • Edition #${event.edition_number}` : ""}
                  {event.past_avg_attendance_pct != null
                    ? ` • ${event.past_avg_attendance_pct}% Avg Occupancy`
                    : ""}
                </p>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/40 bg-rose-950/75 px-4 py-2.5 text-xs font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div>
              <label htmlFor="ticket-qty" className="block text-xs font-semibold text-white">
                Tickets
              </label>
              <span className="text-xs text-stage-muted">{event.seats_available} seats left</span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Decrease tickets"
                onClick={() => updateTickets(tickets - 1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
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
                onChange={(e) => updateTickets(Number(e.target.value) || 1)}
                className="w-16 rounded-xl border border-white/15 bg-black/50 py-2 text-center font-mono text-lg font-bold text-white tabular-nums outline-none focus:border-accent"
              />
              <button
                type="button"
                aria-label="Increase tickets"
                onClick={() => updateTickets(tickets + 1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/40 px-4 py-3.5">
            <div>
              <p className="text-xs font-medium text-stage-muted">Locked Total Price</p>
              <p className="text-xs text-stage-muted">
                {tickets} × {formatCurrency(event.ticket_price)}
              </p>
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">
              {formatCurrency(totalCost)}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-[#111] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Ticket className="h-4 w-4" />
              {submitting ? "Reserving..." : "Confirm Booking"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] w-full rounded-xl bg-white/10 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              Close
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
