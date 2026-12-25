import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AppData, CartLine, Item, Sale, SaleLine, Settings } from "@/types";
import { DEFAULT_DATA, loadData, saveData } from "@/lib/storage";
import { formatQty, normalizeUnit, qtyError, roundMoney, roundQty, uid } from "@/lib/format";

interface StoreValue {
  data: AppData;
  ready: boolean;
  cart: CartLine[];
  addItem: (item: Omit<Item, "id">) => { ok: boolean; error?: string };
  updateItem: (id: string, item: Omit<Item, "id">) => { ok: boolean; error?: string };
  deleteItem: (id: string) => void;
  addCategory: (name: string) => { ok: boolean; error?: string };
  removeCategory: (name: string) => void;
  updateSettings: (settings: Settings) => void;
  addToCart: (itemId: string, quantity: number) => { ok: boolean; error?: string };
  updateCartQuantity: (itemId: string, quantity: number) => { ok: boolean; error?: string };
  removeFromCart: (itemId: string) => void;
  clearCart: () => void;
  confirmSale: (customerName: string) => { ok: boolean; error?: string; sale?: Sale };
  deleteSale: (saleId: string) => { ok: boolean; error?: string; skippedItems?: number };
  cartCount: number;
  cartTotal: number;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export function useStoreProvider(): StoreValue {
  const [data, setData] = useState<AppData>(DEFAULT_DATA);
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);

