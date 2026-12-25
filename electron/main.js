const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { buildStatementHtml, buildInventoryHtml } = require("./statement.js");

const devUrl = process.env.VITE_DEV_SERVER_URL;

let dataDir = "";
let dataFile = "";

const EMPTY_DATA = {
  items: [],
  categories: [],
  sales: [],
  settings: { lowStockThreshold: 5 },
};

const PRINT_SIZES = ["a4", "a5", "r80", "r58", "custom"];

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

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function sanitizePrefs(p) {
  const h = Number(p?.customH);
  return {
    size: PRINT_SIZES.includes(p?.size) ? p.size : "a4",
    customW: clampNum(p?.customW, 40, 400, 80),
    customH: !Number.isFinite(h) || h <= 0 ? 0 : clampNum(h, 60, 600, 0),
  };
}

function printPrefsFile() {
  return path.join(app.getPath("userData"), "print-prefs.json");
}

function readPrintPrefs() {
  try {
    return sanitizePrefs(JSON.parse(fs.readFileSync(printPrefsFile(), "utf-8")));
  } catch {
    return sanitizePrefs({});
  }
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

function formatQtyPlain(qty, unit) {
  const n = Math.round((Number(qty) + Number.EPSILON) * 1000) / 1000;
  return unit && unit !== "pcs" ? `${n} ${unit}` : String(n);
}

function formatPricePlain(price, unit) {
  const base = formatNprPlain(price);
  return unit && unit !== "pcs" ? `${base}/${unit}` : base;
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

  // Remembers the last chosen paper size.
  ipcMain.handle("print:save-size", (_event, prefs) => {
    try {
      fs.writeFileSync(printPrefsFile(), JSON.stringify(sanitizePrefs(prefs)), "utf-8");
      return true;
    } catch {
      return false;
    }
  });

  // Opens the system print dialog with the chosen paper size.
  ipcMain.handle(
    "print:run",
    (event, req) =>
      new Promise((resolve) => {
        const key = PRINT_SIZES.includes(req?.key) ? req.key : "a4";
        const w = clampNum(req?.w, 40, 400, 210);
        const h = clampNum(req?.h, 60, 600, 297);
        const pageSize =
          key === "a4"
            ? "A4"
            : key === "a5"
              ? "A5"
              : { width: Math.round(w * 1000), height: Math.round(h * 1000) };
        event.sender.print(
          {
            silent: false,
            printBackground: true,
            margins: { marginType: "none" },
            pageSize,
          },
          (ok, reason) => resolve({ ok, error: ok ? undefined : reason })
        );
      })
  );

  // Opens a bank-style sales statement (A4) in its own print window.
  ipcMain.handle("print:open-statement", async (event, payload) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const win = new BrowserWindow({
      width: 940,
      height: 960,
      parent: parent || undefined,
      title: `Sales Statement - ${payload?.rangeText ?? ""}`,
      icon: path.join(__dirname, "..", "assets", "HimanshuStationery.png"),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "print-preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    try {
      const html = buildStatementHtml(payload);
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      return { ok: true };
    } catch (err) {
      win.destroy();
      return { ok: false, error: "Could not open the statement." };
    }
  });

  // Opens the A4 inventory list (item name, quantity, price, value) in its own print window.
  ipcMain.handle("print:open-inventory", async (event, payload) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const win = new BrowserWindow({
      width: 940,
      height: 960,
      parent: parent || undefined,
      title: "Inventory List",
      icon: path.join(__dirname, "..", "assets", "HimanshuStationery.png"),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "print-preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    try {
      const html = buildInventoryHtml(payload);
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      return { ok: true };
    } catch (err) {
      win.destroy();
      return { ok: false, error: "Could not open the inventory list." };
    }
  });

  ipcMain.handle("print:open-preview", async (event, sale, settings) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const prefs = readPrintPrefs();
    const prefsJson = JSON.stringify(prefs).replace(/</g, "\\u003c");

    const previewWin = new BrowserWindow({
      width: 940,
      height: 960,
      parent: parent || undefined,
      title: `Invoice ${sale?.billNumber ?? ""} - Print Preview`,
      icon: path.join(__dirname, "..", "assets", "HimanshuStationery.png"),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "print-preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    previewWin.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

    const rowsHtml = (sale?.lines || [])
      .map(
        (l) => `
        <tr>
          <td>${escapeHtml(l.name)}</td>
          <td class="num">${escapeHtml(formatPricePlain(l.price, l.unit))}</td>
          <td class="num">${escapeHtml(formatQtyPlain(l.quantity, l.unit))}</td>
          <td class="num bold">${escapeHtml(formatNprPlain(l.lineTotal))}</td>
        </tr>`
      )
      .join("");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice ${escapeHtml(sale?.billNumber)}</title>
  <style id="pagestyle">@page { size: 210mm 297mm; margin: 0; }</style>
  <style>
    :root { --w: 210mm; --m: 10mm; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #204829;
      background: #f3fbf4;
    }
    body { overflow-x: auto; }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 5;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      padding: 10px 20px;
      background: #ffffff;
      border-bottom: 1px solid #d9efe0;
    }
    .left { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .custom { display: flex; gap: 10px; align-items: center; }
    .toolbar label { font-size: 12px; font-weight: 600; color: #3f7a4d; display: flex; align-items: center; gap: 6px; }
    .toolbar select, .toolbar input {
      padding: 6px 8px;
      border: 1px solid #bce3c6;
      border-radius: 6px;
      font-size: 13px;
      color: #204829;
      background: #ffffff;
    }
    .toolbar input { width: 70px; }
    .toolbar-note { font-size: 12px; color: #3f7a4d; font-weight: 600; }
    .toolbar-actions { display: flex; gap: 8px; align-items: center; }
    #status { font-size: 12px; color: #b91c1c; }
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
    button.secondary { background: #ffffff; color: #204829; border-color: #bce3c6; }
    button.secondary:hover { background: #f3fbf4; }
    .sheet {
      box-sizing: border-box;
      width: var(--w);
      margin: 20px auto;
      padding: var(--m);
      background: #ffffff;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid #dcf2e3;
      padding-bottom: 14px;
    }
    h2 { margin: 0; font-family: Georgia, "Times New Roman", serif; font-size: 24px; color: #14532d; }
    .sub { font-size: 13px; color: #22c55e; margin-top: 2px; }
    .pan { font-size: 13px; font-weight: 600; color: #166534; margin-top: 4px; }
    .meta { text-align: right; font-size: 13px; color: #22c55e; }
    .meta strong { color: #14532d; font-size: 14px; }
    .billed { margin-top: 16px; font-size: 14px; }
    .billed-label { color: #22c55e; font-size: 13px; }
    .billed-name { font-weight: 600; color: #14532d; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 14px; }
    th {
      padding: 8px 4px;
      border-bottom: 1px solid #dcf2e3;
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #22c55e;
    }
    td { padding: 8px 4px; border-bottom: 1px solid #f0fdf4; color: #14532d; }
    tr { break-inside: avoid; }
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
    .footer { margin-top: 20px; text-align: center; font-size: 12px; color: #4ade80; }

    /* Narrow paper (receipts) */
    .sheet.narrow h2 { font-size: 18px; }
    .sheet.narrow .top { flex-direction: column; gap: 8px; }
    .sheet.narrow .meta { text-align: left; }
    .sheet.narrow table { font-size: 12px; margin-top: 12px; }
    .sheet.narrow th, .sheet.narrow td { padding: 4px 2px; }
    .sheet.narrow .total { font-size: 15px; margin-top: 12px; padding-top: 10px; }
    .sheet.narrow .footer { margin-top: 12px; font-size: 11px; }

    @media print {
      .toolbar { display: none !important; }
      html, body { background: #ffffff !important; }
      .sheet {
        margin: 0 !important;
        width: 100% !important;
        box-shadow: none !important;
        border-radius: 0 !important;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="left">
      <label>Paper size
        <select id="size">
          <option value="a4">A4 (210 × 297 mm)</option>
          <option value="a5">A5 (148 × 210 mm)</option>
          <option value="r80">Receipt 80 mm</option>
          <option value="r58">Receipt 58 mm</option>
          <option value="custom">Custom…</option>
        </select>
      </label>
      <span id="custom" class="custom" style="display:none">
        <label>Width (mm) <input id="cw" type="number" min="40" max="400" step="1" /></label>
        <label>Height (mm, 0 = fit bill) <input id="ch" type="number" min="0" max="600" step="1" /></label>
      </span>
      <span id="info" class="toolbar-note"></span>
    </div>
    <div class="toolbar-actions">
      <span id="status"></span>
      <button class="secondary" id="closeBtn">Close</button>
      <button id="printBtn">Print</button>
    </div>
  </div>
  <div class="sheet" id="sheet">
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

  <script>
    var PREFS = ${prefsJson};
    var SIZES = {
      a4: { w: 210, h: 297, m: 10 },
      a5: { w: 148, h: 210, m: 8 },
      r80: { w: 80, h: 0, m: 3 },
      r58: { w: 58, h: 0, m: 2 },
      custom: { w: 0, h: 0, m: 4 }
    };
    function $(id) { return document.getElementById(id); }
    var sheet = $("sheet");

    function clamp(v, min, max, d) {
      v = Number(v);
      if (!isFinite(v)) return d;
      return Math.min(max, Math.max(min, v));
    }

    function current() {
      var key = $("size").value;
      var base = SIZES[key];
      var w = base.w, h = base.h;
      if (key === "custom") {
        w = clamp($("cw").value, 40, 400, 80);
        var hv = Number($("ch").value);
        h = !isFinite(hv) || hv <= 0 ? 0 : clamp(hv, 60, 600, 0);
      }
      return { key: key, w: w, h: h, m: base.m };
    }

    function apply() {
      var c = current();
      var root = document.documentElement.style;
      root.setProperty("--w", c.w + "mm");
      root.setProperty("--m", c.m + "mm");
      sheet.classList.toggle("narrow", c.w < 120);
      $("custom").style.display = c.key === "custom" ? "flex" : "none";
      var h = c.h;
      if (!h) {
        // Fit the page to the bill, with 2 mm spare so it never spills onto a second page.
        h = Math.max(60, Math.ceil(sheet.getBoundingClientRect().height * 25.4 / 96) + 2);
      }
      c.h = h;
      $("pagestyle").textContent = "@page { size: " + c.w + "mm " + h + "mm; margin: 0; }";
      $("info").textContent = c.w + " × " + h + " mm";
      return c;
    }

    function save() {
      if (!window.printApi) return;
      var hv = Number($("ch").value);
      window.printApi.saveSize({
        size: $("size").value,
        customW: Number($("cw").value),
        customH: isFinite(hv) ? hv : 0
      });
    }

    $("size").value = PREFS.size;
    $("cw").value = PREFS.customW;
    $("ch").value = PREFS.customH;
    apply();
    window.addEventListener("load", apply);

    function onChange() { apply(); save(); }
    $("size").addEventListener("change", onChange);
    $("cw").addEventListener("input", onChange);
    $("ch").addEventListener("input", onChange);

    $("closeBtn").addEventListener("click", function () { window.close(); });
    $("printBtn").addEventListener("click", function () {
      var c = apply();
      $("status").textContent = "";
      if (!window.printApi) { window.print(); return; }
      window.printApi.print({ key: c.key, w: c.w, h: c.h }).then(function (res) {
        if (res && !res.ok && res.error && !/cancel/i.test(res.error)) {
          $("status").textContent = "Print failed: " + res.error;
        }
      });
    });
  </script>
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