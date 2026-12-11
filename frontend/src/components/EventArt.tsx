import { useEffect, useRef, useState } from "react";

export interface EventArtProps {
  category: string;
  title?: string;
  imageSlug?: string;
  seed?: number;
  width?: number;
  height?: number;
  className?: string;
  ariaHidden?: boolean;
  availableImages?: string[];
  "data-grow"?: string;
}

type CanonicalKind =
  | "music"
  | "comedy"
  | "tech"
  | "theatre"
  | "sports"
  | "workshop"
  | "default";

const CATEGORY_DEFAULT_HUE: Record<CanonicalKind, number> = {
  music: 335,
  comedy: 28,
  tech: 205,
  theatre: 352,
  sports: 155,
  workshop: 265,
  default: 36,
};

function resolveKind(category: string): CanonicalKind {
  const key = category.trim().toLowerCase();
  if (key === "music" || key === "concert") return "music";
  if (key === "comedy") return "comedy";
  if (key === "tech" || key === "conference") return "tech";
  if (key === "theatre" || key === "theater") return "theatre";
  if (key === "sports" || key === "sport") return "sports";
  if (key === "workshop") return "workshop";
  return "default";
}

function hashSeed(input: string, baseSeed?: number): number {
  let hash = (baseSeed ?? 0) + 19;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 360;
  }
  return Math.abs(hash);
}

