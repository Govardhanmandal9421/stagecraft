import { useEffect, type ReactNode } from "react";
import {
  useRevealObserver,
  useScrollProgress,
  type StorySection,
} from "../hooks/useScrollProgress";
import type { EventItem } from "../types/api";
import { formatShortDate, isPastDate } from "../utils/format";
import { EventArt } from "./EventArt";
import { Button } from "./ui/Button";

export interface HomeStoryProps {
  catalogEvents: EventItem[];
  onSelectEventToBook: (event: EventItem) => void;
  onJumpToCatalog: () => void;
  onActiveSectionChange?: (section: StorySection) => void;
  children: ReactNode;
}

export function extractCity(venue: string): string {
  const parts = venue
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : venue.trim();
}

function getBentoColSpans(count: number): string[] {
  switch (count) {
    case 1:
      return ["col-span-6"];
    case 2:
      return ["col-span-3", "col-span-3"];
    case 3:
      return ["col-span-2", "col-span-2", "col-span-2"];
    case 4:
      return ["col-span-4", "col-span-2", "col-span-2", "col-span-4"];
    case 5:
      return ["col-span-4", "col-span-2", "col-span-2", "col-span-2", "col-span-2"];
    default:
      return [
        "col-span-4",
        "col-span-2",
        "col-span-2",
        "col-span-4",
        "col-span-3",
        "col-span-3",
      ];
  }
}

