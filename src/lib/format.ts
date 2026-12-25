export function formatNPR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `NPR ${safe.toFixed(2)}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Units and quantities
// ---------------------------------------------------------------------------

export interface UnitOption {
  value: string;
  label: string;
  /** true = only whole numbers (pcs, box...), false = up to 3 decimal places (m, kg...). */
  whole: boolean;
}

export const UNITS: UnitOption[] = [
  { value: "pcs", label: "Pieces (pcs)", whole: true },
  { value: "box", label: "Box", whole: true },
  { value: "packet", label: "Packet", whole: true },
  { value: "dozen", label: "Dozen", whole: true },
  { value: "pair", label: "Pair", whole: true },
  { value: "set", label: "Set", whole: true },
  { value: "m", label: "Meter (m)", whole: false },
  { value: "ft", label: "Foot (ft)", whole: false },
  { value: "yd", label: "Yard (yd)", whole: false },
  { value: "kg", label: "Kilogram (kg)", whole: false },
  { value: "g", label: "Gram (g)", whole: false },
  { value: "L", label: "Litre (L)", whole: false },
];

export const DEFAULT_UNIT = "pcs";

/** Older items have no unit; anything unknown is treated as pieces. */
export function normalizeUnit(unit?: string): string {
  return UNITS.some((u) => u.value === unit) ? (unit as string) : DEFAULT_UNIT;
}

export function isWholeUnit(unit?: string): boolean {
  const u = normalizeUnit(unit);
  return (UNITS.find((x) => x.value === u) ?? UNITS[0]).whole;
}

/** Quantities are kept to 3 decimals so values like 0.1 + 0.2 never show as 0.30000000000000004. */
export function roundQty(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Returns an error message, or null when the quantity is valid for the unit. */
export function qtyError(q: number, unit: string | undefined, allowZero = false): string | null {
  if (!Number.isFinite(q)) return "Enter a valid quantity.";
  if (q < 0) return "Quantity cannot be negative.";
  if (q === 0 && !allowZero) return "Quantity must be greater than 0.";
  if (isWholeUnit(unit)) {
    if (!Number.isInteger(q)) return `Quantity must be a whole number for ${normalizeUnit(unit)}.`;
  } else if (Math.abs(roundQty(q) - q) > 1e-9) {
    return "Quantity can have at most 3 decimal places.";
  }
  return null;
}

/** "12" for pieces, "2.5 m" for meters. Pass no unit to get just the number. */
export function formatQty(q: number, unit?: string): string {
  const n = roundQty(Number.isFinite(q) ? q : 0);
  const text = n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  const u = normalizeUnit(unit);
  return unit && u !== DEFAULT_UNIT ? `${text} ${u}` : text;
}

/** "NPR 120.00" for pieces, "NPR 120.00/m" for meters. */
export function formatPriceUnit(price: number, unit?: string): string {
  const u = normalizeUnit(unit);
  return u === DEFAULT_UNIT ? formatNPR(price) : `${formatNPR(price)}/${u}`;
}