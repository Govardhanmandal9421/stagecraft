import type {
  AnalyticsSummary,
  AuthResponse,
  BookingItem,
  EventItem,
  EventPayload,
  RecommendedEvent,
  SearchFilterParams,
  SmartSearchResponse,
  User,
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
    const qs = params.toString();
    return request<EventItem[]>(qs ? `/events/search?${qs}` : "/events");
  },
  smartSearch(query: string): Promise<SmartSearchResponse> {
    return request<SmartSearchResponse>(`/events/smart-search?q=${encodeURIComponent(query)}`);
  },
  recommendations(): Promise<RecommendedEvent[]> {
    return request<RecommendedEvent[]>("/events/recommendations");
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
  book(eventId: number, tickets: number): Promise<BookingItem> {
    return request<BookingItem>(`/events/${eventId}/book`, {
      method: "POST",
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
};

export const analyticsApi = {
  summary(): Promise<AnalyticsSummary> {
    return request<AnalyticsSummary>("/analytics/summary");
  },
};