export function HomeStory({
  catalogEvents,
  onSelectEventToBook,
  onJumpToCatalog,
  onActiveSectionChange,
  children,
}: HomeStoryProps) {
  const { stackRef, pinRef, whyRef, allRef, isLight, activeSection } = useScrollProgress();
  useRevealObserver(catalogEvents.length);

  useEffect(() => {
    document.body.classList.toggle("light", isLight);
    return () => {
      document.body.classList.remove("light");
    };
  }, [isLight]);

  useEffect(() => {
    onActiveSectionChange?.(activeSection);
  }, [activeSection, onActiveSectionChange]);

  const floatingPasses =
    catalogEvents.length >= 2
      ? [catalogEvents[0], catalogEvents[Math.min(4, catalogEvents.length - 1)]]
      : catalogEvents.slice(0, 1);

  const bentoEvents = catalogEvents.slice(0, 6);
  const bentoSpans = getBentoColSpans(bentoEvents.length);

  const seatsOpen = catalogEvents.reduce((sum, ev) => sum + Math.max(0, ev.seats_available), 0);
  const uniqueCities = new Set(
    catalogEvents.map((ev) => extractCity(ev.venue).toLowerCase()).filter(Boolean)
  ).size;

  const showcasePrimary = catalogEvents[0];
  const showcaseSecondary = catalogEvents[1] ?? catalogEvents[0];
  const showcaseTertiary = catalogEvents[2] ?? catalogEvents[0];
  const showcaseQuaternary = catalogEvents[3] ?? catalogEvents[1] ?? catalogEvents[0];

  return (
    <div className="w-full">
      {/* Hero with two floating tilted passes */}
      <header className="sc-hero" id="top">
        <div>
          <h1 className="sc-hero-title">
            Every night,
            <br />
            front and centre.
          </h1>
          <p className="sc-hero-copy">
            Concerts, conferences, workshops, sports and theatre. Real seat counts and the price
            you will pay.
          </p>
          <Button onClick={onJumpToCatalog} className="sc-hero-cta">
            Find tickets
          </Button>
        </div>

        <div className="sc-stack" ref={stackRef} id="stack">
          {floatingPasses.map((ev, index) => {
            const positionClass =
              floatingPasses.length === 1
                ? "sc-pass-single"
                : index === 0
                  ? "sc-pass-left"
                  : "sc-pass-right";
            return (
              <div key={ev.id} className={`sc-pass ${positionClass}`}>
                <EventArt
                  category={ev.category}
                  title={ev.name}
                  seed={ev.id}
                  width={460}
                  height={544}
                  className="sc-pass-media object-cover"
                />
                <div className="sc-pass-meta">
                  <b className="line-clamp-1 sm:line-clamp-2">{ev.name}</b>
                  <span className="block truncate">{formatShortDate(ev.date_time)}</span>
                  <span className="block truncate">{extractCity(ev.venue)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </header>

      {/* Bento Highlight Grid */}
      {bentoEvents.length > 0 && (
        <section aria-labelledby="bento-heading">
          <h2 id="bento-heading" className="sc-head sc-reveal">
            This season&apos;s line-up
          </h2>
          <div className="sc-wrap sc-bento">
            {bentoEvents.map((ev, index) => {
              const soldOut = ev.seats_available <= 0;
              const past = isPastDate(ev.date_time);
              const disabled = soldOut || past;
              const isWide = bentoSpans[index] === "col-span-4" || bentoSpans[index] === "col-span-6";
              return (
                <button
                  key={ev.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectEventToBook(ev)}
                  className={`sc-tile sc-reveal ${bentoSpans[index]} ${
                    disabled ? "cursor-not-allowed opacity-70" : ""
                  }`}
                >
                  <EventArt
                    category={ev.category}
                    title={ev.name}
                    seed={ev.id}
                    width={isWide ? 900 : 600}
                    height={440}
                    className="sc-tile-art"
                  />
                  <span className="sc-tile-label">
                    {ev.name}
                    <small>
                      {extractCity(ev.venue)}
                      {soldOut ? " • Sold out" : past ? " • Started" : ""}
                    </small>
                  </span>
                  <em aria-hidden="true" className="sc-tile-plus">
                    {soldOut || past ? "×" : "+"}
                  </em>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Pinned "Lights down." Reveal */}
      <h2 className="sc-head sc-reveal" id="live">
        Made for
        <br />
        live nights.
      </h2>
      <div className="sc-pin" ref={pinRef} id="pin">
        <div className="sc-stick">
          <EventArt
            category={showcasePrimary?.category ?? "concert"}
            title={showcasePrimary?.name ?? "Live Stage"}
            seed={showcasePrimary?.id ?? 1}
            width={1200}
            height={750}
            className="sc-stick-art"
          />
          <h2>Lights down.</h2>
          <div className="sc-stick-after">Pick your event. Book in two taps.</div>
        </div>
      </div>

      {/* Three Feature Sections triggering Dark -> Light Page Transition */}
      <div ref={whyRef} id="why">
        <section className="sc-feat sc-reveal">
          <small>Live availability</small>
          <h3>The count is real.</h3>
          <p className="sc-feat-copy">
            Every card shows the seats that are left. Sold out says sold out, before you click.
          </p>
          <div className="sc-stats">
            <div>
              <b>{seatsOpen}</b>
              <span className="sc-stat-label">Seats open now</span>
            </div>
            <div>
              <b>{catalogEvents.length}</b>
              <span className="sc-stat-label">Upcoming events</span>
            </div>
            <div>
              <b>{uniqueCities}</b>
              <span className="sc-stat-label">Cities</span>
            </div>
          </div>
          <div className="sc-shot" data-grow="">
            <EventArt
              category={showcaseSecondary?.category ?? "conference"}
              title={showcaseSecondary?.name ?? "Live availability"}
              seed={showcaseSecondary?.id ?? 2}
              width={1200}
              height={600}
              className="h-full w-full object-cover"
            />
          </div>
        </section>

        <section className="sc-feat sc-reveal">
          <small>Price at booking</small>
          <h3>
            Locked the moment
            <br />
            you book.
          </h3>
          <p className="sc-feat-copy">
            If the organiser changes the price later, your booking keeps the price you paid.
          </p>
          <div className="sc-shot" data-grow="">
            <EventArt
              category={showcaseQuaternary?.category ?? "theatre"}
              title={showcaseQuaternary?.name ?? "Price snapshot"}
              seed={showcaseQuaternary?.id ?? 4}
              width={1200}
              height={600}
              className="h-full w-full object-cover"
            />
          </div>
        </section>

        <section className="sc-feat sc-reveal">
          <small>E-ticket</small>
          <h3>
            Your pass, ready
            <br />
            to print.
          </h3>
          <p className="sc-feat-copy">
            Every confirmed booking gets its own reference code and a printable ticket.
          </p>
          <div className="sc-shot" data-grow="">
            <EventArt
              category={showcaseTertiary?.category ?? "workshop"}
              title={showcaseTertiary?.name ?? "E-ticket pass"}
              seed={showcaseTertiary?.id ?? 3}
              width={1200}
              height={600}
              className="h-full w-full object-cover"
            />
          </div>
        </section>
      </div>

      {/* Interactive Discovery & Booking Catalog Section */}
      <section ref={allRef} id="all" className="mx-auto max-w-7xl px-4 pt-36 sm:px-6 lg:px-8">
        {children}
      </section>

      {/* Closing Curved Dark Section */}
      <div className="sc-curve">
        <h2>See you at the show.</h2>
        <Button onClick={onJumpToCatalog}>Book now</Button>
      </div>
    </div>
  );
}
