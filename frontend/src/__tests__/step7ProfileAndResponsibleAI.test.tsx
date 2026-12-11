import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EventsDashboard } from "../components/EventsDashboard";
import { ProfileView } from "../components/ProfileView";
import { StageCraftBotDrawer } from "../components/StageCraftBotDrawer";
import type { EventItem, ProfileSummary } from "../types/api";

const futureIso = new Date(Date.now() + 7 * 86400_000).toISOString();

const dummyEvent: EventItem = {
  id: 1,
  event_code: "SC-EXP-101",
  name: "Indie Acoustic Theatre",
  venue: "Prithvi, Mumbai",
  category: "theatre",
  description: "Exploratory showcase.",
  date_time: futureIso,
  ticket_price: 600,
  seats_available: 20,
  total_seats: 50,
  created_at: futureIso,
  updated_at: futureIso,
};

const dummySummary: ProfileSummary = {
  user_id: 2,
  name: "Govardhan Mandal",
  email: "govardhan@stagecraft.dev",
  role: "user",
  confirmed_bookings: 3,
  active_subscriptions: 2,
  managed_events: 0,
  total_managed_seats: 0,
  preferences: {
    preferred_categories: ["workshop"],
    preferred_city: "Pune",
    max_budget: 1500,
    allow_history_personalization: true,
    updated_at: futureIso,
  },
};

describe("Stage 2: User Profile & Responsible AI UI", () => {
  it("renders ProfileView preferences form, Privacy-by-Design toggle, and calls save callback", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(<ProfileView summary={dummySummary} loading={false} onSavePreferences={onSave} />);

    expect(screen.getByText(/govardhan mandal/i)).toBeInTheDocument();
    expect(screen.getByText(/zero personal data leaves stagecraft/i)).toBeInTheDocument();

    const consentSwitch = screen.getByRole("switch", {
      name: /use my booking history for personalized recommendations/i,
    });
    expect(consentSwitch).toHaveAttribute("aria-checked", "true");
    await user.click(consentSwitch);
    expect(consentSwitch).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("button", { name: /^concert$/i }));
    await user.click(screen.getByRole("button", { name: /save preferences/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          preferred_categories: expect.arrayContaining(["workshop", "concert"]),
          preferred_city: "Pune",
          max_budget: 1500,
          allow_history_personalization: false,
        })
      );
    });
  });

  it("displays Why This Event explainability badges, Diversity Slot marker, and Offline Deterministic disclosure", async () => {
    const user = userEvent.setup();

    render(
      <>
        <EventsDashboard
          events={[dummyEvent]}
          recommendations={[
            {
              event: dummyEvent,
              score: 72,
              reason: "Explore Outside Your Usual Picks • Fresh category discovery",
              match_factors: ["Anti-Filter-Bubble Diversity Slot", "Within ₹1500 Budget"],
              is_exploratory: true,
            },
          ]}
          loading={false}
          onSelectEventToBook={vi.fn()}
          onEventsChanged={vi.fn()}
          onResetCatalog={vi.fn().mockResolvedValue(undefined)}
        />
        <StageCraftBotDrawer
          userRole="user"
          events={[dummyEvent]}
          bookings={[]}
          analytics={null}
          onSelectEventToBook={vi.fn()}
        />
      </>
    );

    expect(screen.getAllByText(/explore outside your usual picks/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Anti-Filter-Bubble Diversity Slot")).toBeInTheDocument();
    expect(screen.getByText(/deterministic/i)).toBeInTheDocument();

    // Open Showrunner Bot and verify strict grounded disclosure badge
    await user.click(screen.getByRole("button", { name: /showrunner bot/i }));
    expect(screen.getByText(/grounded • offline/i)).toBeInTheDocument();
  });
});
