import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrganizersShowcase } from "../components/OrganizersShowcase";
import { EventsDashboard } from "../components/EventsDashboard";
import { eventsApi } from "../api/client";
import type { EventItem, OrganizerItem } from "../types/api";

const SAMPLE_ORGANIZERS: OrganizerItem[] = [
  {
    id: 1,
    slug: "bombay-stage-committee",
    name: "Bombay Stage & Cultural Committee",
    kind: "committee",
    city: "Mumbai",
    tagline: "Joint stage alliance curating flagship acoustic nights.",
    specialty_category: "concert",
    is_verified: true,
    total_events: 2,
    upcoming_events: 2,
    tickets_sold: 140,
    total_capacity: 200,
    success_rate_pct: 70,
    subscriber_count: 14,
    is_subscribed: false,
    trending_score: 88,
    hosted_event_ids: [10],
    partner_firms: [
      {
        id: 2,
        slug: "horizon-live-firm",
        name: "Horizon Live Production Firm",
        city: "Bangalore",
        role_in_alliance: "Arena Acoustic Partner",
        is_verified: true,
      },
      {
        id: 3,
        slug: "apex-foundry-firm",
        name: "Apex Foundry Events LLP",
        city: "Hyderabad",
        role_in_alliance: "Stage Lighting",
        is_verified: true,
      },
    ],
    annual_flagship_count: 1,
  },
  {
    id: 2,
    slug: "horizon-live-firm",
    name: "Horizon Live Production Firm",
    kind: "firm",
    city: "Bangalore",
    tagline: "Arena concert production.",
    specialty_category: "concert",
    is_verified: true,
    total_events: 1,
    upcoming_events: 1,
    tickets_sold: 90,
    total_capacity: 100,
    success_rate_pct: 90,
    subscriber_count: 8,
    is_subscribed: false,
    trending_score: 79,
    hosted_event_ids: [10],
    affiliated_committees: ["Bombay Stage & Cultural Committee"],
  },
];

const SAMPLE_EVENTS: EventItem[] = [
  {
    id: 10,
    event_code: "SC-CON-104",
    name: "Moonlight Symphony Annual Gala",
    venue: "NCPA Auditorium, Mumbai",
    category: "concert",
    description: "Annual flagship concert.",
    date_time: "2027-02-15T19:00:00Z",
    ticket_price: 1500,
    seats_available: 45,
    total_seats: 200,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    is_annual: true,
    edition_number: 5,
    past_avg_attendance_pct: 96.5,
    organizer_name: "Bombay Stage & Cultural Committee",
    committee_partner_firms: ["Horizon Live Production Firm", "Apex Foundry Events LLP"],
  },
];

describe("Stage 3: Joint Committees, Partner Firms & Annual Flagships", () => {
  it("renders joint partner firms inside committees and committee credits inside firms", () => {
    render(
      <OrganizersShowcase
        organizers={SAMPLE_ORGANIZERS}
        feedPosts={[]}
        events={SAMPLE_EVENTS}
        togglingId={null}
        onToggleSubscribe={vi.fn(async () => {})}
        onFilterByOrganizer={vi.fn()}
        onSelectEventToBook={vi.fn()}
      />
    );

    expect(screen.getByText(/Joint Partner Firms \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText("Arena Acoustic Partner")).toBeInTheDocument();
    expect(screen.getByText(/1 Annual Flagship Series/i)).toBeInTheDocument();
  });

  it("displays Annual Flagship edition badges and triggers Yearly Classics search filter", async () => {
    const searchSpy = vi.spyOn(eventsApi, "search").mockResolvedValue(SAMPLE_EVENTS);
    const onEventsChanged = vi.fn();

    render(
      <EventsDashboard
        events={SAMPLE_EVENTS}
        recommendations={[]}
        loading={false}
        onSelectEventToBook={vi.fn()}
        onEventsChanged={onEventsChanged}
        onResetCatalog={vi.fn(async () => {})}
      />
    );

    expect(screen.getByText(/Annual Flagship • 5th Edition/i)).toBeInTheDocument();
    expect(screen.getByText(/Past track record: 96.5% avg sell-through/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Yearly Classics/i }));

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(expect.objectContaining({ annual_only: true }));
    });
    expect(onEventsChanged).toHaveBeenCalledWith(SAMPLE_EVENTS);
    searchSpy.mockRestore();
  });
});
