import type { AppData, BackupResult } from "@/types";

const STORAGE_KEY = "himanshu-stationery-data";

export const DEFAULT_DATA: AppData = {
  items: [],
  categories: ["Pens", "Notebooks", "Paper", "Art Supplies"],
  sales: [],
  settings: { lowStockThreshold: 5 },
};

function hasElectron(): boolean {
  return typeof window !== "undefined" && !!window.stationeryAPI;
}

export async function loadData(): Promise<AppData> {
  if (hasElectron()) {
    try {
      const data = await window.stationeryAPI!.loadData();
      return normalize(data);
    } catch {
      return { ...DEFAULT_DATA };
    }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DATA };
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_DATA };
  }
}

export async function saveData(data: AppData): Promise<boolean> {
  if (hasElectron()) {
    try {
      return await window.stationeryAPI!.saveData(data);
    } catch {
      return false;
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export async function getDataLocation(): Promise<string> {
  if (hasElectron()) {
    try {
      return await window.stationeryAPI!.getDataLocation();
    } catch {
      return "Unavailable";
    }
  }
  return "Browser localStorage (development mode)";
}

export async function exportBackup(): Promise<BackupResult> {
  if (!hasElectron()) return { ok: false, error: "Backup is only available in the desktop app." };
  try {
    return await window.stationeryAPI!.backupExport();
  } catch {
    return { ok: false, error: "Backup failed." };
  }
}

export async function importBackup(): Promise<BackupResult> {
  if (!hasElectron()) return { ok: false, error: "Restore is only available in the desktop app." };
  try {
    return await window.stationeryAPI!.backupImport();
  } catch {
    return { ok: false, error: "Restore failed." };
  }
}

function normalize(data: Partial<AppData> | null | undefined): AppData {
  const pan = data?.settings?.panNumber;
  return {
    items: Array.isArray(data?.items) ? data!.items : [],
    categories:
      Array.isArray(data?.categories) && data!.categories.length
        ? data!.categories
        : [...DEFAULT_DATA.categories],
    sales: Array.isArray(data?.sales) ? data!.sales : [],
    settings: {
      lowStockThreshold:
        typeof data?.settings?.lowStockThreshold === "number"
          ? data!.settings.lowStockThreshold
          : 5,
      panNumber: typeof pan === "string" && pan.trim() ? pan.trim() : undefined,
    },
  };
}