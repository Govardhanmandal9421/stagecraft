import type {
  AnalyticsSummary,
  BookingItem,
  EventItem,
  EventPayload,
  OrganizerItem,
} from "../types/api";
import { isPastDate } from "../utils/format";

export interface BotPreferences {
  partySize: number;
  category?: string;
  city?: string;
  maxBudget?: number | null;
  onlySubscribed?: boolean;
}

export interface AttendeeBotPick {
  event: EventItem;
  score: number;
  headlineTag: string;
  reasons: string[];
  conflictEventName?: string;
  hostName?: string;
  groupTotal: number;
}

export interface AdminConceptSuggestion {
  conceptTitle: string;
  category: string;
  suggestedCity: string;
  suggestedPrice: number;
  suggestedSeats: number;
  confidenceScore: number;
  rationale: string[];
  suggestedOrganizerId?: number;
  draftPayload: EventPayload;
}

const KNOWN_CATEGORIES = ["concert", "conference", "workshop", "sports", "theatre", "comedy"];
const KNOWN_CITIES = ["Mumbai", "Pune", "Delhi", "Bangalore", "Bengaluru", "Hyderabad", "Ahmedabad"];

/**
 * Parses natural-language preferences such as "concerts in Mumbai for 3 under 1000".
 */
export function parseBotPrompt(rawPrompt: string): BotPreferences {
  const text = rawPrompt.trim();
  const lower = text.toLowerCase();

  let category: string | undefined;
  if (lower.includes("music") || lower.includes("concert")) category = "concert";
  else if (lower.includes("tech") || lower.includes("ai") || lower.includes("summit")) category = "conference";
  else if (lower.includes("bootcamp") || lower.includes("hack") || lower.includes("workshop")) category = "workshop";
  else {
    category = KNOWN_CATEGORIES.find((cat) => lower.includes(cat));
  }

  const city = KNOWN_CITIES.find((c) => lower.includes(c.toLowerCase()));

  let maxBudget: number | null = null;
  if (/\bfree\b/i.test(lower)) {
    maxBudget = 0;
  } else {
    const budgetMatch = lower.match(/(?:under|below|max|<=|rs\.?|₹)\s*(\d{2,6})/);
    if (budgetMatch) {
      maxBudget = Number(budgetMatch[1]);
    }
  }

  let partySize = 1;
  const groupMatch = lower.match(/(?:for|tickets?|seats?|group of)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:tickets?|seats?|people)\b/);
  if (groupMatch) {
    const parsed = Number(groupMatch[1] ?? groupMatch[2]);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 20) {
      partySize = parsed;
    }
  }

  return {
    partySize,
    category,
    city,
    maxBudget,
    onlySubscribed: /\bsubscribed|following|my hosts\b/i.test(lower),
  };
}

function findCalendarConflict(candidate: EventItem, confirmedBookings: BookingItem[]): string | undefined {
  const targetDay = new Date(candidate.date_time).toISOString().slice(0, 10);
  const conflict = confirmedBookings.find(
    (b) => new Date(b.event.date_time).toISOString().slice(0, 10) === targetDay
  );
  return conflict?.event.name;
}

/**
 * Ranks upcoming events for an attendee based on ticket count capacity, preferences,
 * budget fit, schedule conflicts against confirmed bookings, and subscribed organisers.
 */
