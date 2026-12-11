import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";

const futureDate = new Date(Date.now() + 7 * 86400_000).toISOString();
const pastDate = new Date(Date.now() - 2 * 86400_000).toISOString();

const mockEvents = [
  {
    id: 1,
    event_code: "SC-CONF-201",
    name: "Incubyte Craft Summit",
    venue: "EON IT Park, Pune",
    category: "conference",
    description: "TDD and XP engineering summit.",
    date_time: futureDate,
    ticket_price: 1000,
    seats_available: 15,
    total_seats: 50,
    created_at: futureDate,
    updated_at: futureDate,
  },
  {
    id: 2,
    event_code: "SC-CON-999",
    name: "Sold Out Indie Concert",
    venue: "NSCI Dome, Mumbai",
    category: "concert",
    description: "Zero seats remaining.",
    date_time: futureDate,
    ticket_price: 1500,
    seats_available: 0,
    total_seats: 100,
    created_at: futureDate,
    updated_at: futureDate,
  },
  {
    id: 3,
    event_code: "SC-PAST-001",
    name: "Already Started Workshop",
    venue: "T-Hub, Hyderabad",
    category: "workshop",
    description: "Event already commenced.",
    date_time: pastDate,
    ticket_price: 500,
    seats_available: 10,
    total_seats: 30,
    created_at: pastDate,
    updated_at: pastDate,
  },
];

const mockBookings = [
  {
    id: 10,
    booking_reference: "SC-LIVE1010",
    user_id: 2,
    event_id: 1,
    tickets: 2,
    unit_price: 1000,
    total_price: 2000,
    status: "confirmed",
    booked_at: futureDate,
    cancelled_at: null,
    can_cancel: true,
    event: {
      id: 1,
      event_code: "SC-CONF-201",
      name: "Incubyte Craft Summit",
      venue: "EON IT Park, Pune",
      category: "conference",
      date_time: futureDate,
      ticket_price: 1000,
    },
  },
  {
    id: 11,
    booking_reference: "SC-CANC2020",
    user_id: 2,
    event_id: 2,
    tickets: 1,
    unit_price: 1500,
    total_price: 1500,
    status: "cancelled",
    booked_at: futureDate,
    cancelled_at: futureDate,
    can_cancel: false,
    event: {
      id: 2,
      event_code: "SC-CON-999",
      name: "Sold Out Indie Concert",
      venue: "NSCI Dome, Mumbai",
      category: "concert",
      date_time: futureDate,
      ticket_price: 1500,
    },
  },
];

