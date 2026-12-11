import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HomeStory, extractCity } from "../components/HomeStory";
import type { EventItem } from "../types/api";

const makeEvent = (overrides: Partial<EventItem> & { id: number }): EventItem => ({
  event_code: `SC-${overrides.id}`,
  name: `Event ${overrides.id}`,
  venue: "NSCI Dome, Mumbai",
  category: "concert",
  description: "Live performance",
  date_time: new Date(Date.now() + overrides.id * 86400_000).toISOString(),
  ticket_price: 999,
  seats_available: 40,
  total_seats: 100,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
});

describe("Step 3: HomeStory scroll narrative and live counts", () => {
  it("extracts normalized cities cleanly from comma-delimited venues", () => {
    expect(extractCity("NSCI Dome, Worli, Mumbai")).toBe("Mumbai");
    expect(extractCity("EON IT Park, Pune")).toBe("Pune");
    expect(extractCity("Balewadi Stadium")).toBe("Balewadi Stadium");
  });

  it("renders hero, bento, pinned Lights down reveal, three feature sections, live stats, and closing curve", () => {
    const events = [
      makeEvent({ id: 1, name: "Monsoon Beats", venue: "NSCI Dome, Mumbai", seats_available: 84 }),
      makeEvent({ id: 2, name: "Tech Summit", venue: "EON IT Park, Pune", category: "conference", seats_available: 16 }),
      makeEvent({ id: 3, name: "City Run", venue: "Stadium, Mumbai", category: "sports", seats_available: 50 }),
    ];

    render(
      <HomeStory
        catalogEvents={events}
        onSelectEventToBook={vi.fn()}
        onJumpToCatalog={vi.fn()}
      >
        <div data-testid="catalog-slot">Catalog Slot</div>
      </HomeStory>
    );

    expect(screen.getByRole("heading", { name: /every night/i })).toBeInTheDocument();
    expect(screen.getByText(/this season's line-up/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /lights down\./i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /the count is real\./i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /locked the moment/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /your pass, ready/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /see you at the show\./i })).toBeInTheDocument();

    // Dynamic API stats: 84 + 16 + 50 = 150 seats, 3 events, 2 unique cities (Mumbai, Pune)
    expect(screen.getByText("150")).toBeInTheDocument();
    expect(screen.getByText("Seats open now")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Upcoming events")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Cities")).toBeInTheDocument();
  });

  it("handles 0, 1, and 2 upcoming events cleanly without layout gaps or crashes", async () => {
    const user = userEvent.setup();
    const onSelectEvent = vi.fn();

    // 0 events: hides bento & floating pass stack, stats show 0 cleanly
    const { rerender } = render(
      <HomeStory catalogEvents={[]} onSelectEventToBook={onSelectEvent} onJumpToCatalog={vi.fn()}>
        <div />
      </HomeStory>
    );
    expect(screen.queryByText(/this season's line-up/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("0").length).toBe(3);

    // 1 event: single full-span bento tile and 1 floating pass
    const single = [makeEvent({ id: 10, name: "Solo Acoustic", seats_available: 12 })];
    rerender(
      <HomeStory
        catalogEvents={single}
        onSelectEventToBook={onSelectEvent}
        onJumpToCatalog={vi.fn()}
      >
        <div />
      </HomeStory>
    );
    const soloTile = screen.getByRole("button", { name: /solo acoustic/i });
    expect(soloTile.className).toContain("col-span-6");
    await user.click(soloTile);
    expect(onSelectEvent).toHaveBeenCalledWith(single[0]);

    // 2 events: balanced col-span-3 pair
    const pair = [
      makeEvent({ id: 10, name: "Solo Acoustic", seats_available: 12 }),
      makeEvent({ id: 11, name: "Pune Comedy", venue: "Club, Pune", category: "comedy", seats_available: 5 }),
    ];
    rerender(
      <HomeStory
        catalogEvents={pair}
        onSelectEventToBook={onSelectEvent}
        onJumpToCatalog={vi.fn()}
      >
        <div />
      </HomeStory>
    );
    expect(screen.getByRole("button", { name: /pune comedy/i }).className).toContain("col-span-3");
  });

  it("avoids repeating the same event imagery across Hero passes, Bento tiles, Lights down, and Feature sections", () => {
    const richCatalog = [
      makeEvent({ id: 1, name: "Incubyte Software Craftsmanship & AI Conclave", category: "conference" }),
      makeEvent({ id: 2, name: "Arijit & Symphony Unplugged Live", category: "concert" }),
      makeEvent({ id: 3, name: "Seminar", category: "conference" }),
      makeEvent({ id: 4, name: "Production FastAPI, Docker & PyTorch Bootcamp", category: "workshop" }),
      makeEvent({ id: 5, name: "Open-Source Craft & Community Hack Night", category: "workshop" }),
      makeEvent({ id: 6, name: "Deccan Midnight Half Marathon", category: "sports" }),
      makeEvent({ id: 7, name: "The Pragmatic Guild: Modern Stage Play", category: "theatre" }),
      makeEvent({ id: 8, name: "IndiElectronica Sunset Arena", category: "concert" }),
      makeEvent({ id: 9, name: "Applied NLP & Open-Source GenAI Summit", category: "conference" }),
    ];

    const { container } = render(
      <HomeStory catalogEvents={richCatalog} onSelectEventToBook={vi.fn()} onJumpToCatalog={vi.fn()}>
        <div data-testid="catalog-slot" />
      </HomeStory>
    );

    const storyImgs = Array.from(container.querySelectorAll("header img, [aria-labelledby='bento-heading'] img, #pin img, #why img"));
    const srcs = storyImgs.map((el) => el.getAttribute("src"));
    // Every image displayed across the narrative sections must be unique
    expect(srcs.length).toBeGreaterThanOrEqual(9);
    expect(new Set(srcs).size).toBe(srcs.length);
  });
});