export function recommendConceptsForAttendee(
  events: EventItem[],
  bookings: BookingItem[],
  prefs: BotPreferences,
  organizers: OrganizerItem[] = []
): AttendeeBotPick[] {
  const partySize = Math.max(1, Math.trunc(prefs.partySize || 1));
  const confirmed = bookings.filter((b) => b.status === "confirmed");

  const organizerByEventId = new Map<number, OrganizerItem>();
  for (const org of organizers) {
    for (const evId of org.hosted_event_ids) {
      organizerByEventId.set(evId, org);
    }
  }

  const eligible = events.filter((ev) => !isPastDate(ev.date_time) && ev.seats_available >= partySize);

  const scored = eligible
    .filter((ev) => {
      if (!prefs.onlySubscribed) return true;
      return Boolean(organizerByEventId.get(ev.id)?.is_subscribed);
    })
    .map((ev): AttendeeBotPick => {
      let score = 40;
      const reasons: string[] = [];
      const host = organizerByEventId.get(ev.id);

      if (prefs.category && prefs.category !== "all") {
        if (ev.category.toLowerCase() === prefs.category.toLowerCase()) {
          score += 24;
          reasons.push(`Matches ${ev.category} preference`);
        } else {
          score -= 10;
        }
      }

      if (prefs.city) {
        if (ev.venue.toLowerCase().includes(prefs.city.toLowerCase())) {
          score += 20;
          reasons.push(`Located in ${prefs.city}`);
        } else {
          score -= 8;
        }
      }

      if (prefs.maxBudget !== null && prefs.maxBudget !== undefined) {
        if (ev.ticket_price <= prefs.maxBudget) {
          score += 18;
          reasons.push(
            ev.ticket_price === 0 ? "Free admission" : `Fits under ₹${prefs.maxBudget} per ticket`
          );
        } else {
          score -= 22;
        }
      } else if (ev.ticket_price === 0) {
        score += 8;
        reasons.push("Zero ticket cost");
      }

      if (host?.is_subscribed) {
        score += 18;
        reasons.push(`From subscribed ${host.kind}: ${host.name}`);
      } else if (host?.is_verified && host.success_rate_pct >= 50) {
        score += 6;
        reasons.push(`Hosted by ${host.name} (${host.success_rate_pct}% filled)`);
      }

      const conflictEventName = findCalendarConflict(ev, confirmed);
      if (conflictEventName) {
        score -= 25;
        reasons.push(`Same-day overlap with ${conflictEventName}`);
      } else {
        score += 15;
        reasons.push("Clean calendar fit");
      }

      const seatsRatio = ev.total_seats > 0 ? ev.seats_available / ev.total_seats : 1;
      if (ev.seats_available <= 10 || seatsRatio <= 0.25) {
        score += 8;
        reasons.push(`Only ${ev.seats_available} seats remaining`);
      }

      let headlineTag = "Best Match";
      if (conflictEventName) headlineTag = "Schedule Overlap";
      else if (ev.ticket_price === 0) headlineTag = "Free Pick";
      else if (host?.is_subscribed) headlineTag = "Followed Host";
      else if (ev.seats_available <= 10) headlineTag = "Filling Fast";

      return {
        event: ev,
        score: Math.max(5, Math.min(99, Math.round(score))),
        headlineTag,
        reasons,
        conflictEventName,
        hostName: host?.name,
        groupTotal: Math.round(ev.ticket_price * partySize),
      };
    });

  return scored.sort((a, b) => b.score - a.score || a.groupTotal - b.groupTotal);
}

const CONCEPT_TEMPLATES: Record<string, { title: string; description: string; price: number; seats: number }> = {
  workshop: {
    title: "Applied Architecture & AI Systems Lab",
    description: "Hands-on cohort workshop pairing TDD engineering with scalable backend delivery.",
    price: 899,
    seats: 50,
  },
  conference: {
    title: "Software Craft & AI Architecture Forum",
    description: "Single-track engineering talks, live design critiques, and panel roundtables.",
    price: 999,
    seats: 120,
  },
  concert: {
    title: "Stage Lights Live Unplugged & Indie Night",
    description: "Curated multi-artist live sound showcase designed for intimate acoustic clarity.",
    price: 1199,
    seats: 150,
  },
  sports: {
    title: "Dawn Endurance City Run 10K",
    description: "Timed urban morning run with pacers, hydration points, and finisher badges.",
    price: 699,
    seats: 200,
  },
  theatre: {
    title: "Modern Anthology Stage Showcase",
    description: "Contemporary ensemble theatre production staged in intimate three-quarters round.",
    price: 750,
    seats: 90,
  },
};

