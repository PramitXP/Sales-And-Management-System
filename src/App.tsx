import { useState } from "react";
import { StoreContext, useStoreProvider } from "@/store/useStore";
import { Header } from "@/components/Header";
import { InventoryView } from "@/components/InventoryView";
import { BillingView, InvoiceModal } from "@/components/BillingView";
import { SalesHistoryView } from "@/components/SalesHistoryView";
import { SettingsView } from "@/components/SettingsView";
import type { Sale, ViewName } from "@/types";
import "./styles.css";

interface Toast {
  id: number;
  message: string;
  type: "success" | "error";
}

export default function App() {
  const store = useStoreProvider();
  const [view, setView] = useState<ViewName>("inventory");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  function pushToast(message: string, type: "success" | "error") {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }

  return (
    <StoreContext.Provider value={store}>
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-lime-50 to-emerald-50 text-green-900">
        <Header
          view={view}
          onNavigate={setView}
          cartCount={store.cartCount}
          cartTotal={store.cartTotal}
        />

        <main className="mx-auto max-w-7xl px-6 py-8">
          {!store.ready ? (
            <div className="flex items-center justify-center py-24 text-green-500">
              Loading local data...
            </div>
          ) : (
            <>
              {view === "inventory" && <InventoryView onToast={pushToast} />}
              {view === "billing" && (
                <BillingView onToast={pushToast} onSaleComplete={(sale) => setLastSale(sale)} />
              )}
              {view === "sales" && <SalesHistoryView />}
              {view === "settings" && <SettingsView onToast={pushToast} />}
            </>
          )}
        </main>

        {lastSale && <InvoiceModal sale={lastSale} onClose={() => setLastSale(null)} />}

        <div className="pointer-events-none fixed bottom-6 right-6 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={
                "pointer-events-auto min-w-64 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg " +
                (t.type === "success"
                  ? "bg-gradient-to-r from-green-400 to-lime-500 text-green-950"
                  : "bg-gradient-to-r from-rose-500 to-red-600 text-white")
              }
            >
              {t.message}
            </div>
          ))}
        </div>
      </div>
    </StoreContext.Provider>
  );
}