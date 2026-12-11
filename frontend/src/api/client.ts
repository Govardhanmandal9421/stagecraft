import type {
  AnalyticsSummary,
  AuthResponse,
  BookingItem,
  BookingVerifyResponse,
  EventItem,
  EventPayload,
  OrganizerItem,
  OrganizerPostItem,
  ProfileSummary,
  RecommendationParams,
  RecommendedEvent,
  SearchFilterParams,
  SmartSearchResponse,
  SubscriptionStatus,
  User,
  UserPreferences,
  UserPreferencesUpdate,
} from "../types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";
const TOKEN_STORAGE_KEY = "stagecraft_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (typeof errBody?.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody?.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail[0].msg;
      }
    } catch {
      // Ignore JSON parsing failure on non-JSON error responses
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const authApi = {
  register(payload: { name: string; email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  me(): Promise<User> {
    return request<User>("/auth/me");
  },
};

export const eventsApi = {
  list(includePast = false): Promise<EventItem[]> {
    const query = includePast ? "?include_past=true" : "";
    return request<EventItem[]>(`/events${query}`);
  },
  search(filters: SearchFilterParams): Promise<EventItem[]> {
    const params = new URLSearchParams();
    if (filters.name?.trim()) params.set("name", filters.name.trim());
    if (filters.venue?.trim()) params.set("venue", filters.venue.trim());
    if (filters.category && filters.category !== "all") params.set("category", filters.category);
    if (filters.min_price) params.set("min_price", filters.min_price);
    if (filters.max_price) params.set("max_price", filters.max_price);
    if (filters.start_date) params.set("start_date", new Date(filters.start_date).toISOString());
    if (filters.end_date) {
      const endDt = new Date(filters.end_date);
      endDt.setHours(23, 59, 59, 999);
      params.set("end_date", endDt.toISOString());
    }
    if (filters.annual_only) params.set("annual_only", "true");
    const qs = params.toString();
    return request<EventItem[]>(qs ? `/events/search?${qs}` : "/events");
  },
  smartSearch(query: string): Promise<SmartSearchResponse> {
    return request<SmartSearchResponse>(`/events/smart-search?q=${encodeURIComponent(query)}`);
  },
  recommendations(prefs?: RecommendationParams): Promise<RecommendedEvent[]> {
    const params = new URLSearchParams();
    if (prefs?.category && prefs.category !== "all") params.set("category", prefs.category);
    if (prefs?.venue?.trim()) params.set("venue", prefs.venue.trim());
    if (prefs?.max_price !== undefined) params.set("max_price", String(prefs.max_price));
    if (prefs?.tickets !== undefined) params.set("tickets", String(prefs.tickets));
    if (prefs?.limit !== undefined) params.set("limit", String(prefs.limit));
    const qs = params.toString();
    return request<RecommendedEvent[]>(qs ? `/events/recommendations?${qs}` : "/events/recommendations");
  },
  create(payload: EventPayload): Promise<EventItem> {
    return request<EventItem>("/events", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(eventId: number, payload: Partial<EventPayload>): Promise<EventItem> {
    return request<EventItem>(`/events/${eventId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  remove(eventId: number): Promise<{ detail: string }> {
    return request<{ detail: string }>(`/events/${eventId}`, {
      method: "DELETE",
    });
  },
  book(eventId: number, tickets: number, idempotencyKey?: string): Promise<BookingItem> {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }
    return request<BookingItem>(`/events/${eventId}/book`, {
      method: "POST",
      headers,
      body: JSON.stringify({ tickets }),
    });
  },
  addSeats(eventId: number, seats: number): Promise<EventItem> {
    return request<EventItem>(`/events/${eventId}/add-seats`, {
      method: "POST",
      body: JSON.stringify({ seats }),
    });
  },
};

export const bookingsApi = {
  mine(): Promise<BookingItem[]> {
    return request<BookingItem[]>("/bookings/me");
  },
  cancel(bookingId: number): Promise<BookingItem> {
    return request<BookingItem>(`/bookings/${bookingId}/cancel`, {
      method: "POST",
    });
  },
  verify(bookingReference: string): Promise<BookingVerifyResponse> {
    return request<BookingVerifyResponse>("/bookings/verify", {
      method: "POST",
      body: JSON.stringify({ booking_reference: bookingReference }),
    });
  },
};

export const analyticsApi = {
  summary(): Promise<AnalyticsSummary> {
    return request<AnalyticsSummary>("/analytics/summary");
  },
};

export const organizersApi = {
  list(kind?: "committee" | "firm"): Promise<OrganizerItem[]> {
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : "";
    return request<OrganizerItem[]>(`/organizers${qs}`);
  },
  feed(): Promise<OrganizerPostItem[]> {
    return request<OrganizerPostItem[]>("/organizers/feed");
  },
  subscribe(organizerId: number): Promise<SubscriptionStatus> {
    return request<SubscriptionStatus>(`/organizers/${organizerId}/subscribe`, {
      method: "POST",
    });
  },
  unsubscribe(organizerId: number): Promise<SubscriptionStatus> {
    return request<SubscriptionStatus>(`/organizers/${organizerId}/subscribe`, {
      method: "DELETE",
    });
  },
  publishPost(
    organizerId: number,
    payload: { title: string; message: string; event_id?: number | null; post_type?: "new_event" | "event_update" | "announcement" }
  ): Promise<OrganizerPostItem> {
    return request<OrganizerPostItem>(`/organizers/${organizerId}/posts`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const profileApi = {
  getPreferences(): Promise<UserPreferences> {
    return request<UserPreferences>("/profile/preferences");
  },
  updatePreferences(payload: UserPreferencesUpdate): Promise<UserPreferences> {
    return request<UserPreferences>("/profile/preferences", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  summary(): Promise<ProfileSummary> {
    return request<ProfileSummary>("/profile/summary");
  },
};
