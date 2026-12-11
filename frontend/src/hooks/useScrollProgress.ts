import { useEffect, useRef, useState } from "react";

export type StorySection = "top" | "live" | "why" | "all" | "committees" | "firms" | "feed";

export interface ScrollProgressState {
  stackRef: React.RefObject<HTMLDivElement>;
  pinRef: React.RefObject<HTMLDivElement>;
  whyRef: React.RefObject<HTMLDivElement>;
  allRef: React.RefObject<HTMLElement>;
  isLight: boolean;
  activeSection: StorySection;
  reducedMotion: boolean;
}

const clamp = (value: number): number => Math.max(0, Math.min(1, value));

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Single requestAnimationFrame scroll loop driving all prototype scroll progress variables. */
export function useScrollProgress(): ScrollProgressState {
  const stackRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const allRef = useRef<HTMLElement>(null);

  const [isLight, setIsLight] = useState(false);
  const [activeSection, setActiveSection] = useState<StorySection>("top");
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());

  useEffect(() => {
    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    const handleMediaChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mql?.addEventListener?.("change", handleMediaChange);
    setReducedMotion(Boolean(mql?.matches));

    let rafId = 0;
    let busy = false;

    const applyMeasurements = () => {
      busy = false;
      const vh = window.innerHeight || 800;
      const calm = Boolean(mql?.matches);

      const pinEl = pinRef.current;
      if (pinEl) {
        if (calm) {
          pinEl.style.setProperty("--a", "1");
          pinEl.style.setProperty("--b", "1");
        } else {
          const pr = pinEl.getBoundingClientRect();
          const span = Math.max(1, pr.height - vh);
          const p = clamp(-pr.top / span);
          pinEl.style.setProperty("--a", String(clamp(p / 0.55)));
          pinEl.style.setProperty("--b", String(clamp((p - 0.6) / 0.3)));
        }
      }

      const stackEl = stackRef.current;
      if (stackEl) {
        stackEl.style.setProperty("--y", calm ? "0" : String(clamp(window.scrollY / vh)));
      }

      const growEls = document.querySelectorAll<HTMLElement>("[data-grow]");
      growEls.forEach((el) => {
        if (calm) {
          el.style.setProperty("--g", "1");
        } else {
          const top = el.getBoundingClientRect().top;
          el.style.setProperty("--g", String(clamp((vh - top) / (vh * 0.8))));
        }
      });

      const whyEl = whyRef.current;
      const allEl = allRef.current;
      if (whyEl && allEl) {
        const whyRect = whyEl.getBoundingClientRect();
        const allRect = allEl.getBoundingClientRect();
        const nextLight = whyRect.top < vh * 0.45 && allRect.bottom > vh * 0.5;
        setIsLight((prev) => (prev === nextLight ? prev : nextLight));
      }

      let current: StorySection = "top";
      (["live", "why", "all"] as const).forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < vh * 0.5) {
          current = id;
        }
      });
      setActiveSection((prev) => (prev === current ? prev : current));
    };

    const scheduleTick = () => {
      if (!busy) {
        busy = true;
        rafId = window.requestAnimationFrame(applyMeasurements);
      }
    };

    scheduleTick();
    window.addEventListener("scroll", scheduleTick, { passive: true });
    window.addEventListener("resize", scheduleTick, { passive: true });

    return () => {
      window.removeEventListener("scroll", scheduleTick);
      window.removeEventListener("resize", scheduleTick);
      mql?.removeEventListener?.("change", handleMediaChange);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return {
    stackRef,
    pinRef,
    whyRef,
    allRef,
    isLight,
    activeSection,
    reducedMotion,
  };
}

/** IntersectionObserver hook toggling `.in` on `.sc-reveal` elements once when visible. */
export function useRevealObserver(triggerKey: unknown): void {
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".sc-reveal"));
    if (targets.length === 0) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => el.classList.add("in"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [triggerKey]);
}
