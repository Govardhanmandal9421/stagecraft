import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Ban, Calendar, CalendarPlus, CheckCircle2, MapPin, Printer, X } from "lucide-react";
import { downloadBookingIcs } from "../services/calendarIcs";
import type { BookingItem } from "../types/api";
import { formatCurrency, formatEventDate, generatePassMatrix } from "../utils/format";

interface TicketPassModalProps {
  booking: BookingItem;
  holderName: string;
  onClose: () => void;
}

/**
 * Clean boarding-pass style E-Ticket dialog with Escape close support,
 * one-click .ics calendar export, and single-page monochrome @media print isolation.
 */
export function TicketPassModal({ booking, holderName, onClose }: TicketPassModalProps) {
  const qrMatrix = generatePassMatrix(booking.booking_reference);
  const isCancelled = booking.status === "cancelled";

  useEffect(() => {
    document.body.classList.add("print-ticket-active");
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("print-ticket-active");
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      data-printable-pass-root=""
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Digital E-Ticket Pass"
    >
      <div
        id="printable-pass"
        className="w-full max-w-md overflow-hidden rounded-[24px] border border-white/15 bg-[#1c1c1e] text-white shadow-2xl"
      >
        <div
          className={`border-b border-white/10 px-6 py-5 ${
            isCancelled
              ? "bg-rose-950/70"
              : "bg-gradient-to-br from-[#232329] via-[#1c1c1e] to-[#121216]"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                  isCancelled
                    ? "bg-rose-500/20 text-rose-200"
                    : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {isCancelled ? (
                  <Ban className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                )}
                {booking.status} Pass
              </span>
              <h3 className="mt-2.5 text-xl font-semibold text-white">{booking.event.name}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close e-ticket modal"
              className="no-print flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-stage-muted hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 font-mono text-xs text-accent">{booking.event.event_code}</p>
        </div>

        <div className="border-b border-dashed border-white/20 px-6 py-5">
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold uppercase text-stage-muted">Pass Holder</p>
              <p className="mt-0.5 font-semibold text-white">{holderName}</p>
            </div>
            <div>
              <p className="font-semibold uppercase text-stage-muted">Admit Count</p>
              <p className="mt-0.5 font-semibold text-white">
                {booking.tickets} {booking.tickets === 1 ? "Seat" : "Seats"}
              </p>
            </div>
            <div className="col-span-2">
              <p className="flex items-center gap-1 font-semibold uppercase text-stage-muted">
                <Calendar className="h-3.5 w-3.5 text-accent" /> Date &amp; Time
              </p>
              <p className="mt-0.5 font-semibold text-white">
                {formatEventDate(booking.event.date_time)}
              </p>
            </div>
            <div className="col-span-2">
              <p className="flex items-center gap-1 font-semibold uppercase text-stage-muted">
                <MapPin className="h-3.5 w-3.5 text-accent" /> Venue
              </p>
              <p className="mt-0.5 font-semibold text-white">{booking.event.venue}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold uppercase text-stage-muted">Booking Reference</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums">
              {booking.booking_reference}
            </p>
            <p className="mt-1 text-xs text-stage-muted">
              Total Paid:{" "}
              <span className="font-semibold text-white tabular-nums">
                {formatCurrency(booking.total_price)}
              </span>
            </p>
          </div>

          <svg
            viewBox="0 0 11 11"
            className="h-24 w-24 shrink-0 rounded-xl border border-white/15 bg-white p-1.5"
            aria-label={`Verification QR for ${booking.booking_reference}`}
          >
            {qrMatrix.map((row, rIdx) =>
              row.map((filled, cIdx) =>
                filled ? (
                  <rect
                    key={`${rIdx}-${cIdx}`}
                    x={cIdx}
                    y={rIdx}
                    width={0.92}
                    height={0.92}
                    rx={0.12}
                    fill="#0F172A"
                  />
                ) : null
              )
            )}
          </svg>
        </div>

        <div className="no-print flex flex-wrap gap-2.5 border-t border-white/10 bg-black/40 px-6 py-4">
          {!isCancelled && (
            <button
              type="button"
              onClick={() => downloadBookingIcs(booking)}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
            >
              <CalendarPlus className="h-4 w-4 text-accent" aria-hidden="true" />
              Add to Calendar
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print Pass
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] min-w-[90px] rounded-xl bg-accent px-4 text-xs font-semibold text-[#111] hover:brightness-105"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
