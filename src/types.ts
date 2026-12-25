export interface Item {
  id: string;
  name: string;
  category: string;
  price: number;
  /** Quantity on hand, in `unit`. Whole numbers for pcs/box/etc., up to 3 decimals for m/kg/L/etc. */
  stock: number;
  /** Unit of measure. Missing on older items, which are treated as "pcs". */
  unit?: string;
  sku?: string;
}

export interface CartLine {
  itemId: string;
  name: string;
  price: number;
  unit?: string;
  quantity: number;
}

export interface SaleLine {
  itemId: string;
  name: string;
  price: number;
  unit?: string;
  quantity: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  billNumber: string;
  date: string;
  time: string;
  customerName: string;
  lines: SaleLine[];
  grandTotal: number;
}

export interface Settings {
  lowStockThreshold: number;
  panNumber?: string;
}

export interface AppData {
  items: Item[];
  categories: string[];
  sales: Sale[];
  settings: Settings;
}

export type ViewName = "inventory" | "billing" | "sales" | "settings";

export interface BackupResult {
  ok: boolean;
  canceled?: boolean;
  path?: string;
  error?: string;
}

export interface StationeryAPI {
  loadData: () => Promise<AppData>;
  saveData: (data: AppData) => Promise<boolean>;
  getDataLocation: () => Promise<string>;
  backupExport: () => Promise<BackupResult>;
  backupImport: () => Promise<BackupResult>;
}

declare global {
  interface Window {
    stationeryAPI?: StationeryAPI;
  }
}