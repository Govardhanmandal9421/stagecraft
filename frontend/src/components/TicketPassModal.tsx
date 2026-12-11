import { Calendar, CheckCircle2, MapPin, Printer, X } from "lucide-react";
import type { BookingItem } from "../types/api";
import { formatCurrency, formatEventDate, generatePassMatrix } from "../utils/format";

interface TicketPassModalProps {
  booking: BookingItem;
  holderName: string;
  onClose: () => void;
}

export function TicketPassModal({ booking, holderName, onClose }: TicketPassModalProps) {
  const qrMatrix = generatePassMatrix(booking.booking_reference);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Digital E-Ticket Pass"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-rose-900 px-6 py-5 text-white">
          <div className="flex items-start justify-between">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                <CheckCircle2 className="h-3 w-3" />
                {booking.status} Pass
              </span>
              <h3 className="mt-2 font-display text-xl font-bold">{booking.event.name}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close e-ticket modal"
              className="no-print rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 font-mono text-xs text-rose-200">{booking.event.event_code}</p>
        </div>

        <div className="ticket-perforation border-b border-dashed border-stone-300 px-6 py-5">
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold uppercase text-slate-400">Pass Holder</p>
              <p className="mt-0.5 font-semibold text-slate-900">{holderName}</p>
            </div>
            <div>
              <p className="font-semibold uppercase text-slate-400">Admit Count</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {booking.tickets} {booking.tickets === 1 ? "Seat" : "Seats"}
              </p>
            </div>
            <div className="col-span-2">
              <p className="flex items-center gap-1 font-semibold uppercase text-slate-400">
                <Calendar className="h-3.5 w-3.5" /> Date &amp; Time
              </p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {formatEventDate(booking.event.date_time)}
              </p>
            </div>
            <div className="col-span-2">
              <p className="flex items-center gap-1 font-semibold uppercase text-slate-400">
                <MapPin className="h-3.5 w-3.5" /> Venue
              </p>
              <p className="mt-0.5 font-semibold text-slate-900">{booking.event.venue}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400">Booking Reference</p>
            <p className="font-mono text-lg font-bold text-slate-900">
              {booking.booking_reference}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total Paid:{" "}
              <span className="font-semibold text-slate-800">
                {formatCurrency(booking.total_price)}
              </span>
            </p>
          </div>

          <svg
            viewBox="0 0 11 11"
            className="h-24 w-24 shrink-0 rounded-xl border border-stone-200 bg-white p-1.5"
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

        <div className="no-print flex gap-3 border-t border-stone-100 bg-stone-50 px-6 py-4">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-stone-100"
          >
            <Printer className="h-4 w-4" />
            Print Pass
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
