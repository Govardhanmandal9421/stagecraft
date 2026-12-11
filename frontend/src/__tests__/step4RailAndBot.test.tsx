import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EventsDashboard } from "../components/EventsDashboard";
import { OrganizersShowcase } from "../components/OrganizersShowcase";
import { StageCraftBotDrawer } from "../components/StageCraftBotDrawer";
import {
  parseBotPrompt,
  recommendConceptsForAttendee,
  suggestNextConceptForAdmin,
} from "../services/showrunnerAgent";
import type {
  AnalyticsSummary,
  BookingItem,
  EventItem,
  OrganizerItem,
  OrganizerPostItem,
} from "../types/api";

const futureDayOne = new Date(Date.now() + 5 * 86400_000).toISOString();
const futureDayTwo = new Date(Date.now() + 9 * 86400_000).toISOString();
const pastDay = new Date(Date.now() - 2 * 86400_000).toISOString();

const sampleEvents: EventItem[] = [
  {
    id: 1,
    event_code: "SC-CONF-101",
    name: "Craftsmanship Conclave",
    venue: "EON IT Park, Pune",
    category: "conference",
    description: "Software craft talks.",
    date_time: futureDayOne,
    ticket_price: 900,
    seats_available: 12,
    total_seats: 50,
    created_at: futureDayOne,
    updated_at: futureDayOne,
  },
  {
    id: 2,
    event_code: "SC-CON-202",
    name: "Midnight Indie Live",
    venue: "NSCI Dome, Mumbai",
    category: "concert",
    description: "Electric live night.",
    date_time: futureDayTwo,
    ticket_price: 750,
    seats_available: 40,
    total_seats: 100,
    created_at: futureDayTwo,
    updated_at: futureDayTwo,
  },
  {
    id: 3,
    event_code: "SC-WRK-303",
    name: "FastAPI Docker Lab",
    venue: "T-Hub, Hyderabad",
    category: "workshop",
    description: "Small group lab.",
    date_time: futureDayTwo,
    ticket_price: 0,
    seats_available: 2,
    total_seats: 30,
    created_at: futureDayTwo,
    updated_at: futureDayTwo,
  },
  {
    id: 4,
    event_code: "SC-PAST-404",
    name: "Old Symposium",
    venue: "Center, Delhi",
    category: "conference",
    description: "Already started.",
    date_time: pastDay,
    ticket_price: 400,
    seats_available: 20,
    total_seats: 40,
    created_at: pastDay,
    updated_at: pastDay,
  },
];

const sampleBookings: BookingItem[] = [
  {
    id: 90,
    booking_reference: "SC-HOLD9999",
    user_id: 2,
    event_id: 1,
    tickets: 1,
    unit_price: 900,
    total_price: 900,
    status: "confirmed",
    booked_at: futureDayOne,
    cancelled_at: null,
    can_cancel: true,
    event: {
      id: 1,
      event_code: "SC-CONF-101",
      name: "Craftsmanship Conclave",
      venue: "EON IT Park, Pune",
      category: "conference",
      date_time: futureDayOne,
      ticket_price: 900,
    },
  },
];

const sampleAnalytics: AnalyticsSummary = {
  total_events: 4,
  upcoming_events: 3,
  total_confirmed_bookings: 4,
  total_cancelled_bookings: 1,
  cancellation_rate_pct: 20,
  total_tickets_sold: 68,
  total_revenue: 51000,
  category_breakdown: [
    {
      category: "workshop",
      events_count: 1,
      tickets_sold: 28,
      revenue: 14000,
      avg_occupancy_pct: 93,
    },
    {
      category: "concert",
      events_count: 1,
      tickets_sold: 30,
      revenue: 27000,
      avg_occupancy_pct: 60,
    },
  ],
  demand_insights: [
    {
      event_id: 3,
      event_code: "SC-WRK-303",
      name: "FastAPI Docker Lab",
      category: "workshop",
      date_time: futureDayTwo,
      seats_available: 2,
      total_seats: 30,
      occupancy_pct: 93,
      days_until_event: 9,
      sell_out_risk: "HIGH",
      recommended_extra_seats: 15,
      insight_note: "Almost full",
    },
  ],
};

