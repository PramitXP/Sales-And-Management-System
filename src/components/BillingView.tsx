import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Minus, Plus, Printer, Receipt, Search, ShoppingCart, Trash2 } from "lucide-react";
import type { CartLine, Item, Sale } from "@/types";
import { useStore } from "@/store/useStore";
import {
  formatNPR,
  formatPriceUnit,
  formatQty,
  isWholeUnit,
  normalizeUnit,
  roundMoney,
  roundQty,
} from "@/lib/format";
import { EmptyState } from "@/components/InventoryView";

type StationeryPrintApi = {
  stationeryAPI?: {
    openPrintPreview?: (
      sale: Sale,
      settings: unknown
    ) => Promise<{ ok: boolean; error?: string }>;
  };
};

export function BillingView({
  onToast,
  onSaleComplete,
}: {
  onToast: (msg: string, type: "success" | "error") => void;
  onSaleComplete: (sale: Sale) => void;
}) {
  const store = useStore();
  const { items, categories } = store.data;
  const { cart } = store;

  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [customer, setCustomer] = useState("");

  const available = useMemo(
    () => items.filter((i) => i.stock > 0).sort((a, b) => a.name.localeCompare(b.name)),
    [items]
  );

  // Items in stock, narrowed by the chosen category and the typed search text.
  const matches = useMemo(() => {
    const q = selectedId ? "" : query.trim().toLowerCase();
    return available.filter(
      (i) =>
        (category === "all" || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q))
    );
  }, [available, category, query, selectedId]);

  const grandTotal = store.cartTotal;
  const selectedItem = items.find((i) => i.id === selectedId);
  const selectedUnit = normalizeUnit(selectedItem?.unit);
  const selectedWhole = isWholeUnit(selectedUnit);

  function pickItem(item: Item) {
    setSelectedId(item.id);
    setQuery(item.name);
    setOpen(false);
  }

  function changeCategory(next: string) {
    setCategory(next);
    // Clear the selection if the chosen item doesn't belong to the new category.
    const selected = items.find((i) => i.id === selectedId);
    if (selected && next !== "all" && selected.category !== next) {
      setSelectedId("");
      setQuery("");
    }
  }

  function addToCart() {
    if (!selectedId) {
      onToast("Select an item to add.", "error");
      return;
    }
    const qty = Number(quantity);
    const result = store.addToCart(selectedId, qty);
    if (!result.ok) {
      onToast(result.error ?? "Could not add item.", "error");
      return;
    }
    onToast("Item added to cart.", "success");
    setQuantity("1");
    setSelectedId("");
    setQuery("");
  }

  function confirm() {
    const result = store.confirmSale(customer);
    if (!result.ok || !result.sale) {
      onToast(result.error ?? "Could not complete sale.", "error");
      return;
    }
    onToast(`Bill ${result.sale.billNumber} generated successfully.`, "success");
    onSaleComplete(result.sale);
    setCustomer("");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
          <h2 className="font-serif text-xl font-bold text-green-900">Add to Cart</h2>
          <p className="mt-1 text-sm text-green-500">
            Choose a category, search for an item, and set the quantity. Items sold by length or weight accept decimals (e.g. 2.5).
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
                Category
              </span>
              <select
                value={category}
                onChange={(e) => changeCategory(e.target.value)}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <div className="relative block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
                Item
              </span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-green-400" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelectedId("");
                    setOpen(true);
                  }}
                  onFocus={() => setOpen(true)}
                  onBlur={() => setOpen(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (matches[0]) pickItem(matches[0]);
                    } else if (e.key === "Escape") {
                      setOpen(false);
                    }
                  }}
                  placeholder="Search or select an item"
                  autoComplete="off"
                  className="w-full rounded-lg border border-green-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-green-500"
                />
              </div>
              {open && (
                <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-green-200 bg-white py-1 shadow-lg">
                  {matches.length === 0 ? (
                    <li className="px-3 py-2 text-sm text-green-500">No matching items in stock.</li>
                  ) : (
                    matches.map((i) => (
                      <li key={i.id}>
                        <button
                          type="button"
                          // onMouseDown runs before the input's blur, so the click is not lost.
                          onMouseDown={(e) => {
                            e.preventDefault();
                            pickItem(i);
                          }}
                          className={
                            "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-green-50 " +
                            (i.id === selectedId ? "bg-green-50" : "")
                          }
                        >
                          <span className="font-medium text-green-900">{i.name}</span>
                          <span className="whitespace-nowrap text-xs text-green-500">
                            {formatPriceUnit(i.price, i.unit)} · {formatQty(i.stock, i.unit)} in stock
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
                {selectedItem && selectedUnit !== "pcs" ? `Quantity (${selectedUnit})` : "Quantity"}
              </span>
              <input
                type="number"
                min={selectedWhole ? "1" : "0.001"}
                step={selectedWhole ? "1" : "any"}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
              />
            </label>
          </div>
          <button
            onClick={addToCart}
            className="mt-4 flex items-center gap-2 rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-5 py-2.5 text-sm font-semibold text-green-950 shadow-sm transition-all hover:from-green-500 hover:to-lime-500"
          >
            <Plus className="h-4 w-4" /> Add to Cart
          </button>
        </div>

        <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-bold text-green-900">Cart</h2>
            {cart.length > 0 && (
              <button
                onClick={() => {
                  store.clearCart();
                  onToast("Cart cleared.", "success");
                }}
                className="text-sm font-medium text-rose-600 transition-colors hover:text-rose-700"
              >
                Clear cart
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Your cart is empty"
                message="Add items from the selector above to build a bill."
              />
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-green-100 text-left text-xs uppercase tracking-wide text-green-500">
                    <th className="px-3 py-3 font-semibold">Item</th>
                    <th className="px-3 py-3 text-right font-semibold">Price</th>
                    <th className="px-3 py-3 text-center font-semibold">Quantity</th>
                    <th className="px-3 py-3 text-right font-semibold">Line Total</th>
                    <th className="px-3 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((line) => (
                    <tr key={line.itemId} className="border-b border-green-50">
                      <td className="px-3 py-3 font-medium text-green-900">{line.name}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-green-700">{formatPriceUnit(line.price, line.unit)}</td>
                      <td className="px-3 py-3">
                        <CartQty line={line} onToast={onToast} />
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-green-900">
                        {formatNPR(roundMoney(line.price * line.quantity))}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          onClick={() => store.removeFromCart(line.itemId)}
                          className="rounded-lg p-2 text-rose-600 transition-colors hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-1">
        <div className="sticky top-28 rounded-2xl bg-gradient-to-br from-green-500 via-emerald-500 to-lime-500 p-6 text-white shadow-lg">
          <div className="flex items-center gap-2 text-green-50">
            <Receipt className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wide">Bill Summary</span>
          </div>
          <p className="mt-4 font-serif text-3xl font-bold text-white">{formatNPR(grandTotal)}</p>
          <p className="text-sm text-green-50">
            {cart.length} item{cart.length === 1 ? "" : "s"} in cart
          </p>

          <label className="mt-6 block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-50">
              Customer Name
            </span>
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Walk-in Customer"
              className="w-full rounded-lg border border-white/40 bg-white/20 px-3 py-2 text-sm text-white placeholder:text-green-100 outline-none focus:border-white/70"
            />
          </label>

          <button
            onClick={confirm}
            disabled={cart.length === 0}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-bold text-green-700 shadow-sm transition-colors hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" /> Confirm &amp; Generate Bill
          </button>
          <p className="mt-3 text-xs text-green-50">
            Stock is deducted only after confirmation and re-checked for sufficiency.
          </p>
        </div>
      </div>
    </div>
  );
}

function CartQty({
  line,
  onToast,
}: {
  line: CartLine;
  onToast: (msg: string, type: "success" | "error") => void;
}) {
  const store = useStore();
  const whole = isWholeUnit(line.unit);
  const unit = normalizeUnit(line.unit);
  const step = whole ? 1 : 0.5;
  const [draft, setDraft] = useState(String(line.quantity));

  useEffect(() => {
    setDraft(String(line.quantity));
  }, [line.quantity]);

  function apply(next: number) {
    if (next <= 0) {
      store.removeFromCart(line.itemId);
      return;
    }
    const r = store.updateCartQuantity(line.itemId, roundQty(next));
    if (!r.ok) {
      onToast(r.error ?? "Invalid quantity.", "error");
      setDraft(String(line.quantity));
    }
  }

  function commit() {
    const n = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(n)) {
      setDraft(String(line.quantity));
      return;
    }
    if (n !== line.quantity) apply(n);
  }

  return (
    <div className="flex items-center justify-center gap-1">
      <button
        type="button"
        onClick={() => apply(line.quantity - step)}
        className="rounded-md border border-green-200 p-1 text-green-600 transition-colors hover:bg-green-100"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        min="0"
        step={whole ? "1" : "any"}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        aria-label={`Quantity of ${line.name}`}
        className="w-20 rounded-md border border-green-200 px-2 py-1 text-center font-semibold text-green-900 outline-none focus:border-green-500"
      />
      {unit !== "pcs" && <span className="w-8 text-xs text-green-500">{unit}</span>}
      <button
        type="button"
        onClick={() => apply(line.quantity + step)}
        className="rounded-md border border-green-200 p-1 text-green-600 transition-colors hover:bg-green-100"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function InvoiceModal({
  sale,
  onClose,
  onToast,
}: {
  sale: Sale;
  onClose: () => void;
  onToast?: (msg: string, type: "success" | "error") => void;
}) {
  const { settings } = useStore().data;
  const [printing, setPrinting] = useState(false);

  const target =
    typeof document !== "undefined"
      ? document.getElementById("print-root") ?? document.body
      : null;

  async function handlePrint() {
    if (printing) return;
    setPrinting(true);
    try {
      const api = (window as unknown as StationeryPrintApi).stationeryAPI;
      if (api?.openPrintPreview) {
        const res = await api.openPrintPreview(sale, settings);
        if (res.ok) return;
        onToast?.(res.error ?? "Could not open print preview.", "error");
      }
      window.print();
    } finally {
      setPrinting(false);
    }
  }

  const content = (
    <div className="invoice-print-overlay fixed inset-0 z-50 flex items-center justify-center bg-green-900/60 p-4">
      <div className="invoice-print-sheet max-h-full w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-8 shadow-xl print:max-h-none print:overflow-visible print:shadow-none">
        <div className="flex items-start justify-between border-b border-green-100 pb-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-green-900">Himanshu Stationery</h2>
            <p className="text-sm text-green-500">Sales Invoice</p>
            {settings.panNumber && (
              <p className="mt-1 text-sm font-semibold text-green-800">PAN: {settings.panNumber}</p>
            )}
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-green-900">{sale.billNumber}</p>
            <p className="text-green-500">
              {new Date(sale.date).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </p>
            <p className="text-green-500">{sale.time}</p>
          </div>
        </div>

        <div className="mt-4 text-sm">
          <p className="text-green-500">Billed To</p>
          <p className="font-semibold text-green-900">{sale.customerName}</p>
        </div>

        <table className="mt-4 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-green-100 text-left text-xs uppercase tracking-wide text-green-500">
              <th className="py-2 font-semibold">Item</th>
              <th className="py-2 text-right font-semibold">Price</th>
              <th className="py-2 text-right font-semibold">Qty</th>
              <th className="py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {sale.lines.map((l) => (
              <tr key={l.itemId} className="border-b border-green-50">
                <td className="py-2 text-green-900">{l.name}</td>
                <td className="whitespace-nowrap py-2 text-right text-green-700">{formatPriceUnit(l.price, l.unit)}</td>
                <td className="whitespace-nowrap py-2 text-right text-green-700">{formatQty(l.quantity, l.unit)}</td>
                <td className="py-2 text-right font-semibold text-green-900">
                  {formatNPR(l.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-between border-t-2 border-green-500 pt-4">
          <span className="font-serif text-lg font-bold text-green-900">Grand Total</span>
          <span className="font-serif text-lg font-bold text-green-700">
            {formatNPR(sale.grandTotal)}
          </span>
        </div>

        <p className="mt-4 text-center text-xs text-green-400">
          Thank you for shopping with Himanshu Stationery.
        </p>

        <div className="mt-6 flex justify-end gap-2 print:hidden">
          <button
            type="button"
            disabled={printing}
            onClick={handlePrint}
            className="flex items-center gap-2 rounded-lg border border-green-200 px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-50 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> {printing ? "Opening..." : "Print"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-4 py-2 text-sm font-semibold text-green-950 transition-all hover:from-green-500 hover:to-lime-500"
          >
            <ShoppingCart className="h-4 w-4" /> Done
          </button>
        </div>
      </div>
    </div>
  );

  return target ? createPortal(content, target) : content;
}