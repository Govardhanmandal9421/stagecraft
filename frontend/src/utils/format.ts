export function formatCurrency(amount: number, freeLabel = true): string {
  if (amount === 0 && freeLabel) return "FREE";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatEventDate(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function isPastDate(isoString: string): boolean {
  return new Date(isoString).getTime() <= Date.now();
}

export function getCategoryTheme(category: string): {
  gradient: string;
  badge: string;
  bar: string;
} {
  switch (category.toLowerCase()) {
    case "concert":
      return {
        gradient: "from-rose-600 via-pink-600 to-orange-500",
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        bar: "bg-rose-500",
      };
    case "conference":
      return {
        gradient: "from-indigo-600 via-blue-600 to-cyan-500",
        badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
        bar: "bg-indigo-500",
      };
    case "sports":
      return {
        gradient: "from-emerald-600 via-teal-600 to-lime-500",
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        bar: "bg-emerald-500",
      };
    case "theatre":
      return {
        gradient: "from-amber-600 via-orange-600 to-rose-500",
        badge: "bg-amber-50 text-amber-700 border-amber-200",
        bar: "bg-amber-500",
      };
    default:
      return {
        gradient: "from-slate-800 via-violet-700 to-fuchsia-600",
        badge: "bg-violet-50 text-violet-700 border-violet-200",
        bar: "bg-violet-500",
      };
  }
}

/** Generate a deterministic 11x11 visual pass matrix from booking reference string. */
export function generatePassMatrix(reference: string): boolean[][] {
  const size = 11;
  let hash = 2166136261;
  for (let i = 0; i < reference.length; i += 1) {
    hash ^= reference.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const grid: boolean[][] = [];
  for (let r = 0; r < size; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c += 1) {
      const isCorner =
        (r < 3 && c < 3) ||
        (r < 3 && c >= size - 3) ||
        (r >= size - 3 && c < 3);
      if (isCorner) {
        const lr = r >= size - 3 ? r - (size - 3) : r;
        const lc = c >= size - 3 ? c - (size - 3) : c;
        row.push(lr !== 1 || lc !== 1);
      } else {
        const bit = ((hash >>> ((r * size + c) % 24)) ^ (r * 7 + c * 13)) & 1;
        row.push(bit === 1);
      }
    }
    grid.push(row);
  }
  return grid;
}
