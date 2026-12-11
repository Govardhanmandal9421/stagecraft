import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EventArt } from "../components/EventArt";
import { Button } from "../components/ui/Button";
import { useScrollProgress } from "../hooks/useScrollProgress";

function ScrollHarness() {
  const { stackRef, pinRef, whyRef, allRef, isLight, activeSection } = useScrollProgress();

  return (
    <div data-testid="scroll-root" data-light={String(isLight)} data-section={activeSection}>
      <div ref={stackRef} data-testid="stack" />
      <div ref={pinRef} data-testid="pin" style={{ height: "280px" }} />
      <div data-grow="" data-testid="grow-shot" />
      <div ref={whyRef} id="why" />
      <section ref={allRef} id="all" />
    </div>
  );
}

describe("Step 1: Theme and shared pieces", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Button variants matching prototype accent, quiet, danger, and disabled states", () => {
    const { rerender } = render(<Button>Find tickets</Button>);
    const primaryBtn = screen.getByRole("button", { name: "Find tickets" });
    expect(primaryBtn.className).toContain("bg-accent");
    expect(primaryBtn.className).toContain("min-h-[44px]");
    expect(primaryBtn).toBeEnabled();

    rerender(
      <Button variant="primary" size="nav">
        Book now
      </Button>
    );
    expect(screen.getByRole("button", { name: "Book now" }).className).toContain("min-h-[36px]");

    rerender(
      <Button variant="quiet" loading>
        Close
      </Button>
    );
    const loadingBtn = screen.getByRole("button", { name: /close/i });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn.className).toContain("bg-white/10");
  });

  it("renders EventArt canvas for known & unknown categories and prefers category jpg when available", () => {
    const mockCtx = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "round",
      globalCompositeOperation: "source-over",
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      ellipse: vi.fn(),
      roundRect: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );

    const { rerender, container } = render(
      <EventArt category="music" title="Monsoon Beats" seed={335} availableImages={[]} />
    );
    expect(container.querySelector("canvas")).toBeInTheDocument();
    expect(mockCtx.fillRect).toHaveBeenCalled();

    // Unknown category uses deterministic fallback drawing without crashing
    mockCtx.fillRect.mockClear();
    rerender(
      <EventArt category="culinary-fest" title="Street Food Fair" seed={17} availableImages={[]} />
    );
    expect(container.querySelector("canvas")).toBeInTheDocument();
    expect(mockCtx.fillRect).toHaveBeenCalled();

    // When public/images/<category>.jpg exists, renders <img> instead of <canvas>
    rerender(
      <EventArt
        category="concert"
        title="Monsoon Beats"
        seed={10}
        availableImages={["concert"]}
      />
    );
    const img = screen.getByRole("img", { name: "Monsoon Beats" });
    expect(img).toHaveAttribute("src", "/images/concert.jpg");

    // Falls back cleanly to canvas if image fails to load
    fireEvent.error(img);
    expect(container.querySelector("canvas")).toBeInTheDocument();
  });

  it("matches topic-specific photos from event titles before falling back to category jpg", () => {
    const { rerender } = render(
      <EventArt
        category="concert"
        title="IndiElectronica Sunset Arena"
        seed={109}
        availableImages={["concert", "concert-edm", "concert-acoustic"]}
      />
    );
    expect(screen.getByRole("img", { name: "IndiElectronica Sunset Arena" })).toHaveAttribute(
      "src",
      "/images/concert-edm.jpg"
    );

    rerender(
      <EventArt
        category="concert"
        title="Arijit & Symphony Unplugged Live"
        seed={104}
        availableImages={["concert", "concert-edm", "concert-acoustic"]}
      />
    );
    expect(screen.getByRole("img", { name: "Arijit & Symphony Unplugged Live" })).toHaveAttribute(
      "src",
      "/images/concert-acoustic.jpg"
    );

    rerender(
      <EventArt
        category="conference"
        title="Applied NLP & Open-Source GenAI Summit"
        seed={215}
        availableImages={["conference", "conference-genai"]}
      />
    );
    expect(
      screen.getByRole("img", { name: "Applied NLP & Open-Source GenAI Summit" })
    ).toHaveAttribute("src", "/images/conference-genai.jpg");

    rerender(
      <EventArt
        category="workshop"
        title="Open-Source Craft & Community Hack Night"
        seed={319}
        availableImages={["workshop", "workshop-hack"]}
      />
    );
    expect(
      screen.getByRole("img", { name: "Open-Source Craft & Community Hack Night" })
    ).toHaveAttribute("src", "/images/workshop-hack.jpg");

    rerender(
      <EventArt
        category="conference"
        title="Seminar"
        seed={3}
        availableImages={["conference", "conference-seminar", "conference-genai"]}
      />
    );
    expect(screen.getByRole("img", { name: "Seminar" })).toHaveAttribute(
      "src",
      "/images/conference-seminar.jpg"
    );

    rerender(
      <EventArt
        category="concert"
        title="Lights Down Reveal"
        imageSlug="lights-down"
        seed={1}
        availableImages={["concert-acoustic", "lights-down"]}
      />
    );
    expect(screen.getByRole("img", { name: "Lights Down Reveal" })).toHaveAttribute(
      "src",
      "/images/lights-down.jpg"
    );

    // Two generic same-category events without unique keywords rotate deterministically across the category pool
    rerender(
      <EventArt
        category="concert"
        title="Evening Showcase A"
        seed={0}
        availableImages={["concert-edm", "concert-acoustic"]}
      />
    );
    const srcA = screen.getByRole("img", { name: "Evening Showcase A" }).getAttribute("src");
    rerender(
      <EventArt
        category="concert"
        title="Evening Showcase B"
        seed={1}
        availableImages={["concert-edm", "concert-acoustic"]}
      />
    );
    const srcB = screen.getByRole("img", { name: "Evening Showcase B" }).getAttribute("src");
    expect(srcA).not.toBe(srcB);
  });

  it("schedules requestAnimationFrame on scroll, cleans up on unmount, and respects reduced motion", () => {
    const rafQueue: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const { unmount } = render(<ScrollHarness />);
    expect(rafSpy).toHaveBeenCalled();

    act(() => {
      const cb = rafQueue.shift();
      cb?.(16);
    });

    fireEvent.scroll(window);
    expect(rafSpy.mock.calls.length).toBeGreaterThanOrEqual(2);

    unmount();
    expect(removeSpy).toHaveBeenCalledWith("scroll", expect.any(Function));
    expect(cancelSpy).toHaveBeenCalled();
    rafQueue.length = 0;

    // Reduced motion locks static values without scroll-driven movement
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: true,
        media: "(prefers-reduced-motion: reduce)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })
    );
    render(<ScrollHarness />);
    act(() => {
      const cb = rafQueue.shift();
      cb?.(32);
    });
    expect(screen.getByTestId("pin").style.getPropertyValue("--a")).toBe("1");
    expect(screen.getByTestId("pin").style.getPropertyValue("--b")).toBe("1");
    expect(screen.getByTestId("grow-shot").style.getPropertyValue("--g")).toBe("1");
    vi.unstubAllGlobals();
  });
});
