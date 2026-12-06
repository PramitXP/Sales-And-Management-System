import { ShoppingCart, Store } from "lucide-react";
import type { ViewName } from "@/types";
import { formatNPR } from "@/lib/format";

interface HeaderProps {
  view: ViewName;
  onNavigate: (view: ViewName) => void;
  cartCount: number;
  cartTotal: number;
}

const NAV: { id: ViewName; label: string }[] = [
  { id: "inventory", label: "Inventory" },
  { id: "billing", label: "Billing" },
  { id: "sales", label: "Sales History" },
  { id: "settings", label: "Settings" },
];

export function Header({ view, onNavigate, cartCount, cartTotal }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-gradient-to-r from-green-400 via-emerald-400 to-lime-400 text-green-950 shadow-lg">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/40 text-green-800 shadow-sm backdrop-blur">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-bold leading-tight text-green-950">
              Himanshu Stationery
            </h1>
            <p className="text-xs text-green-800">Sales &amp; Inventory Management</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => onNavigate(n.id)}
              className={
                "rounded-lg px-4 py-2 text-sm font-semibold transition-colors " +
                (view === n.id
                  ? "bg-white text-green-700 shadow-sm"
                  : "text-green-900 hover:bg-white/40 hover:text-green-950")
              }
            >
              {n.label}
            </button>
          ))}
        </nav>

        <button
          onClick={() => onNavigate("billing")}
          className="flex items-center gap-3 rounded-xl border border-white/50 bg-white/30 px-4 py-2 text-left backdrop-blur transition-colors hover:bg-white/50"
        >
          <div className="relative">
            <ShoppingCart className="h-5 w-5 text-green-900" />
            {cartCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-green-700 px-1 text-xs font-bold text-white">
                {cartCount}
              </span>
            )}
          </div>
          <div className="leading-tight">
            <p className="text-xs text-green-800">Cart</p>
            <p className="text-sm font-semibold text-green-950">{formatNPR(cartTotal)}</p>
          </div>
        </button>
      </div>
    </header>
  );
}