function mockFetchForUser(role: "user" | "admin") {
  const userObj =
    role === "admin"
      ? {
          id: 1,
          name: "StageCraft Admin",
          email: "admin@stagecraft.dev",
          role: "admin",
          created_at: futureDate,
        }
      : {
          id: 2,
          name: "Govardhan Mandal",
          email: "govardhan@stagecraft.dev",
          role: "user",
          created_at: futureDate,
        };

  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();

    if (url.endsWith("/api/auth/login") && method === "POST") {
      return new Response(
        JSON.stringify({ access_token: "fake-jwt-token", token_type: "bearer", user: userObj }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.endsWith("/api/auth/me")) {
      return new Response(JSON.stringify(userObj), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/api/events/smart-search")) {
      return new Response(
        JSON.stringify({
          raw_query: "Concerts in Mumbai under 1500",
          interpreted_filters: {
            category: "concert",
            venue: "Mumbai",
            min_price: null,
            max_price: 1500,
            start_date: null,
            end_date: null,
            keywords: null,
          },
          signals: ["venue:Mumbai", "category:concert", "max_price<=1500"],
          results: [mockEvents[1]],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/api/events/recommendations")) {
      return new Response(
        JSON.stringify([
          {
            event: mockEvents[0],
            score: 92,
            reason: "Matches your interest in Conference events",
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/api/events/1/book") && method === "POST") {
      return new Response(JSON.stringify(mockBookings[0]), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/api/events")) {
      return new Response(JSON.stringify(mockEvents), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.endsWith("/api/bookings/me")) {
      return new Response(JSON.stringify(mockBookings), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.endsWith("/api/analytics/summary")) {
      return new Response(
        JSON.stringify({
          total_events: 3,
          upcoming_events: 2,
          total_confirmed_bookings: 1,
          total_cancelled_bookings: 1,
          cancellation_rate_pct: 50,
          total_tickets_sold: 2,
          total_revenue: 2000,
          category_breakdown: [
            {
              category: "conference",
              events_count: 1,
              tickets_sold: 2,
              revenue: 2000,
              avg_occupancy_pct: 70,
            },
          ],
          demand_insights: [
            {
              event_id: 1,
              event_code: "SC-CONF-201",
              name: "Incubyte Craft Summit",
              category: "conference",
              date_time: futureDate,
              seats_available: 15,
              total_seats: 50,
              occupancy_pct: 70,
              days_until_event: 7,
              sell_out_risk: "MEDIUM",
              recommended_extra_seats: 10,
              insight_note: "Steady demand",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
  });
}

describe("StageCraft Frontend Application", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders login and registration tabs when unauthenticated", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("button", { name: /^sign in$/i })).toBeInTheDocument();
    const registerTab = screen.getByRole("button", { name: /create account/i });
    await user.click(registerTab);
    expect(screen.getByPlaceholderText(/govardhan mandal/i)).toBeInTheDocument();
  });

  it("displays events, disables booking for sold-out or past events, and calculates total", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetchForUser("user"));
    localStorage.setItem("stagecraft_token", "fake-jwt-token");

    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText("Incubyte Craft Summit").length).toBeGreaterThanOrEqual(1);
    });

    // Standard attendee must NOT see Admin Studio navigation
    expect(screen.queryByRole("button", { name: /admin studio/i })).not.toBeInTheDocument();

    const bookButtons = screen.getAllByRole("button", { name: /book|sold out|started/i });
    const soldOutBtn = bookButtons.find((btn) => /sold out/i.test(btn.textContent ?? ""));
    const startedBtn = bookButtons.find((btn) => /started/i.test(btn.textContent ?? ""));
    const activeBookBtn = bookButtons.find((btn) => /^book tickets$/i.test(btn.textContent?.trim() ?? ""));

    expect(soldOutBtn).toBeDisabled();
    expect(startedBtn).toBeDisabled();
    expect(activeBookBtn).toBeEnabled();

    await user.click(activeBookBtn!);
    expect(screen.getByText(/confirm ticket reservation/i)).toBeInTheDocument();
  });

  it("renders My Bookings with cancel button only for cancellable bookings", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetchForUser("user"));
    localStorage.setItem("stagecraft_token", "fake-jwt-token");

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /my bookings/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /my bookings/i }));
    await waitFor(() => {
      expect(screen.getByText("SC-LIVE1010")).toBeInTheDocument();
      expect(screen.getByText("SC-CANC2020")).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole("button", { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);
  });

  it("exposes Admin Studio and demand analytics when authenticated as admin", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetchForUser("admin"));
    localStorage.setItem("stagecraft_token", "fake-jwt-token");

    render(<App />);
    const adminTab = await screen.findByRole("button", { name: /admin studio/i });
    await user.click(adminTab);

    await waitFor(() => {
      expect(screen.getByText(/demand & revenue intelligence/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /\+ create event/i })).toBeInTheDocument();
    });
  });

  it("interprets NLP smart search prompt chips and renders digital QR e-ticket after booking", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetchForUser("user"));
    localStorage.setItem("stagecraft_token", "fake-jwt-token");

    render(<App />);
    await waitFor(() => {
      expect(screen.getAllByText("Incubyte Craft Summit").length).toBeGreaterThanOrEqual(1);
    });

    // Click NLP prompt chip and verify interpreted signal pills render
    await user.click(screen.getByRole("button", { name: /concerts in mumbai under 1500/i }));
    await waitFor(() => {
      expect(screen.getByText("NLP Interpreted:")).toBeInTheDocument();
      expect(screen.getByText("category:concert")).toBeInTheDocument();
    });

    // Reset catalog and test booking quantity total calculation + E-Ticket Pass modal
    await user.click(screen.getAllByRole("button", { name: /reset/i })[0]);
    const bookBtns = await screen.findAllByRole("button", { name: /^book tickets$/i });
    await user.click(bookBtns[0]);

    await user.click(screen.getByRole("button", { name: /increase tickets/i }));
    expect(screen.getByText("₹2,000")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /confirm booking/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: /digital e-ticket pass/i })
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Verification QR for SC-LIVE1010")).toBeInTheDocument();
    });
  });
});