describe("Step 4: Showrunner Bot, Event Rail & Slide-In Filters", () => {
  it("parses natural queries, checks group capacity & schedule conflicts, and ranks attendee concepts", () => {
    const parsed = parseBotPrompt("concerts in Mumbai for 3 under 1000");
    expect(parsed.category).toBe("concert");
    expect(parsed.city).toBe("Mumbai");
    expect(parsed.partySize).toBe(3);
    expect(parsed.maxBudget).toBe(1000);

    // Party size 4 excludes past event (id 4) & low-seat workshop (id 3, only 2 seats left)
    const picks = recommendConceptsForAttendee(sampleEvents, sampleBookings, {
      partySize: 4,
      maxBudget: 1000,
    });
    expect(picks.some((p) => p.event.id === 3)).toBe(false);
    expect(picks.some((p) => p.event.id === 4)).toBe(false);

    // Midnight Indie Live (day 2, no conflict) ranks ahead of Craftsmanship Conclave (day 1 conflict)
    expect(picks[0].event.id).toBe(2);
    expect(picks[0].groupTotal).toBe(3000);

    const dayOnePick = picks.find((p) => p.event.id === 1);
    expect(dayOnePick?.conflictEventName).toBe("Craftsmanship Conclave");
  });

  it("suggests high-demand next event concepts for admins from real analytics and supply gaps", () => {
    const suggestions = suggestNextConceptForAdmin(sampleEvents, sampleAnalytics);
    expect(suggestions.length).toBeGreaterThanOrEqual(2);
    // High-occupancy workshop (93%) triggers workshop expansion recommendation
    expect(suggestions[0].category).toBe("workshop");
    expect(suggestions[0].rationale.length).toBeGreaterThanOrEqual(2);
    expect(suggestions[0].draftPayload.category).toBe("workshop");
    expect(suggestions[0].draftPayload.seats_available).toBeGreaterThan(0);
  });

  it("opens floating Side Bot drawer, filters attendee recommendations, and triggers Book / Draft callbacks", async () => {
    const user = userEvent.setup();
    const onSelectBook = vi.fn();
    const onDraftConcept = vi.fn();

    render(
      <StageCraftBotDrawer
        userRole="admin"
        events={sampleEvents}
        bookings={sampleBookings}
        analytics={sampleAnalytics}
        onSelectEventToBook={onSelectBook}
        onDraftConcept={onDraftConcept}
      />
    );

    const toggleBtn = screen.getByRole("button", { name: /showrunner bot/i });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    await user.click(toggleBtn);

    expect(screen.getByRole("dialog", { name: /stagecraft showrunner bot/i })).toBeInTheDocument();

    // Test group size + category preference selector and quick book from bot card
    await user.click(screen.getByRole("button", { name: /^2 tickets$/i }));
    await user.click(screen.getByRole("button", { name: /^concert$/i }));
    const botBookButtons = screen.getAllByRole("button", { name: /book 2 ticket/i });
    await user.click(botBookButtons[0]);
    expect(onSelectBook).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }), 2);

    // Reopen drawer, switch to Admin Concept Advisor tab and launch draft callback
    await user.click(toggleBtn);
    await user.click(screen.getByRole("button", { name: /concept advisor/i }));
    const draftBtns = screen.getAllByRole("button", { name: /draft this concept/i });
    await user.click(draftBtns[0]);
    expect(onDraftConcept).toHaveBeenCalledWith(expect.objectContaining({ category: "workshop" }));

    // Reopen drawer and test Escape closes drawer cleanly
    await user.click(toggleBtn);
    expect(screen.getByRole("dialog", { name: /stagecraft showrunner bot/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /stagecraft showrunner bot/i })).not.toBeInTheDocument();
    });
  });

  it("renders segmented category control, horizontal snapping rails with arrows, slide-in filters, inline range guard, and removable filter chips", async () => {
    const user = userEvent.setup();
    const onSelectBook = vi.fn();

    render(
      <EventsDashboard
        events={sampleEvents}
        recommendations={[
          { event: sampleEvents[1], score: 94, reason: "Strong Indie concert fit" },
        ]}
        loading={false}
        onSelectEventToBook={onSelectBook}
        onEventsChanged={vi.fn()}
        onResetCatalog={vi.fn().mockResolvedValue(undefined)}
      />
    );

    // Segmented category control uses aria-pressed
    const categoryGroup = screen.getByRole("group", { name: /category/i });
    expect(categoryGroup).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^all$/i })).toHaveAttribute("aria-pressed", "true");

    // Snapping horizontal card rail arrows present
    expect(screen.getByRole("button", { name: /previous events/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next events/i })).toBeInTheDocument();

    // Recommendations rail rendered with score & reason
    expect(screen.getByText("94% Match")).toBeInTheDocument();
    expect(screen.getByText("Strong Indie concert fit")).toBeInTheDocument();

    // Slide-in Filter panel checks inline price range validation
    await user.click(screen.getByRole("button", { name: /^filters$/i }));
    const filterDialog = screen.getByRole("region", { name: /filter events/i });
    expect(filterDialog).toBeInTheDocument();

    await user.type(screen.getByLabelText(/minimum price/i), "2000");
    await user.type(screen.getByLabelText(/maximum price/i), "500");
    expect(
      screen.getByText(/minimum price cannot exceed maximum price/i)
    ).toBeInTheDocument();
  });

  it("renders Trending Committees, Verified Event Firms, and Subscribed Feed with Subscribe & Go actions", async () => {
    const user = userEvent.setup();
    const onToggleSubscribe = vi.fn().mockResolvedValue(undefined);
    const onFilterByOrganizer = vi.fn();
    const onSelectBook = vi.fn();

    const organizers: OrganizerItem[] = [
      {
        id: 11,
        slug: "pune-craft-guild",
        name: "Pune Craft Guild",
        kind: "committee",
        city: "Pune",
        tagline: "TDD summits",
        specialty_category: "conference",
        is_verified: true,
        total_events: 2,
        upcoming_events: 1,
        tickets_sold: 38,
        total_capacity: 50,
        success_rate_pct: 76,
        subscriber_count: 14,
        is_subscribed: false,
        trending_score: 200.6,
        hosted_event_ids: [1],
      },
      {
        id: 22,
        slug: "horizon-live-firm",
        name: "Horizon Live Firm",
        kind: "firm",
        city: "Mumbai",
        tagline: "Large live productions",
        specialty_category: "concert",
        is_verified: true,
        total_events: 3,
        upcoming_events: 1,
        tickets_sold: 88,
        total_capacity: 100,
        success_rate_pct: 88,
        subscriber_count: 25,
        is_subscribed: true,
        trending_score: 317.8,
        hosted_event_ids: [2],
      },
    ];

    const feedPosts: OrganizerPostItem[] = [
      {
        id: 501,
        organizer_id: 22,
        organizer_name: "Horizon Live Firm",
        organizer_kind: "firm",
        event_id: 2,
        event_name: "Midnight Indie Live",
        post_type: "new_event",
        title: "New Event Scheduled: Midnight Indie Live",
        message: "Horizon Live Firm announced Midnight Indie Live at NSCI Dome.",
        created_at: futureDayTwo,
      },
    ];

    render(
      <OrganizersShowcase
        organizers={organizers}
        feedPosts={feedPosts}
        events={sampleEvents}
        togglingId={null}
        onToggleSubscribe={onToggleSubscribe}
        onFilterByOrganizer={onFilterByOrganizer}
        onSelectEventToBook={onSelectBook}
      />
    );

    expect(screen.getByRole("heading", { name: /committees curating live experiences/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /successful event production firms/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /updates from organisers you follow/i })).toBeInTheDocument();
    expect(screen.getByText("#1 Trending")).toBeInTheDocument();
    expect(screen.getByText("Top Success Host")).toBeInTheDocument();

    // Subscribe toggles on committee
    await user.click(screen.getByRole("button", { name: /^subscribe$/i }));
    expect(onToggleSubscribe).toHaveBeenCalledWith(organizers[0]);

    // Filter events by committee
    await user.click(screen.getByRole("button", { name: /events \(1\)/i }));
    expect(onFilterByOrganizer).toHaveBeenCalledWith(organizers[0]);

    // Click Go & Book inside Subscriber Feed post
    await user.click(screen.getByRole("button", { name: /go & book/i }));
    expect(onSelectBook).toHaveBeenCalledWith(sampleEvents[1]);
  });
});
