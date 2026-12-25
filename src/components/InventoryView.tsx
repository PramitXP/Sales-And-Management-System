import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from "lucide-react";
import type { Item } from "@/types";
import { useStore } from "@/store/useStore";
import {
  UNITS,
  formatNPR,
  formatNumber,
  formatPriceUnit,
  formatQty,
  isWholeUnit,
  normalizeUnit,
} from "@/lib/format";

type InventoryPrintApi = {
  stationeryAPI?: {
    openInventoryReport?: (payload: unknown) => Promise<{ ok: boolean; error?: string }>;
  };
};

interface FormState {
  name: string;
  category: string;
  price: string;
  unit: string;
  stock: string;
  sku: string;
}

const EMPTY_FORM: FormState = { name: "", category: "", price: "", unit: "pcs", stock: "", sku: "" };

export function InventoryView({ onToast }: { onToast: (msg: string, type: "success" | "error") => void }) {
  const store = useStore();
  const { items, categories, settings } = store.data;

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [qtyById, setQtyById] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      const matchesSearch = !q || i.name.toLowerCase().includes(q);
      const matchesCat = filter === "all" || i.category === filter;
      return matchesSearch && matchesCat;
    });
  }, [items, search, filter]);

  const totalValue = useMemo(() => items.reduce((s, i) => s + i.price * i.stock, 0), [items]);
  const lowStock = useMemo(
    () => items.filter((i) => i.stock <= settings.lowStockThreshold),
    [items, settings.lowStockThreshold]
  );

  const formWhole = isWholeUnit(form.unit);

  function openAdd() {
    setForm({ ...EMPTY_FORM, category: categories[0] ?? "" });
    setEditingId(null);
    setShowForm(true);
  }

  function openEdit(item: Item) {
    setForm({
      name: item.name,
      category: item.category,
      price: String(item.price),
      unit: normalizeUnit(item.unit),
      stock: String(item.stock),
      sku: item.sku ?? "",
    });
    setEditingId(item.id);
    setShowForm(true);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      name: form.name,
      category: form.category,
      price: Number(form.price),
      unit: form.unit,
      stock: Number(form.stock),
      sku: form.sku.trim() || undefined,
    };
    if (form.price === "" || Number.isNaN(payload.price)) {
      onToast("Price must be a valid number.", "error");
      return;
    }
    if (form.stock.trim() === "" || Number.isNaN(payload.stock)) {
      onToast("Quantity must be a valid number.", "error");
      return;
    }
    const result = editingId ? store.updateItem(editingId, payload) : store.addItem(payload);
    if (!result.ok) {
      onToast(result.error ?? "Something went wrong.", "error");
      return;
    }
    onToast(editingId ? "Item updated successfully." : "Item added to inventory.", "success");
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function printList() {
    const api = (window as unknown as InventoryPrintApi).stationeryAPI;
    if (!api?.openInventoryReport) {
      onToast("Printing the list is only available in the desktop app.", "error");
      return;
    }
    const q = search.trim();
    const res = await api.openInventoryReport({
      label: filter === "all" && !q ? "All items" : "Filtered list",
      rangeText: [filter === "all" ? "All categories" : filter, q ? `search "${q}"` : ""]
        .filter(Boolean)
        .join(", "),
      panNumber: settings.panNumber,
      lowStockThreshold: settings.lowStockThreshold,
      generatedAt: new Date().toISOString(),
      items: filtered,
    });
    if (!res.ok) onToast(res.error ?? "Could not open the inventory list.", "error");
  }

  function handleDelete(item: Item) {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    store.deleteItem(item.id);
    onToast("Item deleted.", "success");
  }

  function quickAdd(item: Item) {
    const qty = Number(qtyById[item.id] ?? "1");
    if (!Number.isFinite(qty) || qty <= 0) {
      onToast("Enter a quantity greater than 0.", "error");
      return;
    }
    const result = store.addToCart(item.id, qty);
    if (!result.ok) {
      onToast(result.error ?? "Could not add item.", "error");
      return;
    }
    const unit = normalizeUnit(item.unit);
    onToast(
      `${unit === "pcs" ? qty : formatQty(qty, unit)} × ${item.name} added to cart.`,
      "success"
    );
    setQtyById((prev) => ({ ...prev, [item.id]: "1" }));
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<Package className="h-5 w-5" />} label="Total Items" value={formatNumber(items.length)} tone="green" />
        <StatCard icon={<Wallet className="h-5 w-5" />} label="Inventory Value" value={formatNPR(totalValue)} tone="lime" />
        <StatCard icon={<Boxes className="h-5 w-5" />} label="Categories" value={formatNumber(categories.length)} tone="emerald" />
        <StatCard icon={<AlertTriangle className="h-5 w-5" />} label="Low Stock" value={formatNumber(lowStock.length)} tone="rose" />
      </div>

      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-green-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items by name..."
              className="w-full rounded-lg border border-green-200 bg-green-50 py-2 pl-9 pr-3 text-sm text-green-900 outline-none transition-colors focus:border-green-500 focus:bg-white"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-lg border border-green-200 bg-white px-3 py-2 text-sm text-green-900 outline-none focus:border-green-500"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              onClick={printList}
              disabled={filtered.length === 0}
              title="Print the items shown below (name, quantity, price)"
              className="flex items-center gap-2 rounded-lg border border-green-200 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Printer className="h-4 w-4" /> Print List
            </button>
            <button
              onClick={openAdd}
              className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-4 py-2 text-sm font-semibold text-green-950 shadow-sm transition-all hover:from-green-500 hover:to-lime-500"
            >
              <Plus className="h-4 w-4" /> Add Item
            </button>
          </div>
        </div>

        {showForm && (
          <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border border-green-100 bg-gradient-to-br from-green-50 to-lime-50 p-5 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Name">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
                placeholder="Item name"
              />
            </Field>
            <Field label="Category">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Unit">
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
              >
                {UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={form.unit === "pcs" ? "Price (NPR)" : `Price (NPR / ${form.unit})`}>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
                placeholder="0.00"
              />
            </Field>
            <Field label={form.unit === "pcs" ? "Quantity" : `Quantity (${form.unit})`}>
              <input
                type="number"
                min="0"
                step={formWhole ? "1" : "any"}
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
                placeholder={formWhole ? "0" : "0.000"}
              />
            </Field>
            <Field label="SKU (optional)">
              <input
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
                placeholder="SKU-001"
              />
            </Field>
            <p className="text-xs text-green-500 sm:col-span-2 lg:col-span-6">
              {formWhole
                ? "This unit is counted in whole numbers."
                : "This unit can have decimals, up to 3 places (for example 2.5 or 0.75)."}
            </p>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-5 py-2 text-sm font-semibold text-green-950 shadow-sm transition-all hover:from-green-500 hover:to-lime-500"
              >
                {editingId ? "Save Changes" : "Add Item"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="rounded-lg border border-green-200 bg-white px-5 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 overflow-x-auto">
          {filtered.length === 0 ? (
            <EmptyState
              title={items.length === 0 ? "No items yet" : "No matching items"}
              message={
                items.length === 0
                  ? "Add your first item to start tracking inventory."
                  : "Try a different search term or category filter."
              }
            />
          ) : (
            <table className="w-full min-w-[56rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-green-100 text-left text-xs uppercase tracking-wide text-green-500">
                  <th className="px-3 py-3 font-semibold">Name</th>
                  <th className="px-3 py-3 font-semibold">Category</th>
                  <th className="px-3 py-3 font-semibold">SKU</th>
                  <th className="px-3 py-3 text-right font-semibold">Price</th>
                  <th className="px-3 py-3 text-right font-semibold">Quantity</th>
                  <th className="px-3 py-3 text-right font-semibold">Value</th>
                  <th className="px-3 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const unit = normalizeUnit(item.unit);
                  const whole = isWholeUnit(unit);
                  const low = item.stock <= settings.lowStockThreshold;
                  const outOfStock = item.stock <= 0;
                  return (
                    <tr key={item.id} className="border-b border-green-50 transition-colors hover:bg-green-50">
                      <td className="px-3 py-3 font-medium text-green-900">{item.name}</td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-lime-100 px-2.5 py-1 text-xs font-semibold text-lime-700">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-green-500">{item.sku || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-green-800">
                        {formatPriceUnit(item.price, unit)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span
                          className={
                            "whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold " +
                            (low ? "bg-rose-100 text-rose-700" : "bg-green-100 text-green-700")
                          }
                        >
                          {formatQty(item.stock, unit)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-green-800">
                        {formatNPR(item.price * item.stock)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min={whole ? "1" : "0.001"}
                            max={item.stock}
                            step={whole ? "1" : "any"}
                            value={qtyById[item.id] ?? "1"}
                            disabled={outOfStock}
                            onChange={(e) =>
                              setQtyById((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            onKeyDown={(e) => e.key === "Enter" && quickAdd(item)}
                            title={whole ? "Quantity" : `Quantity (${unit})`}
                            aria-label={`Quantity of ${item.name}`}
                            className="w-20 rounded-lg border border-green-200 bg-white px-2 py-1.5 text-center text-xs font-semibold text-green-900 outline-none focus:border-green-500 disabled:cursor-not-allowed disabled:opacity-40"
                          />
                          <button
                            onClick={() => quickAdd(item)}
                            disabled={outOfStock}
                            title={outOfStock ? "Out of stock" : "Add to cart"}
                            className="mr-1 flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-3 py-1.5 text-xs font-semibold text-green-950 shadow-sm transition-all hover:from-green-500 hover:to-lime-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ShoppingCart className="h-3.5 w-3.5" /> Cart
                          </button>
                          <button
                            onClick={() => openEdit(item)}
                            className="rounded-lg p-2 text-green-600 transition-colors hover:bg-green-100"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item)}
                            className="rounded-lg p-2 text-rose-600 transition-colors hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
        {label}
      </span>
      {children}
    </label>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "green" | "lime" | "emerald" | "rose";
}) {
  const tones: Record<string, string> = {
    green: "bg-gradient-to-br from-green-300 to-green-500 text-white",
    lime: "bg-gradient-to-br from-lime-300 to-lime-500 text-white",
    emerald: "bg-gradient-to-br from-emerald-300 to-emerald-500 text-white",
    rose: "bg-gradient-to-br from-rose-300 to-rose-500 text-white",
  };
  return (
    <div className="rounded-2xl border border-green-100 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className={"mb-3 flex h-10 w-10 items-center justify-center rounded-xl shadow-sm " + tones[tone]}>
        {icon}
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-green-400">{label}</p>
      <p className="mt-1 font-serif text-2xl font-bold text-green-900">{value}</p>
    </div>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-green-200 bg-gradient-to-br from-green-50 to-lime-50 px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-green-300 to-lime-400 text-white shadow-sm">
        <Package className="h-6 w-6" />
      </div>
      <p className="font-serif text-lg font-semibold text-green-800">{title}</p>
      <p className="max-w-sm text-sm text-green-500">{message}</p>
    </div>
  );
}