function createRng(seedValue: number): () => number {
  let s = Math.max(1, Math.floor(seedValue) + 7);
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  px: number,
  py: number,
  radius: number,
  color: string
) {
  const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawDot(ctx: CanvasRenderingContext2D, px: number, py: number, radius: number) {
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function paintEventArt(
  canvas: HTMLCanvasElement,
  category: string,
  seed?: number
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const unit = Math.min(w, h);
  const kind = resolveKind(category);
  const hue = seed !== undefined ? (CATEGORY_DEFAULT_HUE[kind] + seed * 23) % 360 : CATEGORY_DEFAULT_HUE[kind];
  const r = createRng(hue + (seed ?? 0));

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#050507";
  ctx.fillRect(0, 0, w, h);

  if (kind === "music") {
    drawGlow(ctx, w, h, w * 0.5, h * 0.5, w * 0.65, `hsl(${hue} 85% 38%)`);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 9; i += 1) {
      const origin = (w * (i + 0.5)) / 9;
      const end = origin + (r() - 0.5) * w * 0.8;
      const grad = ctx.createLinearGradient(origin, 0, end, h);
      grad.addColorStop(0, `hsla(${hue + r() * 70 - 35},100%,75%,0.5)`);
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(origin - 3, 0);
      ctx.lineTo(origin + 3, 0);
      ctx.lineTo(end + w * 0.05, h);
      ctx.lineTo(end - w * 0.05, h);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#08040a";
    for (let row = 0; row < 3; row += 1) {
      for (let i = 0; i < 24; i += 1) {
        const px = (i * w) / 22 + r() * 20 - 20;
        const py = h * (0.76 + row * 0.08) + r() * unit * 0.04;
        const rad = unit * (0.022 + row * 0.006);
        drawDot(ctx, px, py, rad);
        ctx.fillRect(px - rad * 1.5, py + rad, rad * 3, h);
        if (r() > 0.7) {
          ctx.lineWidth = rad * 0.6;
          ctx.strokeStyle = "#08040a";
          ctx.beginPath();
          ctx.moveTo(px, py + rad * 2);
          ctx.lineTo(px + rad * 2, py - rad * 3);
          ctx.stroke();
        }
      }
    }
    return;
  }

  if (kind === "comedy") {
    for (let y = 0; y < h; y += unit * 0.055) {
      for (let px = -((y / unit) * 18 % 2) * unit * 0.07; px < w; px += unit * 0.14) {
        ctx.fillStyle = `hsl(${hue} ${35 + r() * 20}% ${14 + r() * 9}%)`;
        ctx.fillRect(px + 2, y + 2, unit * 0.14 - 4, unit * 0.055 - 4);
      }
    }
    const grad = ctx.createRadialGradient(w / 2, h * 0.52, 0, w / 2, h * 0.52, unit * 0.75);
    grad.addColorStop(0, "#ffe9b055");
    grad.addColorStop(0.5, "transparent");
    grad.addColorStop(1, "#000f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#07070a";
    ctx.fillStyle = "#07070a";
    ctx.lineCap = "round";
    ctx.lineWidth = unit * 0.018;
    ctx.beginPath();
    ctx.moveTo(w / 2, h);
    ctx.lineTo(w / 2, h * 0.58);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(w / 2 - unit * 0.06, h * 0.4, unit * 0.12, unit * 0.2, unit * 0.06);
    ctx.fill();
    ctx.strokeStyle = "#ffe9b0aa";
    ctx.lineWidth = 2;
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w / 2 - unit * 0.055, h * 0.4 + i * unit * 0.032);
      ctx.lineTo(w / 2 + unit * 0.055, h * 0.4 + i * unit * 0.032);
      ctx.stroke();
    }
    return;
  }

  if (kind === "tech") {
    drawGlow(ctx, w, h, w / 2, h * 0.55, w * 0.55, `hsl(${hue} 90% 30%)`);
    ctx.strokeStyle = `hsla(${hue},100%,70%,0.45)`;
    ctx.lineWidth = 1.5;
    for (let i = -14; i <= 14; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * w * 0.012, h * 0.58);
      ctx.lineTo(w / 2 + i * w * 0.14, h);
      ctx.stroke();
    }
    for (let i = 0; i < 10; i += 1) {
      const y = h * (0.58 + (i / 10) ** 2 * 0.45);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.42, unit * 0.11 * i, unit * 0.04 * i, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawGlow(ctx, w, h, w / 2, h * 0.42, unit * 0.2, "#ffffffdd");
    ctx.fillStyle = "#bfe9ff";
    for (let i = 0; i < 60; i += 1) {
      drawDot(ctx, r() * w, r() * h * 0.6, r() * 2.5);
    }
    return;
  }

  if (kind === "theatre") {
    drawGlow(ctx, w, h, w / 2, h * 0.5, w * 0.5, `hsl(${hue} 60% 20%)`);
    for (const side of [0, 1]) {
      for (let i = 0; i < 7; i += 1) {
        const wd = w * 0.045;
        const px = side ? w - (i + 1) * wd : i * wd;
        const grad = ctx.createLinearGradient(px, 0, px + wd, 0);
        grad.addColorStop(0, `hsl(${hue} 80% 9%)`);
        grad.addColorStop(0.5, `hsl(${hue} 82% ${38 - i * 3}%)`);
        grad.addColorStop(1, `hsl(${hue} 80% 9%)`);
        ctx.fillStyle = grad;
        ctx.fillRect(px, 0, wd + 1, h * (0.92 - i * 0.012));
      }
    }
    ctx.fillStyle = "#fff3d022";
    ctx.beginPath();
    ctx.moveTo(w * 0.47, 0);
    ctx.lineTo(w * 0.53, 0);
    ctx.lineTo(w * 0.68, h * 0.84);
    ctx.lineTo(w * 0.32, h * 0.84);
    ctx.fill();
    ctx.fillStyle = "#fff0c8aa";
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.84, w * 0.18, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#08060a";
    drawDot(ctx, w / 2, h * 0.6, unit * 0.035);
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.62);
    ctx.lineTo(w / 2 + unit * 0.09, h * 0.84);
    ctx.lineTo(w / 2 - unit * 0.09, h * 0.84);
    ctx.fill();
    return;
  }

  if (kind === "sports") {
    drawGlow(ctx, w, h, w * 0.5, h * 0.3, w * 0.6, `hsl(${hue} 78% 28%)`);
    ctx.strokeStyle = `hsla(${hue}, 90%, 68%, 0.38)`;
    ctx.lineWidth = 2;
    for (let i = 1; i <= 5; i += 1) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.92, w * 0.14 * i, h * 0.09 * i, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    drawGlow(ctx, w, h, w * 0.25, h * 0.18, unit * 0.22, "#ffffffbb");
    drawGlow(ctx, w, h, w * 0.75, h * 0.18, unit * 0.22, "#ffffffbb");
    return;
  }

  if (kind === "workshop") {
    drawGlow(ctx, w, h, w * 0.5, h * 0.45, w * 0.58, `hsl(${hue} 70% 28%)`);
    ctx.strokeStyle = `hsla(${hue}, 85%, 72%, 0.25)`;
    ctx.lineWidth = 1;
    const step = unit * 0.12;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    drawGlow(ctx, w, h, w * 0.5, h * 0.42, unit * 0.35, "#ffb21e44");
    return;
  }

  // Fallback stage glow for unknown categories
  const fallbackHue = hashSeed(category, seed);
  drawGlow(ctx, w, h, w * 0.5, h * 0.48, w * 0.62, `hsl(${fallbackHue} 75% 32%)`);
  ctx.strokeStyle = `hsla(${fallbackHue}, 90%, 75%, 0.32)`;
  ctx.lineWidth = 1.5;
  for (let i = 1; i <= 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.55, unit * 0.18 * i, unit * 0.07 * i, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff99";
  for (let i = 0; i < 36; i += 1) {
    drawDot(ctx, r() * w, r() * h * 0.75, r() * 2 + 0.6);
  }
}

function getBuildAvailableImages(): string[] {
  return typeof __AVAILABLE_CATEGORY_IMAGES__ !== "undefined" ? __AVAILABLE_CATEGORY_IMAGES__ : [];
}

const TOPIC_IMAGE_RULES: ReadonlyArray<{ pattern: RegExp; slug: string }> = [
  { pattern: /\b(electronica|edm|dj|synth|sunset arena|club night|rave)\b/i, slug: "concert-edm" },
  { pattern: /\b(acoustic|symphony|unplugged|orchestra|arijit|sufi|classical)\b/i, slug: "concert-acoustic" },
  { pattern: /\b(genai|nlp|llm|neural|open[- ]source genai)\b/i, slug: "conference-genai" },
  { pattern: /\b(seminar|fireside|panel|talk|meetup|symposium|lecture)\b/i, slug: "conference-seminar" },
  { pattern: /\b(conclave|craftsmanship|keynote|summit|conference)\b/i, slug: "conference" },
  { pattern: /\b(hack ?night|hackathon|community craft|jam)\b/i, slug: "workshop-hack" },
  { pattern: /\b(bootcamp|workshop|fastapi|docker|pytorch|lab|training)\b/i, slug: "workshop" },
  { pattern: /\b(marathon|midnight run|half marathon|sprint|championship)\b/i, slug: "sports" },
  { pattern: /\b(play|theatre|drama|act|stage play|guild)\b/i, slug: "theatre" },
  { pattern: /\b(comedy|open mic|stand[- ]?up|laugh|improv)\b/i, slug: "comedy" },
];

const CATEGORY_IMAGE_ALIASES: Readonly<Record<string, string[]>> = {
  concert: ["concert", "concert-edm", "concert-acoustic"],
  music: ["music", "concert", "concert-edm", "concert-acoustic"],
  conference: ["conference", "conference-seminar", "conference-genai"],
  tech: ["tech", "conference", "conference-genai", "conference-seminar"],
  workshop: ["workshop", "workshop-hack"],
  sports: ["sports"],
  theatre: ["theatre"],
  comedy: ["comedy"],
};

function pushUniqueSlug(list: string[], slug: string | undefined) {
  const clean = slug?.trim().toLowerCase();
  if (clean && !list.includes(clean)) {
    list.push(clean);
  }
}

function getExplicitImageCandidates(title = "", imageSlug?: string): string[] {
  const explicit: string[] = [];
  pushUniqueSlug(explicit, imageSlug);
  if (title.trim()) {
    for (const rule of TOPIC_IMAGE_RULES) {
      if (rule.pattern.test(title)) {
        pushUniqueSlug(explicit, rule.slug);
      }
    }
  }
  return explicit;
}

function getCategoryImagePool(category: string): string[] {
  const normalizedCategory = category.trim().toLowerCase();
  const pool: string[] = [];
  if (normalizedCategory) {
    pushUniqueSlug(pool, normalizedCategory);
    for (const alias of CATEGORY_IMAGE_ALIASES[normalizedCategory] ?? []) {
      pushUniqueSlug(pool, alias);
    }
  }
  return pool;
}

/**
 * Resolves prioritized `/images/<slug>.jpg` stems matching explicit overrides & event titles first,
 * followed by category and alias candidates.
 */
export function resolveEventImageCandidates(
  category: string,
  title = "",
  imageSlug?: string
): string[] {
  const merged = [...getExplicitImageCandidates(title, imageSlug)];
  for (const slug of getCategoryImagePool(category)) {
    pushUniqueSlug(merged, slug);
  }
  return merged;
}

/**
 * Selects the single best available image slug for an event. Explicit topic/imageSlug matches win;
 * otherwise rotates available category variants by `seed` so same-category events diverge.
 */
export function selectEventImageSlug(
  category: string,
  title = "",
  seed = 0,
  availableImages?: string[],
  failedSlugs: string[] = [],
  imageSlug?: string
): string | undefined {
  const available = availableImages ?? getBuildAvailableImages();
  const isUsable = (slug: string) => available.includes(slug) && !failedSlugs.includes(slug);

  const explicit = getExplicitImageCandidates(title, imageSlug).find(isUsable);
  if (explicit) {
    return explicit;
  }

  const usablePool = getCategoryImagePool(category).filter(isUsable);
  if (usablePool.length === 0) {
    return undefined;
  }
  return usablePool[Math.abs(Math.trunc(seed)) % usablePool.length];
}

export function EventArt({
  category,
  title = "",
  imageSlug,
  seed = 0,
  width = 660,
  height = 440,
  className = "w-full h-full object-cover block",
  ariaHidden,
  availableImages,
  ...rest
}: EventArtProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failedSlugs, setFailedSlugs] = useState<string[]>([]);

  const selectedSlug = selectEventImageSlug(
    category,
    title,
    seed,
    availableImages,
    failedSlugs,
    imageSlug
  );
  const hasPhoto = Boolean(selectedSlug);

  useEffect(() => {
    setFailedSlugs([]);
  }, [category, title, imageSlug]);

  useEffect(() => {
    if (hasPhoto) return;
    if (canvasRef.current) {
      paintEventArt(canvasRef.current, category, seed);
    }
  }, [category, seed, hasPhoto]);

  if (hasPhoto && selectedSlug) {
    return (
      <img
        src={`/images/${selectedSlug}.jpg`}
        alt={ariaHidden ? "" : title || `${category} event`}
        aria-hidden={ariaHidden}
        onError={() =>
          setFailedSlugs((prev) => (prev.includes(selectedSlug) ? prev : [...prev, selectedSlug]))
        }
        className={className}
        {...rest}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      aria-hidden={ariaHidden ?? true}
      className={className}
      {...rest}
    />
  );
}