function nextWeekDatetimeIso(daysAhead: number): string {
  const target = new Date(Date.now() + daysAhead * 86400_000);
  target.setHours(18, 30, 0, 0);
  return target.toISOString();
}

/**
 * Recommends high-demand next event concepts for admins using real analytics saturation
 * and upcoming city/category inventory gaps.
 */
export function suggestNextConceptForAdmin(
  events: EventItem[],
  analytics: AnalyticsSummary | null,
  organizers: OrganizerItem[] = []
): AdminConceptSuggestion[] {
  const upcoming = events.filter((ev) => !isPastDate(ev.date_time));
  const upcomingCountByCat = new Map<string, number>();
  for (const ev of upcoming) {
    const key = ev.category.toLowerCase();
    upcomingCountByCat.set(key, (upcomingCountByCat.get(key) ?? 0) + 1);
  }

  const candidateCategories = Array.from(
    new Set([
      ...(analytics?.category_breakdown.map((c) => c.category.toLowerCase()) ?? []),
      "workshop",
      "concert",
      "conference",
      "sports",
      "theatre",
    ])
  );

  const suggestions = candidateCategories.map((category): AdminConceptSuggestion => {
    const stats = analytics?.category_breakdown.find((c) => c.category.toLowerCase() === category);
    const highRiskCount =
      analytics?.demand_insights.filter(
        (d) => d.category.toLowerCase() === category && d.sell_out_risk === "HIGH"
      ).length ?? 0;
    const activeSlots = upcomingCountByCat.get(category) ?? 0;
    const occupancy = stats?.avg_occupancy_pct ?? 0;

    const matchingOrg =
      organizers.find((o) => o.specialty_category.toLowerCase() === category) ?? organizers[0];

    const template = CONCEPT_TEMPLATES[category] ?? {
      title: `StageCraft Featured ${category.charAt(0).toUpperCase() + category.slice(1)} Showcase`,
      description: `Curated ${category} programming built from live platform demand metrics.`,
      price: 799,
      seats: 80,
    };

    const score = Math.round(
      Math.min(
        98,
        45 + occupancy * 0.4 + highRiskCount * 14 + (activeSlots <= 1 ? 12 : 0)
      )
    );

    const rationale: string[] = [];
    if (stats) {
      rationale.push(`${occupancy}% average occupancy across ${stats.tickets_sold} tickets sold`);
    } else {
      rationale.push(`Underserved category gap with ${activeSlots} upcoming listing(s)`);
    }
    if (highRiskCount > 0) {
      rationale.push(`${highRiskCount} event(s) at HIGH sell-out risk signals excess demand`);
    } else if (activeSlots <= 1) {
      rationale.push("Low upcoming supply creates clear discovery whitespace");
    }
    if (matchingOrg) {
      rationale.push(`Best hosted by ${matchingOrg.name} (${matchingOrg.city})`);
    }

    const codePrefix = category.slice(0, 4).toUpperCase();
    const randomSuffix = String(Math.floor(400 + (score % 500)));

    return {
      conceptTitle: template.title,
      category,
      suggestedCity: matchingOrg?.city ?? "Mumbai",
      suggestedPrice: template.price,
      suggestedSeats: template.seats,
      confidenceScore: score,
      rationale,
      suggestedOrganizerId: matchingOrg?.id,
      draftPayload: {
        event_code: `SC-${codePrefix}-${randomSuffix}`,
        name: template.title,
        venue: `Flagship Hub, ${matchingOrg?.city ?? "Mumbai"}`,
        category,
        description: template.description,
        date_time: nextWeekDatetimeIso(14),
        ticket_price: template.price,
        seats_available: template.seats,
        organizer_id: matchingOrg?.id ?? null,
      },
    };
  });

  return suggestions.sort((a, b) => b.confidenceScore - a.confidenceScore);
}
