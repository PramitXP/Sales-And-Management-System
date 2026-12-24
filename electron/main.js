const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("node:path");
const os = require("node:os");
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

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatNprPlain(amount) {
  const num = Number(amount) || 0;
  return `NPR ${num.toFixed(2)}`;
}

function formatDatePlain(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso ?? "");
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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

  ipcMain.handle("print:preview-pdf", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
      return { ok: false, error: "Window not found." };
    }

    const pdfPath = path.join(os.tmpdir(), `himanshu-invoice-${Date.now()}.pdf`);
    let cssKey = null;

    try {
      cssKey = await win.webContents.insertCSS(`
        #root { display: none !important; }
        #print-root { display: block !important; height: auto !important; }
        .invoice-print-overlay {
          position: static !important;
          inset: auto !important;
          display: block !important;
          height: auto !important;
          padding: 0 !important;
          margin: 0 !important;
          background: #ffffff !important;
        }
        .invoice-print-sheet {
          width: 100% !important;
          max-width: 100% !important;
          max-height: none !important;
          overflow: visible !important;
          box-shadow: none !important;
          border-radius: 0 !important;
          padding: 0 !important;
          margin: 0 !important;
        }
      `);

      const pdfBuffer = await win.webContents.printToPDF({
        printBackground: true,
        pageSize: "A4",
        margins: { marginType: "none" },
      });

      fs.writeFileSync(pdfPath, pdfBuffer);
      const openError = await shell.openPath(pdfPath);
      if (openError) {
        return { ok: false, error: openError };
      }

      return { ok: true, path: pdfPath };
    } catch {
      return { ok: false, error: "Could not generate A4 PDF preview." };
    } finally {
      if (cssKey) {
        await win.webContents.removeInsertedCSS(cssKey).catch(() => {});
      }
    }
  });

  ipcMain.handle("print:open-preview", async (event, sale, settings) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const previewWin = new BrowserWindow({
      width: 820,
      height: 960,
      parent: parent || undefined,
      title: `Invoice ${sale?.billNumber ?? ""} - Print Preview`,
      icon: path.join(__dirname, "..", "assets", "HimanshuStationery.png"),
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });

    const rowsHtml = (sale?.lines || [])
      .map(
        (l) => `
        <tr>
          <td>${escapeHtml(l.name)}</td>
          <td class="num">${escapeHtml(formatNprPlain(l.price))}</td>
          <td class="num">${escapeHtml(String(l.quantity))}</td>
          <td class="num bold">${escapeHtml(formatNprPlain(l.lineTotal))}</td>
        </tr>`
      )
      .join("");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice ${escapeHtml(sale?.billNumber)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #204829;
      background: #f3fbf4;
    }
    .toolbar {
      position: sticky;
      top: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      background: #ffffff;
      border-bottom: 1px solid #d9efe0;
    }
    .toolbar-note {
      font-size: 13px;
      color: #3f7a4d;
      font-weight: 600;
    }
    .toolbar-actions {
      display: flex;
      gap: 8px;
    }
    button {
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid #22a052;
      background: #22a052;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #1c8845; }
    button.secondary {
      background: #ffffff;
      color: #204829;
      border-color: #bce3c6;
    }
    button.secondary:hover { background: #f3fbf4; }
    .sheet {
      max-width: 190mm;
      margin: 20px auto;
      background: #ffffff;
      padding: 28px;
      border-radius: 14px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid #dcf2e3;
      padding-bottom: 14px;
    }
    h2 {
      margin: 0;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 24px;
      color: #14532d;
    }
    .sub { font-size: 13px; color: #22c55e; margin-top: 2px; }
    .pan { font-size: 13px; font-weight: 600; color: #166534; margin-top: 4px; }
    .meta { text-align: right; font-size: 13px; color: #22c55e; }
    .meta strong { color: #14532d; font-size: 14px; }
    .billed { margin-top: 16px; font-size: 14px; }
    .billed-label { color: #22c55e; font-size: 13px; }
    .billed-name { font-weight: 600; color: #14532d; margin-top: 2px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 18px;
      font-size: 14px;
    }
    th {
      padding: 8px 4px;
      border-bottom: 1px solid #dcf2e3;
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #22c55e;
    }
    td {
      padding: 8px 4px;
      border-bottom: 1px solid #f0fdf4;
      color: #14532d;
    }
    th.num, td.num { text-align: right; }
    td.bold { font-weight: 600; }
    .total {
      display: flex;
      justify-content: space-between;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 2px solid #22c55e;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 18px;
      font-weight: 700;
      color: #14532d;
    }
    .total span:last-child { color: #15803d; }
    .footer {
      margin-top: 20px;
      text-align: center;
      font-size: 12px;
      color: #4ade80;
    }
    @media print {
      .toolbar { display: none !important; }
      body { background: #ffffff !important; }
      .sheet {
        margin: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        max-width: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="toolbar-note">A4 Print Preview (1 Page)</span>
    <div class="toolbar-actions">
      <button class="secondary" onclick="window.close()">Close</button>
      <button onclick="window.print()">Print A4</button>
    </div>
  </div>
  <div class="sheet">
    <div class="top">
      <div>
        <h2>Himanshu Stationery</h2>
        <div class="sub">Sales Invoice</div>
        ${settings?.panNumber ? `<div class="pan">PAN: ${escapeHtml(settings.panNumber)}</div>` : ""}
      </div>
      <div class="meta">
        <div><strong>${escapeHtml(sale?.billNumber)}</strong></div>
        <div>${escapeHtml(formatDatePlain(sale?.date))}</div>
        <div>${escapeHtml(sale?.time)}</div>
      </div>
    </div>
    <div class="billed">
      <div class="billed-label">Billed To</div>
      <div class="billed-name">${escapeHtml(sale?.customerName)}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th class="num">Price</th>
          <th class="num">Qty</th>
          <th class="num">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="total">
      <span>Grand Total</span>
      <span>${escapeHtml(formatNprPlain(sale?.grandTotal))}</span>
    </div>
    <div class="footer">Thank you for shopping with Himanshu Stationery.</div>
  </div>
</body>
</html>`;

    await previewWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    return { ok: true };
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});