  useEffect(() => {
    let mounted = true;
    loadData().then((loaded) => {
      if (mounted) {
        setData(loaded);
        setReady(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (ready) void saveData(data);
  }, [data, ready]);

  const validateItem = useCallback(
    (item: Omit<Item, "id">, excludeId?: string): string | null => {
      const name = item.name.trim();
      if (!name) return "Item name is required.";
      const duplicate = data.items.some(
        (i) => i.id !== excludeId && i.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) return "An item with this name already exists.";
      if (!item.category.trim()) return "Category is required.";
      if (!Number.isFinite(item.price) || item.price < 0) return "Price must be 0 or more.";
      const qErr = qtyError(item.stock, item.unit, true);
      if (qErr) return qErr;
      return null;
    },
    [data.items]
  );

  const addItem = useCallback(
    (item: Omit<Item, "id">) => {
      const error = validateItem(item);
      if (error) return { ok: false, error };
      const newItem: Item = {
        ...item,
        name: item.name.trim(),
        unit: normalizeUnit(item.unit),
        stock: roundQty(item.stock),
        id: uid("item"),
      };
      setData((d) => ({ ...d, items: [...d.items, newItem] }));
      return { ok: true };
    },
    [validateItem]
  );

  const updateItem = useCallback(
    (id: string, item: Omit<Item, "id">) => {
      const error = validateItem(item, id);
      if (error) return { ok: false, error };
      const unit = normalizeUnit(item.unit);
      setData((d) => ({
        ...d,
        items: d.items.map((i) =>
          i.id === id
            ? { ...item, name: item.name.trim(), unit, stock: roundQty(item.stock), id }
            : i
        ),
      }));
      setCart((c) =>
        c.map((line) =>
          line.itemId === id ? { ...line, name: item.name.trim(), price: item.price, unit } : line
        )
      );
      return { ok: true };
    },
    [validateItem]
  );

  const deleteItem = useCallback((id: string) => {
    setData((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }));
    setCart((c) => c.filter((line) => line.itemId !== id));
  }, []);

  const addCategory = useCallback(
    (name: string) => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: "Category name is required." };
      if (data.categories.some((c) => c.toLowerCase() === clean.toLowerCase()))
        return { ok: false, error: "Category already exists." };
      setData((d) => ({ ...d, categories: [...d.categories, clean] }));
      return { ok: true };
    },
    [data.categories]
  );

  const removeCategory = useCallback((name: string) => {
    setData((d) => ({ ...d, categories: d.categories.filter((c) => c !== name) }));
  }, []);

  const updateSettings = useCallback((settings: Settings) => {
    setData((d) => ({ ...d, settings }));
  }, []);

  const addToCart = useCallback(
    (itemId: string, quantity: number) => {
      const item = data.items.find((i) => i.id === itemId);
      if (!item) return { ok: false, error: "Item not found." };
      const unit = normalizeUnit(item.unit);
      const qErr = qtyError(quantity, unit);
      if (qErr) return { ok: false, error: qErr };
      const existing = cart.find((l) => l.itemId === itemId);
      const next = roundQty((existing ? existing.quantity : 0) + quantity);
      if (next > item.stock)
        return { ok: false, error: `Only ${formatQty(item.stock, unit)} in stock for ${item.name}.` };
      setCart((c) => {
        if (existing) {
          return c.map((l) => (l.itemId === itemId ? { ...l, quantity: next } : l));
        }
        return [...c, { itemId, name: item.name, price: item.price, unit, quantity: roundQty(quantity) }];
      });
      return { ok: true };
    },
    [data.items, cart]
  );

  const updateCartQuantity = useCallback(
    (itemId: string, quantity: number) => {
      const item = data.items.find((i) => i.id === itemId);
      if (!item) return { ok: false, error: "Item not found." };
      const unit = normalizeUnit(item.unit);
      const qErr = qtyError(quantity, unit);
      if (qErr) return { ok: false, error: qErr };
      const next = roundQty(quantity);
      if (next > item.stock)
        return { ok: false, error: `Only ${formatQty(item.stock, unit)} in stock for ${item.name}.` };
      setCart((c) => c.map((l) => (l.itemId === itemId ? { ...l, quantity: next } : l)));
      return { ok: true };
    },
    [data.items]
  );

  const removeFromCart = useCallback((itemId: string) => {
    setCart((c) => c.filter((l) => l.itemId !== itemId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const confirmSale = useCallback(
    (customerName: string) => {
      if (cart.length === 0) return { ok: false, error: "Cart is empty." };

      // Re-check every line against current stock before anything is deducted.
      const lines: SaleLine[] = [];
      for (const line of cart) {
        const item = data.items.find((i) => i.id === line.itemId);
        if (!item) return { ok: false, error: `${line.name} no longer exists.` };
        const unit = normalizeUnit(item.unit);
        const qErr = qtyError(line.quantity, unit);
        if (qErr) return { ok: false, error: `${item.name}: ${qErr}` };
        if (line.quantity > item.stock)
          return {
            ok: false,
            error: `Insufficient stock for ${item.name}. Only ${formatQty(item.stock, unit)} left.`,
          };
        lines.push({
          itemId: line.itemId,
          name: line.name,
          price: line.price,
          unit,
          quantity: line.quantity,
          lineTotal: roundMoney(line.price * line.quantity),
        });
      }

      const now = new Date();
      const grandTotal = roundMoney(lines.reduce((sum, l) => sum + l.lineTotal, 0));

      // Next bill number = highest existing number + 1, so numbers stay unique
      // even after a sale has been deleted.
      const highest = data.sales.reduce((max, s) => {
        const m = /-(\d+)$/.exec(s.billNumber);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);

      const sale: Sale = {
        id: uid("sale"),
        billNumber: `HS-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
          now.getDate()
        ).padStart(2, "0")}-${String(highest + 1).padStart(4, "0")}`,
        date: now.toISOString(),
        time: now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        customerName: customerName.trim() || "Walk-in Customer",
        lines,
        grandTotal,
      };
      setData((d) => ({
        ...d,
        items: d.items.map((item) => {
          const line = lines.find((l) => l.itemId === item.id);
          return line ? { ...item, stock: roundQty(item.stock - line.quantity) } : item;
        }),
        sales: [sale, ...d.sales],
      }));
      setCart([]);
      return { ok: true, sale };
    },
    [cart, data.items, data.sales]
  );

  // Removes a sale from history and returns its quantities to stock.
  // Items that have since been deleted from inventory cannot be restored; they are counted in skippedItems.
  const deleteSale = useCallback(
    (saleId: string) => {
      const sale = data.sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: "Sale not found." };
      const existingIds = new Set(data.items.map((i) => i.id));
      const skippedItems = sale.lines.filter((l) => !existingIds.has(l.itemId)).length;
      setData((d) => ({
        ...d,
        items: d.items.map((item) => {
          const back = roundQty(
            sale.lines.filter((l) => l.itemId === item.id).reduce((n, l) => n + l.quantity, 0)
          );
          return back > 0 ? { ...item, stock: roundQty(item.stock + back) } : item;
        }),
        sales: d.sales.filter((s) => s.id !== saleId),
      }));
      return { ok: true, skippedItems };
    },
    [data.items, data.sales]
  );

  const cartCount = useMemo(() => roundQty(cart.reduce((sum, l) => sum + l.quantity, 0)), [cart]);
  const cartTotal = useMemo(
    () => roundMoney(cart.reduce((sum, l) => sum + l.price * l.quantity, 0)),
    [cart]
  );

  return {
    data,
    ready,
    cart,
    addItem,
    updateItem,
    deleteItem,
    addCategory,
    removeCategory,
    updateSettings,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    confirmSale,
    deleteSale,
    cartCount,
    cartTotal,
  };
}

export { StoreContext };