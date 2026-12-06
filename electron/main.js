const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const devUrl = process.env.VITE_DEV_SERVER_URL;

let dataDir = "";
let dataFile = "";

const EMPTY_DATA = {
  items: [],
  categories: [],
  sales: [],
  settings: { lowStockThreshold: 5 },
};

function ensureDataFile() {
  dataDir = app.getPath("userData");
  dataFile = path.join(dataDir, "himanshu-stationery-data.json");
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(EMPTY_DATA, null, 2), "utf-8");
  }
}

function readData() {
  try {
    return JSON.parse(fs.readFileSync(dataFile, "utf-8"));
  } catch (err) {
    return { ...EMPTY_DATA };
  }
}

function writeData(data) {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), "utf-8");
  return true;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#eef7f3",
    title: "Himanshu Stationery",
    icon: path.join(__dirname, "..", "assets", "HimanshuStationery.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  if (devUrl) {
    win.loadURL(devUrl);
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, "..", "build", "index.html"));
  }
}

app.whenReady().then(() => {
  ensureDataFile();

  ipcMain.handle("store:load", () => readData());
  ipcMain.handle("store:save", (_event, data) => writeData(data));
  ipcMain.handle("store:location", () => dataFile);

  ipcMain.handle("backup:export", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Save backup",
      defaultPath: `himanshu-stationery-backup-${stamp}.json`,
      filters: [{ name: "JSON backup", extensions: ["json"] }],
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    try {
      fs.writeFileSync(filePath, JSON.stringify(readData(), null, 2), "utf-8");
      return { ok: true, path: filePath };
    } catch {
      return { ok: false, error: "Could not write the backup file." };
    }
  });

  ipcMain.handle("backup:import", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Restore backup",
      properties: ["openFile"],
      filters: [{ name: "JSON backup", extensions: ["json"] }],
    });
    if (canceled || !filePaths[0]) return { ok: false, canceled: true };
    try {
      const data = JSON.parse(fs.readFileSync(filePaths[0], "utf-8"));
      const valid =
        Array.isArray(data.items) &&
        Array.isArray(data.categories) &&
        Array.isArray(data.sales) &&
        data.settings &&
        typeof data.settings === "object";
      if (!valid) {
        return { ok: false, error: "This file is not a valid Himanshu Stationery backup." };
      }
      fs.copyFileSync(dataFile, dataFile + ".bak"); // safety copy of current data
      writeData(data);
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not read that file." };
    }
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});