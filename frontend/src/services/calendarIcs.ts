import type { BookingItem } from "../types/api";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function toIcsUtcStamp(isoDate: string, addHours = 0): string {
  const dt = new Date(isoDate);
  dt.setHours(dt.getHours() + addHours);
  return dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * Generates an RFC 5545 iCalendar (.ics) pass attachment from a real confirmed booking.
 */
export function buildBookingIcs(booking: BookingItem): string {
  const dtStart = toIcsUtcStamp(booking.event.date_time, 0);
  const dtEnd = toIcsUtcStamp(booking.event.date_time, 2);
  const summary = escapeIcsText(`${booking.event.name} (${booking.booking_reference})`);
  const location = escapeIcsText(booking.event.venue);
  const description = escapeIcsText(
    `StageCraft Booking Reference: ${booking.booking_reference} | Tickets: ${booking.tickets} | Status: ${booking.status}`
  );

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StageCraft//Event Ticket Pass//EN",
    "BEGIN:VEVENT",
    `UID:${booking.booking_reference}@stagecraft.local`,
    `DTSTAMP:${toIcsUtcStamp(new Date().toISOString())}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${description}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * Triggers a client-side .ics download for the user's booking pass.
 */
export function downloadBookingIcs(booking: BookingItem): void {
  const content = buildBookingIcs(booking);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${booking.booking_reference}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
