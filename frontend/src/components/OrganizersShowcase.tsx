import {
  Award,
  Bell,
  BellRing,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Flame,
  MapPin,
  Sparkles,
  Users,
} from "lucide-react";
import type { EventItem, OrganizerItem, OrganizerPostItem } from "../types/api";
import { formatShortDate } from "../utils/format";

export interface OrganizersShowcaseProps {
  organizers: OrganizerItem[];
  feedPosts: OrganizerPostItem[];
  events: EventItem[];
  togglingId: number | null;
  onToggleSubscribe: (organizer: OrganizerItem) => Promise<void>;
  onFilterByOrganizer: (organizer: OrganizerItem) => void;
  onSelectEventToBook: (event: EventItem) => void;
}

const POST_BADGE_MAP: Record<OrganizerPostItem["post_type"], { label: string; style: string }> = {
  new_event: {
    label: "New Event",
    style: "bg-accent/20 text-accent border border-accent/40",
  },
  event_update: {
    label: "Updated",
    style: "bg-sky-500/20 text-sky-200 border border-sky-400/40",
  },
  announcement: {
    label: "Notice",
    style: "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40",
  },
};

export function OrganizersShowcase({
  organizers,
  feedPosts,
  events,
  togglingId,
  onToggleSubscribe,
  onFilterByOrganizer,
  onSelectEventToBook,
}: OrganizersShowcaseProps) {
  const committees = organizers
    .filter((o) => o.kind === "committee")
    .sort((a, b) => b.trending_score - a.trending_score || b.success_rate_pct - a.success_rate_pct);

  const firms = organizers
    .filter((o) => o.kind === "firm")
    .sort((a, b) => b.success_rate_pct - a.success_rate_pct || b.tickets_sold - a.tickets_sold);

  const eventById = new Map<number, EventItem>(events.map((ev) => [ev.id, ev]));

  return (
    <div className="mt-16 space-y-14">
      {/* Section 1: Trending Committees Providing Events */}
      <section aria-labelledby="committees-heading" id="committees" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold text-accent">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Trending Committees
            </span>
            <h2
              id="committees-heading"
              className="mt-2 text-2xl font-semibold tracking-tight text-current sm:text-3xl"
            >
              Committees Curating Live Experiences
            </h2>
            <p className="mt-1 text-sm opacity-75">
              Subscribe to a committee to get notified whenever they launch or update upcoming events.
            </p>
          </div>
        </div>

        {committees.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-[#161617] p-8 text-center text-sm text-stage-muted">
            No committees listed yet.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {committees.map((org, idx) => {
              const isBusy = togglingId === org.id;
              return (
                <article
                  key={org.id}
                  className="flex flex-col justify-between rounded-[22px] border border-white/15 bg-[#161617] p-6 text-white shadow-lg transition hover:-translate-y-1 hover:border-accent/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          idx === 0
                            ? "bg-accent text-[#111]"
                            : "border border-white/15 bg-white/10 text-stage-text"
                        }`}
                      >
                        {idx === 0 ? "#1 Trending" : `${org.specialty_category}`}
                      </span>
                      <span className="flex items-center gap-1 text-xs font-semibold text-stage-muted">
                        <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        {org.city}
                      </span>
                    </div>

                    <h3 className="mt-3 flex items-center gap-1.5 text-lg font-semibold text-white">
                      <span>{org.name}</span>
                      {org.is_verified && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-emerald-400"
                          aria-label="Verified organizer"
                        />
                      )}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-stage-muted">{org.tagline}</p>

                    {org.partner_firms && org.partner_firms.length > 0 && (
                      <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-accent">
                          Joint Partner Firms ({org.partner_firms.length})
                        </p>
                        <ul className="mt-1.5 space-y-1">
                          {org.partner_firms.map((firm) => (
                            <li
                              key={firm.id}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="truncate text-white">{firm.name}</span>
                              <span className="shrink-0 text-[10px] text-stage-muted">
                                {firm.role_in_alliance}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(org.annual_flagship_count ?? 0) > 0 && (
                      <p className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                        {org.annual_flagship_count} Annual Flagship Series
                      </p>
                    )}

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-3 text-center">
                      <div>
                        <p className="text-sm font-bold text-white tabular-nums">
                          {org.upcoming_events}
                        </p>
                        <p className="text-[10px] uppercase text-stage-muted">Upcoming</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-emerald-300 tabular-nums">
                          {org.success_rate_pct}%
                        </p>
                        <p className="text-[10px] uppercase text-stage-muted">Fill Rate</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-accent tabular-nums">
                          {org.subscriber_count}
                        </p>
                        <p className="text-[10px] uppercase text-stage-muted">Subscribers</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex gap-2.5 border-t border-white/10 pt-4">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={org.is_subscribed}
                      onClick={() => void onToggleSubscribe(org)}
                      className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                        org.is_subscribed
                          ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                          : "bg-accent text-[#111] hover:brightness-105"
                      }`}
                    >
                      {org.is_subscribed ? (
                        <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isBusy ? "Saving..." : org.is_subscribed ? "Subscribed" : "Subscribe"}
                    </button>

                    <button
                      type="button"
                      onClick={() => onFilterByOrganizer(org)}
                      className="min-h-[40px] rounded-xl border border-white/20 px-3 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      Events ({org.upcoming_events})
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Partner Firms with Proven Event Delivery */}
      <section aria-labelledby="firms-heading" id="firms" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161617] px-3 py-1 text-xs font-semibold text-emerald-300">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              Verified Partner Firms
            </span>
            <h2
              id="firms-heading"
              className="mt-2 text-2xl font-semibold tracking-tight text-current sm:text-3xl"
            >
              Successful Event Production Firms
            </h2>
            <p className="mt-1 text-sm opacity-75">
              Production firms ranked by verified seat fill success rate and delivered ticket volume.
            </p>
          </div>
        </div>

        {firms.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-[#161617] p-8 text-center text-sm text-stage-muted">
            No partner production firms listed yet.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {firms.map((firm, idx) => {
              const isBusy = togglingId === firm.id;
              return (
                <article
                  key={firm.id}
                  className="flex flex-col justify-between rounded-[22px] border border-white/15 bg-[#161617] p-6 text-white shadow-lg transition hover:-translate-y-1 hover:border-emerald-400/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                        <Award className="h-3 w-3" aria-hidden="true" />
                        {idx === 0 ? "Top Success Host" : `${firm.success_rate_pct}% Success`}
                      </span>
                      <span className="text-xs font-medium capitalize text-stage-muted">
                        {firm.specialty_category} • {firm.city}
                      </span>
                    </div>

                    <h3 className="mt-3 text-lg font-semibold text-white">{firm.name}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-stage-muted">{firm.tagline}</p>

                    {firm.affiliated_committees && firm.affiliated_committees.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {firm.affiliated_committees.map((cname) => (
                          <span
                            key={cname}
                            className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-stage-text"
                          >
                            {cname}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 space-y-2 rounded-xl bg-white/5 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-stage-muted">Successful Fill Rate</span>
                        <span className="font-bold text-emerald-300 tabular-nums">
                          {firm.success_rate_pct}% ({firm.tickets_sold}/{firm.total_capacity} seats)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${Math.max(8, Math.min(100, firm.success_rate_pct))}%` }}
                        />
                      </div>
                      <p className="flex items-center gap-1.5 pt-1 text-[11px] text-stage-muted">
                        <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        {firm.subscriber_count} active subscriber(s)
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex gap-2.5 border-t border-white/10 pt-4">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={firm.is_subscribed}
                      onClick={() => void onToggleSubscribe(firm)}
                      className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                        firm.is_subscribed
                          ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                          : "bg-white text-[#111] hover:bg-accent"
                      }`}
                    >
                      {firm.is_subscribed ? "Subscribed" : "Subscribe Firm"}
                    </button>

                    <button
                      type="button"
                      onClick={() => onFilterByOrganizer(firm)}
                      className="min-h-[40px] rounded-xl border border-white/20 px-3 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      View Shows
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Subscribed Organiser Updates Feed */}
      <section aria-labelledby="feed-heading" id="feed" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#161617] px-3 py-1 text-xs font-semibold text-sky-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Subscriber Updates
            </span>
            <h2
              id="feed-heading"
              className="mt-2 text-2xl font-semibold tracking-tight text-current sm:text-3xl"
            >
              Updates From Organisers You Follow
            </h2>
          </div>
          <span className="text-xs font-medium opacity-75">
            {feedPosts.length} live post(s)
          </span>
        </div>

        {feedPosts.length === 0 ? (
          <div className="rounded-[22px] border border-white/15 bg-[#161617] p-8 text-center text-white">
            <CalendarPlus className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
            <p className="mt-2.5 text-base font-semibold">No updates in your feed yet</p>
            <p className="mt-1 text-xs text-stage-muted">
              Click Subscribe on any Committee or Partner Firm above to see their upcoming event launches and updates here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {feedPosts.slice(0, 6).map((post) => {
              const badge = POST_BADGE_MAP[post.post_type] ?? POST_BADGE_MAP.announcement;
              const linkedEvent = post.event_id ? eventById.get(post.event_id) : undefined;
              return (
                <article
                  key={post.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/15 bg-[#161617] p-5 text-white shadow"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.style}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[11px] text-stage-muted">
                        {formatShortDate(post.created_at)}
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs font-semibold text-accent">
                      {post.organizer_name} ({post.organizer_kind})
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-white">{post.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-stage-muted">
                      {post.message}
                    </p>
                  </div>

                  {linkedEvent && (
                    <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                      <span className="text-xs text-stage-muted">
                        {linkedEvent.seats_available > 0
                          ? `${linkedEvent.seats_available} seats open`
                          : "Sold out"}
                      </span>
                      <button
                        type="button"
                        disabled={linkedEvent.seats_available <= 0}
                        onClick={() => onSelectEventToBook(linkedEvent)}
                        className="min-h-[36px] rounded-xl bg-accent px-3.5 text-xs font-semibold text-[#111] transition hover:brightness-105 disabled:opacity-50"
                      >
                        {linkedEvent.seats_available > 0 ? "Go & Book" : "Full"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
