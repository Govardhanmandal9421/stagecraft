import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminStudio } from "../components/AdminStudio";
import { BookModal } from "../components/BookModal";
import { StageCraftBotDrawer } from "../components/StageCraftBotDrawer";
import { bookingsApi, eventsApi } from "../api/client";
import type { EventItem } from "../types/api";

const DEMO_EVENTS: EventItem[] = [
  {
    id: 11,
    event_code: "SC-CONF-201",
    name: "Craftsmanship & Clean Code Summit",
    venue: "MCCIA Trade Tower, Pune",
    category: "conference",
    description: "Annual practitioner summit.",
    date_time: "2027-02-12T10:00:00Z",
    ticket_price: 900,
    seats_available: 40,
    total_seats: 150,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    is_annual: true,
    edition_number: 4,
  },
];

describe("Stage 4: Grounded Bot Starters, BookModal Idempotency & QR Gate Check-In", () => {
  it("handles Bot quick-action chips for policy & annual flagships plus strict fallback guardrail", async () => {
    const searchSpy = vi.spyOn(eventsApi, "search").mockResolvedValue(DEMO_EVENTS);

    render(
      <StageCraftBotDrawer
        userRole="user"
        events={DEMO_EVENTS}
        bookings={[]}
        analytics={null}
        onSelectEventToBook={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Toggle Showrunner Bot/i }));
    expect(screen.getByRole("button", { name: "Best annual events" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Events under ₹1000" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "How do I cancel?" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "How do I cancel?" }));
    expect(await screen.findByText(/StageCraft Policy:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Best annual events" }));
    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(expect.objectContaining({ annual_only: true }));
    });

    const input = screen.getByLabelText(/Ask Showrunner Bot/i);
    fireEvent.change(input, { target: { value: "Tell me today's weather forecast in Paris" } });
    fireEvent.submit(input.closest("form")!);
    expect(
      await screen.findByText(/I only answer using verified StageCraft events/i)
    ).toBeInTheDocument();

    searchSpy.mockRestore();
  });

  it("passes stable Idempotency-Key across confirmation retries and verifies QR codes in AdminStudio", async () => {
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error("Temporary network glitch"));
    render(
      <BookModal
        event={DEMO_EVENTS[0]}
        initialTickets={2}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Confirm Booking/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    const firstKey = onConfirm.mock.calls[0][2];
    expect(typeof firstKey).toBe("string");
    expect(firstKey.length).toBeGreaterThan(8);

    // Retry with same ticket count preserves identical Idempotency-Key
    fireEvent.click(screen.getByRole("button", { name: /Confirm Booking/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
    expect(onConfirm.mock.calls[1][2]).toBe(firstKey);

    const verifySpy = vi.spyOn(bookingsApi, "verify").mockResolvedValue({
      status: "valid",
      message: "Valid ticket verified! Entry granted.",
      booking_reference: "SC-SEED1001",
      event_name: "Craftsmanship & Clean Code Summit",
      attendee_name: "Demo Attendee",
      tickets: 2,
      checked_in_at: "2026-12-11T10:00:00Z",
    });

    render(
      <AdminStudio events={DEMO_EVENTS} analytics={null} onRefreshAll={vi.fn(async () => {})} />
    );

    fireEvent.change(screen.getByLabelText(/Booking Reference Code/i), {
      target: { value: "SC-SEED1001" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Verify Ticket/i }));

    expect(await screen.findByText(/VALID • ENTRY GRANTED/i)).toBeInTheDocument();
    expect(verifySpy).toHaveBeenCalledWith("SC-SEED1001");
    verifySpy.mockRestore();
  });
});
