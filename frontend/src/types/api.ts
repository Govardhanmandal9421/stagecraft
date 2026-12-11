export type UserRole = "user" | "admin";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface EventItem {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  description: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
  total_seats: number;
  created_at: string;
  updated_at: string;
  is_annual?: boolean;
  edition_number?: number | null;
  series_slug?: string | null;
  past_avg_attendance_pct?: number | null;
  organizer_name?: string | null;
  organizer_kind?: string | null;
  committee_partner_firms?: string[];
}

export interface EventPayload {
  event_code: string;
  name: string;
  venue: string;
  category: string;
  description: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
  organizer_id?: number | null;
  is_annual?: boolean | null;
  edition_number?: number | null;
  series_slug?: string | null;
  past_avg_attendance_pct?: number | null;
}

export interface BookingEventSummary {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
}

export interface BookingItem {
  id: number;
  booking_reference: string;
  user_id: number;
  event_id: number;
  tickets: number;
  unit_price: number;
  total_price: number;
  status: "confirmed" | "cancelled";
  booked_at: string;
  cancelled_at: string | null;
  can_cancel: boolean;
  event: BookingEventSummary;
}

export interface InterpretedFilters {
  category: string | null;
  venue: string | null;
  min_price: number | null;
  max_price: number | null;
  start_date: string | null;
  end_date: string | null;
  keywords: string | null;
}

export interface SmartSearchResponse {
  raw_query: string;
  interpreted_filters: InterpretedFilters;
  signals: string[];
  results: EventItem[];
}

export interface RecommendedEvent {
  event: EventItem;
  score: number;
  reason: string;
  match_factors?: string[];
  is_exploratory?: boolean;
}

export interface UserPreferences {
  preferred_categories: string[];
  preferred_city: string;
  max_budget: number | null;
  allow_history_personalization: boolean;
  updated_at: string;
}

export interface UserPreferencesUpdate {
  preferred_categories: string[];
  preferred_city: string;
  max_budget: number | null;
  allow_history_personalization: boolean;
}

export interface ProfileSummary {
  user_id: number;
  name: string;
  email: string;
  role: UserRole;
  confirmed_bookings: number;
  active_subscriptions: number;
  managed_events: number;
  total_managed_seats: number;
  preferences: UserPreferences;
}

export interface CategoryAnalyticsItem {
  category: string;
  events_count: number;
  tickets_sold: number;
  revenue: number;
  avg_occupancy_pct: number;
}

export interface DemandInsightItem {
  event_id: number;
  event_code: string;
  name: string;
  category: string;
  date_time: string;
  seats_available: number;
  total_seats: number;
  occupancy_pct: number;
  days_until_event: number;
  sell_out_risk: "HIGH" | "MEDIUM" | "LOW";
  recommended_extra_seats: number;
  insight_note: string;
}

export interface CommitteePerformanceItem {
  organizer_id: number;
  name: string;
  kind: string;
  confirmed_revenue: number;
  annual_events_count: number;
  fill_rate_pct: number;
  partner_firms_count: number;
}

export interface AnalyticsSummary {
  total_events: number;
  upcoming_events: number;
  total_confirmed_bookings: number;
  total_cancelled_bookings: number;
  cancellation_rate_pct: number;
  total_tickets_sold: number;
  total_revenue: number;
  category_breakdown: CategoryAnalyticsItem[];
  demand_insights: DemandInsightItem[];
  committee_performance?: CommitteePerformanceItem[];
}

export interface SearchFilterParams {
  name?: string;
  venue?: string;
  category?: string;
  min_price?: string;
  max_price?: string;
  start_date?: string;
  end_date?: string;
  annual_only?: boolean;
}

export interface RecommendationParams {
  category?: string;
  venue?: string;
  max_price?: number;
  tickets?: number;
  limit?: number;
}

export type OrganizerKind = "committee" | "firm";

export interface CommitteeMemberSummary {
  id: number;
  slug: string;
  name: string;
  city: string;
  role_in_alliance: string;
  is_verified: boolean;
}

export interface OrganizerItem {
  id: number;
  slug: string;
  name: string;
  kind: OrganizerKind;
  city: string;
  tagline: string;
  specialty_category: string;
  is_verified: boolean;
  total_events: number;
  upcoming_events: number;
  tickets_sold: number;
  total_capacity: number;
  success_rate_pct: number;
  subscriber_count: number;
  is_subscribed: boolean;
  trending_score: number;
  hosted_event_ids: number[];
  partner_firms?: CommitteeMemberSummary[];
  affiliated_committees?: string[];
  annual_flagship_count?: number;
}

export interface SubscriptionStatus {
  organizer_id: number;
  subscribed: boolean;
  subscriber_count: number;
}

export interface OrganizerPostItem {
  id: number;
  organizer_id: number;
  organizer_name: string;
  organizer_kind: OrganizerKind;
  event_id: number | null;
  event_name: string | null;
  post_type: "new_event" | "event_update" | "announcement";
  title: string;
  message: string;
  created_at: string;
}

export interface BookingVerifyResponse {
  status: "valid" | "cancelled" | "checked_in" | "not_found";
  message: string;
  booking_reference: string;
  event_name?: string | null;
  attendee_name?: string | null;
  tickets?: number | null;
  checked_in_at?: string | null;
}
