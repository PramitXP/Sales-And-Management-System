import { useMemo, useState } from "react";
import { CalendarDays, ChevronRight, Printer, Receipt, Search, Trash2 } from "lucide-react";
import type { Sale } from "@/types";
import { useStore } from "@/store/useStore";
import { formatDate, formatNPR, formatQty, roundQty } from "@/lib/format";
import { EmptyState } from "@/components/InventoryView";
import { InvoiceModal } from "@/components/BillingView";

// First day of the week: 0 = Sunday (common in Nepal), 1 = Monday. Change this one number if you prefer.
const WEEK_START = 0;

const pad = (n: number) => String(n).padStart(2, "0");

// YYYY-MM-DD of a sale's date in the computer's local time (matches <input type="date">).
function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function weekStartDay(day: string): string {
  const d = parseDay(day);
  d.setDate(d.getDate() - ((d.getDay() - WEEK_START + 7) % 7));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type Period = "daily" | "weekly" | "monthly" | "yearly";

const PERIODS: { id: Period; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
];

function periodKey(period: Period, day: string): string {
  if (period === "daily") return day;
  if (period === "weekly") return weekStartDay(day);
  if (period === "monthly") return day.slice(0, 7);
  return day.slice(0, 4);
}

const shortDate = (day: string) =>
  parseDay(day).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

function periodLabel(period: Period, key: string): string {
  if (period === "daily") return shortDate(key);
  if (period === "weekly") {
    const start = parseDay(key);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const endKey = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
    return `${shortDate(key)} – ${shortDate(endKey)}`;
  }
  if (period === "monthly") {
    return parseDay(`${key}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  }
  return key;
}

type StatementApi = {
  stationeryAPI?: {
    openStatement?: (payload: unknown) => Promise<{ ok: boolean; error?: string }>;
  };
};

// Total quantity on a sale (units may be mixed, so this is a rough count).
const qtyOf = (sale: Sale) => roundQty(sale.lines.reduce((n, l) => n + l.quantity, 0));

interface Totals {
  revenue: number;
  bills: number;
  items: number;
}

export function SalesHistoryView({
  onToast,
}: {
  onToast?: (msg: string, type: "success" | "error") => void;
}) {
  const store = useStore();
  const { sales } = store.data;
  const [selected, setSelected] = useState<Sale | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [billQuery, setBillQuery] = useState("");
  const [period, setPeriod] = useState<Period>("daily");

  const invalidRange = Boolean(from && to && from > to);

  const filtered = useMemo(() => {
    if (invalidRange) return [];
    const q = billQuery.trim().toLowerCase();
    return sales.filter((s) => {
      if (q && !s.billNumber.toLowerCase().includes(q)) return false;
      const day = localDay(s.date);
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
  }, [sales, from, to, billQuery, invalidRange]);

  const filtering = Boolean(from || to || billQuery.trim());

  async function printStatement(label: string, rangeText: string, list: Sale[]) {
    const api = (window as unknown as StatementApi).stationeryAPI;
    if (!api?.openStatement) {
      onToast?.("Statement printing is only available in the desktop app.", "error");
      return;
    }
    const res = await api.openStatement({
      label,
      rangeText,
      panNumber: store.data.settings.panNumber,
      generatedAt: new Date().toISOString(),
      sales: list,
    });
    if (!res.ok) onToast?.(res.error ?? "Could not open the statement.", "error");
  }

  function printPeriod(key: string) {
    const list = sales.filter((s) => periodKey(period, localDay(s.date)) === key);
    const label = PERIODS.find((p) => p.id === period)?.label ?? "";
    void printStatement(`${label} statement`, periodLabel(period, key), list);
  }

  function printFiltered() {
    const rangeText =
      from || to
        ? `${from ? shortDate(from) : "Beginning"} – ${to ? shortDate(to) : "Today"}`
        : "All sales";
    void printStatement(billQuery.trim() ? `Search: ${billQuery.trim()}` : "Custom statement", rangeText, filtered);
  }
  const totalRevenue = filtered.reduce((s, sale) => s + sale.grandTotal, 0);
  const itemsSold = roundQty(filtered.reduce((s, sale) => s + qtyOf(sale), 0));

  // Revenue grouped by day / week / month / year, built from all saved sales.
  const grouped = useMemo(() => {
    const result = {} as Record<Period, Map<string, Totals>>;
    for (const p of PERIODS) {
      const map = new Map<string, Totals>();
      for (const sale of sales) {
        const key = periodKey(p.id, localDay(sale.date));
        const t = map.get(key) ?? { revenue: 0, bills: 0, items: 0 };
        t.revenue += sale.grandTotal;
        t.bills += 1;
        t.items = roundQty(t.items + qtyOf(sale));
        map.set(key, t);
      }
      result[p.id] = map;
    }
    return result;
  }, [sales]);

  const todayKey = localDay(new Date().toISOString());
  const empty: Totals = { revenue: 0, bills: 0, items: 0 };
  const current = {
    daily: grouped.daily.get(periodKey("daily", todayKey)) ?? empty,
    weekly: grouped.weekly.get(periodKey("weekly", todayKey)) ?? empty,
    monthly: grouped.monthly.get(periodKey("monthly", todayKey)) ?? empty,
    yearly: grouped.yearly.get(periodKey("yearly", todayKey)) ?? empty,
  };

  const rows = useMemo(
    () => [...grouped[period].entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)),
    [grouped, period]
  );
  const maxRevenue = rows.reduce((m, [, t]) => Math.max(m, t.revenue), 0);

  function handleDelete(sale: Sale) {
    const summary = sale.lines.map((l) => `${formatQty(l.quantity, l.unit)} × ${l.name}`).join("\n");
    const ok = window.confirm(
      `Delete bill ${sale.billNumber}?\n\n${summary}\n\nThese will be returned to stock. This cannot be undone.`
    );
    if (!ok) return;
    const result = store.deleteSale(sale.id);
    if (!result.ok) {
      onToast?.(result.error ?? "Could not delete sale.", "error");
      return;
    }
    if (selected?.id === sale.id) setSelected(null);
    onToast?.(
      result.skippedItems
        ? `Bill ${sale.billNumber} deleted. ${result.skippedItems} item(s) no longer exist in inventory, so their stock was not restored.`
        : `Bill ${sale.billNumber} deleted and stock restored.`,
      "success"
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-gradient-to-br from-green-400 to-emerald-500 p-5 text-white shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-green-50">Total Sales</p>
          <p className="mt-1 font-serif text-2xl font-bold text-white">{filtered.length}</p>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-lime-400 to-green-500 p-5 text-white shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-lime-50">Total Revenue</p>
          <p className="mt-1 font-serif text-2xl font-bold text-white">{formatNPR(totalRevenue)}</p>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 p-5 text-white shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-50">Items Sold</p>
          <p className="mt-1 font-serif text-2xl font-bold text-white">{formatQty(itemsSold)}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
        <h2 className="font-serif text-xl font-bold text-green-900">Revenue</h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["Today", current.daily],
              ["This Week", current.weekly],
              ["This Month", current.monthly],
              ["This Year", current.yearly],
            ] as [string, Totals][]
          ).map(([label, t]) => (
            <div
              key={label}
              className="rounded-xl border border-green-100 bg-gradient-to-br from-green-50 to-lime-50 p-4"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-green-500">{label}</p>
              <p className="mt-1 font-serif text-xl font-bold text-green-900">{formatNPR(t.revenue)}</p>
              <p className="text-xs text-green-500">
                {t.bills} bill{t.bills === 1 ? "" : "s"} · {formatQty(t.items)} sold
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={
                "rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors " +
                (period === p.id
                  ? "bg-gradient-to-r from-green-400 to-lime-400 text-green-950 shadow-sm"
                  : "border border-green-200 bg-white text-green-700 hover:bg-green-50")
              }
            >
              {p.label}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No revenue yet"
              message="Revenue will appear here as soon as you complete your first bill."
            />
          </div>
        ) : (
          <div className="mt-4 max-h-96 overflow-auto rounded-xl border border-green-100">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead className="sticky top-0 bg-green-50">
                <tr className="text-left text-xs uppercase tracking-wide text-green-500">
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 text-right font-semibold">Bills</th>
                  <th className="px-4 py-3 text-right font-semibold">Items</th>
                  <th className="px-4 py-3 text-right font-semibold">Revenue</th>
                  <th className="px-4 py-3 text-right font-semibold">Statement</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([key, t]) => (
                  <tr key={key} className="border-t border-green-50 hover:bg-green-50">
                    <td className="px-4 py-3 font-medium text-green-900">{periodLabel(period, key)}</td>
                    <td className="px-4 py-3 text-right text-green-700">{t.bills}</td>
                    <td className="px-4 py-3 text-right text-green-700">{formatQty(t.items)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-semibold text-green-900">{formatNPR(t.revenue)}</span>
                      <div className="ml-auto mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-green-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-green-400 to-lime-400"
                          style={{ width: `${maxRevenue ? (t.revenue / maxRevenue) * 100 : 0}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => printPeriod(key)}
                        title="Print statement for this period"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-white px-3 py-1.5 text-xs font-semibold text-green-700 transition-colors hover:bg-green-100"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
        <h2 className="font-serif text-xl font-bold text-green-900">Sales History</h2>
        <p className="mt-1 text-sm text-green-500">
          Click a sale to view its full invoice. Search by bill number or filter by date.
        </p>

        <div className="mt-4 space-y-3 rounded-xl border border-green-100 bg-gradient-to-r from-green-50 to-lime-50 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-green-400" />
            <input
              value={billQuery}
              onChange={(e) => setBillQuery(e.target.value)}
              placeholder="Search by bill number, e.g. HS-20261205-0007 or 0007"
              className="w-full rounded-lg border border-green-200 bg-white py-2 pl-9 pr-3 text-sm text-green-900 outline-none focus:border-green-500"
            />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <CalendarDays className="mb-2 h-5 w-5 text-green-500" />
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
                From
              </span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-lg border border-green-200 bg-white px-3 py-2 text-sm text-green-900 outline-none focus:border-green-500"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
                To
              </span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-lg border border-green-200 bg-white px-3 py-2 text-sm text-green-900 outline-none focus:border-green-500"
              />
            </label>
            <button
              onClick={() => {
                const today = localDay(new Date().toISOString());
                setFrom(today);
                setTo(today);
              }}
              className="rounded-lg border border-green-200 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
            >
              Today
            </button>
            {filtering && (
              <button
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setBillQuery("");
                }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50"
              >
                Clear filters
              </button>
            )}
            <button
              onClick={printFiltered}
              disabled={filtered.length === 0}
              title="Print a statement of the sales shown below"
              className="flex items-center gap-1.5 rounded-lg border border-green-200 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Printer className="h-4 w-4" /> Print statement
            </button>
            <p className="mb-2 ml-auto text-xs text-green-500">
              Showing {filtered.length} of {sales.length} sale{sales.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        {invalidRange && (
          <p className="mt-2 text-sm text-rose-600">The "From" date must be on or before the "To" date.</p>
        )}

        {filtered.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={sales.length === 0 ? "No sales recorded" : "No matching sales"}
              message={
                sales.length === 0
                  ? "Completed bills will appear here with full invoice details."
                  : "Check the bill number or try a different date range."
              }
            />
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {filtered.map((sale) => (
              <div
                key={sale.id}
                className="flex items-center gap-2 rounded-xl border border-green-100 bg-gradient-to-r from-green-50 to-lime-50 pr-3 transition-all hover:border-green-300 hover:from-green-100 hover:to-lime-100"
              >
                <button
                  onClick={() => setSelected(sale)}
                  className="flex flex-1 items-center justify-between px-4 py-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-green-400 to-lime-500 text-white shadow-sm">
                      <Receipt className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-green-900">{sale.billNumber}</p>
                      <p className="text-xs text-green-500">
                        {sale.customerName} · {formatDate(sale.date)} · {sale.time}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-semibold text-green-700">{formatNPR(sale.grandTotal)}</p>
                      <p className="text-xs text-green-500">
                        {sale.lines.length} line{sale.lines.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-green-400" />
                  </div>
                </button>
                <button
                  onClick={() => handleDelete(sale)}
                  title="Delete this sale and restore stock"
                  aria-label={`Delete bill ${sale.billNumber}`}
                  className="rounded-lg p-2 text-rose-600 transition-colors hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && <InvoiceModal sale={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}