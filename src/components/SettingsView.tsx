import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Download,
  FolderOpen,
  Plus,
  Store,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import { useStore } from "@/store/useStore";
import { exportBackup, getDataLocation, importBackup } from "@/lib/storage";

export function SettingsView({
  onToast,
}: {
  onToast: (msg: string, type: "success" | "error") => void;
}) {
  const store = useStore();
  const { categories, settings, items } = store.data;

  const [threshold, setThreshold] = useState(String(settings.lowStockThreshold));
  const [pan, setPan] = useState(settings.panNumber ?? "");
  const [newCategory, setNewCategory] = useState("");
  const [location, setLocation] = useState("");

  useEffect(() => {
    getDataLocation().then(setLocation);
  }, []);

  // The saved settings load a moment after the app opens, so refresh the PAN box when they arrive.
  useEffect(() => {
    setPan(settings.panNumber ?? "");
  }, [settings.panNumber]);

  function saveThreshold() {
    const value = Number(threshold);
    if (!Number.isInteger(value) || value < 0) {
      onToast("Low-stock threshold must be a whole number of 0 or more.", "error");
      return;
    }
    store.updateSettings({ ...settings, lowStockThreshold: value });
    onToast("Low-stock threshold updated.", "success");
  }

  function savePan() {
    const clean = pan.trim();
    if (clean && !/^\d{9}$/.test(clean)) {
      onToast("PAN must be exactly 9 digits (or leave it empty to remove it).", "error");
      return;
    }
    store.updateSettings({ ...settings, panNumber: clean || undefined });
    onToast(clean ? "PAN number saved." : "PAN number removed from invoices.", "success");
  }

  function addCategory() {
    const result = store.addCategory(newCategory);
    if (!result.ok) {
      onToast(result.error ?? "Could not add category.", "error");
      return;
    }
    onToast("Category added.", "success");
    setNewCategory("");
  }

  function removeCategory(name: string) {
    const inUse = items.some((i) => i.category === name);
    if (inUse) {
      onToast("Cannot remove a category that is used by items.", "error");
      return;
    }
    store.removeCategory(name);
    onToast("Category removed.", "success");
  }

  async function handleExport() {
    const r = await exportBackup();
    if (r.ok) onToast(`Backup saved to ${r.path}`, "success");
    else if (!r.canceled) onToast(r.error ?? "Backup failed.", "error");
  }

  async function handleImport() {
    if (!window.confirm("Restoring a backup replaces ALL current data. Continue?")) return;
    const r = await importBackup();
    if (r.ok) {
      window.location.reload(); // reloads everything from the restored file
    } else if (!r.canceled) {
      onToast(r.error ?? "Restore failed.", "error");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-lime-300 to-lime-500 text-white shadow-sm">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-bold text-green-900">Low-Stock Alerts</h2>
            <p className="text-sm text-green-500">Items at or below this level are flagged.</p>
          </div>
        </div>
        <div className="mt-5 flex items-end gap-3">
          <label className="block flex-1">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
              Threshold
            </span>
            <input
              type="number"
              min="0"
              step="1"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
            />
          </label>
          <button
            onClick={saveThreshold}
            className="rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-5 py-2 text-sm font-semibold text-green-950 shadow-sm transition-all hover:from-green-500 hover:to-lime-500"
          >
            Save
          </button>
        </div>
        <p className="mt-3 text-xs text-green-400">Default threshold is 5.</p>
      </div>

      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-green-400 to-lime-500 text-white shadow-sm">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-bold text-green-900">Shop Details</h2>
            <p className="text-sm text-green-500">Printed on every invoice.</p>
          </div>
        </div>
        <div className="mt-5 flex items-end gap-3">
          <label className="block flex-1">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
              PAN Number
            </span>
            <input
              value={pan}
              onChange={(e) => setPan(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && savePan()}
              inputMode="numeric"
              maxLength={9}
              placeholder="9-digit PAN"
              className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
            />
          </label>
          <button
            onClick={savePan}
            className="rounded-lg bg-gradient-to-r from-green-400 to-lime-400 px-5 py-2 text-sm font-semibold text-green-950 shadow-sm transition-all hover:from-green-500 hover:to-lime-500"
          >
            Save
          </button>
        </div>
        <p className="mt-3 text-xs text-green-400">Leave empty to hide the PAN line on invoices.</p>
      </div>

      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm lg:col-span-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-green-400 to-emerald-500 text-white shadow-sm">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-bold text-green-900">Categories</h2>
            <p className="text-sm text-green-500">Manage the categories used for inventory.</p>
          </div>
        </div>
        <div className="mt-5 flex items-end gap-3">
          <label className="block flex-1">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-green-500">
              New Category
            </span>
            <input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCategory()}
              placeholder="e.g. Geometry Boxes"
              className="w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500"
            />
          </label>
          <button
            onClick={addCategory}
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-green-400 to-emerald-500 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:from-green-500 hover:to-emerald-600"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.length === 0 ? (
            <p className="text-sm text-green-400">No categories yet.</p>
          ) : (
            categories.map((c) => (
              <span
                key={c}
                className="flex items-center gap-2 rounded-full bg-gradient-to-r from-green-100 to-lime-100 px-3 py-1.5 text-sm font-semibold text-green-700"
              >
                {c}
                <button
                  onClick={() => removeCategory(c)}
                  className="text-green-500 transition-colors hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm lg:col-span-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-green-400 to-lime-500 text-white shadow-sm">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-bold text-green-900">Local Data Storage</h2>
            <p className="text-sm text-green-500">
              All data is stored offline on this computer. No internet connection is used.
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-green-100 bg-gradient-to-r from-green-50 to-lime-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-green-400">Data file</p>
          <p className="mt-1 break-all font-mono text-sm text-green-800">{location || "Loading..."}</p>
        </div>

        <div className="mt-5 border-t border-green-100 pt-5">
          <h3 className="font-serif text-base font-bold text-green-900">Data Backup</h3>
          <p className="mt-1 text-sm text-green-500">
            Save a copy of all items, categories and sales, or restore from a saved file. Keep
            backups on a USB drive or another folder.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              onClick={handleExport}
              className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-green-400 to-emerald-500 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:from-green-500 hover:to-emerald-600"
            >
              <Download className="h-4 w-4" /> Export backup
            </button>
            <button
              onClick={handleImport}
              className="flex items-center gap-2 rounded-lg border border-green-300 bg-white px-5 py-2 text-sm font-semibold text-green-800 transition-colors hover:bg-green-50"
            >
              <Upload className="h-4 w-4" /> Restore from backup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}