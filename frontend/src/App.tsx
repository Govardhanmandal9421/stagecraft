import { useCallback, useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import {
  analyticsApi,
  authApi,
  bookingsApi,
  eventsApi,
  getStoredToken,
  setStoredToken,
} from "./api/client";
import { AdminStudio } from "./components/AdminStudio";
import { AuthView } from "./components/AuthView";
import { BookModal } from "./components/BookModal";
import { EventsDashboard } from "./components/EventsDashboard";
import { HomeStory } from "./components/HomeStory";
import { MyBookingsView } from "./components/MyBookingsView";
import { Navbar, type ActiveTab } from "./components/Navbar";
import { TicketPassModal } from "./components/TicketPassModal";
import type { StorySection } from "./hooks/useScrollProgress";
import type {
  AnalyticsSummary,
  AuthResponse,
  BookingItem,
  EventItem,
  RecommendedEvent,
  User,
} from "./types/api";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [hydrating, setHydrating] = useState<boolean>(() => Boolean(getStoredToken()));
  const [activeTab, setActiveTab] = useState<ActiveTab>("events");
  const [activeSection, setActiveSection] = useState<StorySection>("top");

  const [catalogEvents, setCatalogEvents] = useState<EventItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [adminEvents, setAdminEvents] = useState<EventItem[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendedEvent[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [bookingTarget, setBookingTarget] = useState<EventItem | null>(null);
  const [freshBookingPass, setFreshBookingPass] = useState<BookingItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshAllData = useCallback(async (currentUser: User) => {
    setLoadingData(true);
    try {
      const [upcomingList, recList, myBookingList] = await Promise.all([
        eventsApi.list(false),
        eventsApi.recommendations().catch(() => []),
        bookingsApi.mine(),
      ]);
      setCatalogEvents(upcomingList);
      setEvents(upcomingList);
      setRecommendations(recList);
      setBookings(myBookingList);

      if (currentUser.role === "admin") {
        const [allEv, summary] = await Promise.all([
          eventsApi.list(true),
          analyticsApi.summary(),
        ]);
        setAdminEvents(allEv);
        setAnalytics(summary);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setHydrating(false);
      return;
    }
    authApi
      .me()
      .then(async (profile) => {
        setUser(profile);
        await refreshAllData(profile);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setHydrating(false));
  }, [refreshAllData]);

  async function handleAuthenticated(auth: AuthResponse) {
    setStoredToken(auth.access_token);
    setUser(auth.user);
    setActiveTab("events");
    window.scrollTo({ top: 0, behavior: "auto" });
    await refreshAllData(auth.user);
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setCatalogEvents([]);
    setEvents([]);
    setAdminEvents([]);
    setBookings([]);
    setRecommendations([]);
    setAnalytics(null);
    setToast(null);
    setActiveTab("events");
  }

  async function handleConfirmBooking(eventId: number, tickets: number) {
    if (!user) return;
    const created = await eventsApi.book(eventId, tickets);
    setBookingTarget(null);
    setFreshBookingPass(created);
    showToast(`Confirmed ${tickets} ticket(s) • Ref ${created.booking_reference}`);
    await refreshAllData(user);
  }

  async function handleCancelBooking(bookingId: number) {
    if (!user) return;
    const updated = await bookingsApi.cancel(bookingId);
    showToast(`Booking ${updated.booking_reference} cancelled & seats restored.`);
    await refreshAllData(user);
  }

  if (hydrating) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-stage-text">
        <div className="rounded-2xl border border-white/15 bg-stage-surface px-6 py-4 text-sm font-semibold shadow-sm">
          Loading StageCraft session...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  function jumpToSection(section: StorySection) {
    setActiveTab("events");
    window.setTimeout(() => {
      document.getElementById(section)?.scrollIntoView();
    }, 40);
  }

  return (
    <div className="min-h-screen">
      <Navbar
        user={user}
        activeTab={activeTab}
        activeSection={activeSection}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: "auto" });
        }}
        onJumpToSection={jumpToSection}
        onBookNow={() => jumpToSection("all")}
        onLogout={handleLogout}
      />

      {toast && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-2xl border border-white/15 bg-stage-surface px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </div>
      )}

      <main
        className={
          activeTab === "events"
            ? "w-full"
            : "min-h-screen bg-canvas text-ink px-4 pb-12 pt-20 sm:px-6 lg:px-8"
        }
      >
        <div className={activeTab === "events" ? "w-full" : "mx-auto max-w-7xl"}>
        {activeTab === "events" && (
          <HomeStory
            catalogEvents={catalogEvents}
            onSelectEventToBook={setBookingTarget}
            onJumpToCatalog={() => jumpToSection("all")}
            onActiveSectionChange={setActiveSection}
          >
            <EventsDashboard
              events={events}
              recommendations={recommendations}
              loading={loadingData}
              onSelectEventToBook={setBookingTarget}
              onEventsChanged={setEvents}
              onResetCatalog={() => refreshAllData(user)}
            />
          </HomeStory>
        )}

        {activeTab === "bookings" && (
          <MyBookingsView
            bookings={bookings}
            holderName={user.name}
            loading={loadingData}
            onCancelBooking={handleCancelBooking}
            onBrowseEvents={() => setActiveTab("events")}
          />
        )}

        {activeTab === "admin" && user.role === "admin" && (
          <AdminStudio
            events={adminEvents}
            analytics={analytics}
            onRefreshAll={() => refreshAllData(user)}
          />
        )}
        </div>
      </main>

      {bookingTarget && (
        <BookModal
          event={bookingTarget}
          onClose={() => setBookingTarget(null)}
          onConfirm={handleConfirmBooking}
        />
      )}

      {freshBookingPass && (
        <TicketPassModal
          booking={freshBookingPass}
          holderName={user.name}
          onClose={() => setFreshBookingPass(null)}
        />
      )}
    </div>
  );
}
