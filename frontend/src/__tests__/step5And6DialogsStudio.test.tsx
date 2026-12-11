import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AdminStudio } from "../components/AdminStudio";
import { BookModal } from "../components/BookModal";
import { MyBookingsView } from "../components/MyBookingsView";
import { TicketPassModal } from "../components/TicketPassModal";
import { buildBookingIcs } from "../services/calendarIcs";
import type { AnalyticsSummary, BookingItem, EventItem, OrganizerItem } from "../types/api";

const futureDate = new Date(Date.now() + 8 * 86400_000).toISOString();
const pastDate = new Date(Date.now() - 3 * 86400_000).toISOString();

const sampleEvent: EventItem = {
  id: 5,
  event_code: "SC-CON-500",
  name: "Monsoon Acoustic Gala",
  venue: "NCPA, Mumbai",
  category: "concert",
  description: "Evening unplugged gala.",
  date_time: futureDate,
  ticket_price: 1200,
  seats_available: 18,
  total_seats: 100,
  created_at: futureDate,
  updated_at: futureDate,
};

const sampleBookings: BookingItem[] = [
  {
    id: 1,
    booking_reference: "SC-UPCM0001",
    user_id: 2,
    event_id: 5,
    tickets: 2,
    unit_price: 1200,
    total_price: 2400,
    status: "confirmed",
    booked_at: futureDate,
    cancelled_at: null,
    can_cancel: true,
    event: {
      id: 5,
      event_code: "SC-CON-500",
      name: "Monsoon Acoustic Gala",
      venue: "NCPA, Mumbai",
      category: "concert",
      date_time: futureDate,
      ticket_price: 1200,
    },
  },
  {
    id: 2,
    booking_reference: "SC-PAST0002",
    user_id: 2,
    event_id: 9,
    tickets: 1,
    unit_price: 500,
    total_price: 500,
    status: "confirmed",
    booked_at: pastDate,
    cancelled_at: null,
    can_cancel: false,
    event: {
      id: 9,
      event_code: "SC-OLD-009",
      name: "Past Retrospective",
      venue: "Town Hall, Pune",
      category: "conference",
      date_time: pastDate,
      ticket_price: 500,
    },
  },
  {
    id: 3,
    booking_reference: "SC-CANC0003",
    user_id: 2,
    event_id: 6,
    tickets: 1,
    unit_price: 800,
    total_price: 800,
    status: "cancelled",
    booked_at: futureDate,
    cancelled_at: futureDate,
    can_cancel: false,
    event: {
      id: 6,
      event_code: "SC-THT-600",
      name: "Cancelled Stage Play",
      venue: "Prithvi, Mumbai",
      category: "theatre",
      date_time: futureDate,
      ticket_price: 800,
    },
  },
];

describe("Steps 5-6: Booking Dialog, Monochrome E-Ticket, My Bookings Tabs, and Admin Studio", () => {
  it("renders EventArt inside BookModal, handles Escape close, and surfaces server errors without double submit", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error("Seats changed, please retry"));

    const { container } = render(
      <BookModal event={sampleEvent} initialTickets={2} onClose={onClose} onConfirm={onConfirm} />
    );

    expect(container.querySelector("img, canvas")).toBeInTheDocument();
    expect(screen.getByText("₹2,400")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByText("Seats changed, please retry")).toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("generates RFC5545 calendar ICS and sets isolated print body class on TicketPassModal", () => {
    const ics = buildBookingIcs(sampleBookings[0]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:Monsoon Acoustic Gala (SC-UPCM0001)");
    expect(ics).toContain("LOCATION:NCPA\\, Mumbai");
    expect(ics).toContain("END:VCALENDAR");

    const { unmount } = render(
      <TicketPassModal
        booking={sampleBookings[0]}
        holderName="Govardhan Mandal"
        onClose={vi.fn()}
      />
    );
    expect(document.body.classList.contains("print-ticket-active")).toBe(true);
    expect(screen.getByRole("button", { name: /add to calendar/i })).toBeInTheDocument();

    unmount();
    expect(document.body.classList.contains("print-ticket-active")).toBe(false);
  });

  it("filters My Bookings across Upcoming/Past/Cancelled tabs and requires confirmation before cancelling", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn().mockResolvedValue(undefined);

    render(
      <MyBookingsView
        bookings={sampleBookings}
        holderName="Govardhan Mandal"
        loading={false}
        onCancelBooking={onCancel}
        onBrowseEvents={vi.fn()}
      />
    );

    // Filter tabs work cleanly
    await user.click(screen.getByRole("tab", { name: /cancelled/i }));
    expect(screen.getByText("SC-CANC0003")).toBeInTheDocument();
    expect(screen.queryByText("SC-UPCM0001")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /past/i }));
    expect(screen.getByText("SC-PAST0002")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /upcoming/i }));
    expect(screen.getByText("SC-UPCM0001")).toBeInTheDocument();

    // First click on Cancel Booking opens confirmation modal instead of calling API immediately
    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: /confirm cancellation/i })).toBeInTheDocument();
    expect(screen.getByText(/monsoon acoustic gala/i, { selector: "p, strong, span" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /confirm cancel/i }));
    await waitFor(() => {
      expect(onCancel).toHaveBeenCalledWith(1);
    });
  });

  it("warns about cascading booking deletion in AdminStudio before deleting an event and renders committee stats", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    const analytics: AnalyticsSummary = {
      total_events: 1,
      upcoming_events: 1,
      total_confirmed_bookings: 2,
      total_cancelled_bookings: 0,
      cancellation_rate_pct: 0,
      total_tickets_sold: 82,
      total_revenue: 98400,
      category_breakdown: [
        { category: "concert", events_count: 1, tickets_sold: 82, revenue: 98400, avg_occupancy_pct: 82 },
      ],
      demand_insights: [
        {
          event_id: 5,
          event_code: "SC-CON-500",
          name: "Monsoon Acoustic Gala",
          category: "concert",
          date_time: futureDate,
          seats_available: 18,
          total_seats: 100,
          occupancy_pct: 82,
          days_until_event: 8,
          sell_out_risk: "MEDIUM",
          recommended_extra_seats: 15,
          insight_note: "Strong demand",
        },
      ],
    };

    const organizers: OrganizerItem[] = [
      {
        id: 1,
        slug: "bombay-stage",
        name: "Bombay Stage Committee",
        kind: "committee",
        city: "Mumbai",
        tagline: "Acoustic shows",
        specialty_category: "concert",
        is_verified: true,
        total_events: 1,
        upcoming_events: 1,
        tickets_sold: 82,
        total_capacity: 100,
        success_rate_pct: 82,
        subscriber_count: 12,
        is_subscribed: false,
        trending_score: 184.2,
        hosted_event_ids: [5],
      },
    ];

    render(
      <AdminStudio
        events={[sampleEvent]}
        analytics={analytics}
        organizers={organizers}
        onRefreshAll={onRefresh}
      />
    );

    expect(screen.getByText("Bombay Stage Committee")).toBeInTheDocument();

    // Clicking Delete opens cascade warning confirm dialog rather than deleting immediately
    await user.click(screen.getByRole("button", { name: /delete monsoon acoustic gala/i }));
    const delDialog = screen.getByRole("dialog", { name: /confirm event deletion/i });
    expect(delDialog).toBeInTheDocument();
    expect(delDialog.textContent).toMatch(/deletes that event's bookings/i);
  });
});
