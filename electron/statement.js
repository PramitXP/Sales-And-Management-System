// Builds the HTML for a bank-style sales statement (used by the print window in main.js).

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const money = (n) =>
  (Math.round((Number(n) + Number.EPSILON) * 100) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const roundMoney = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const roundQty = (n) => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;

function qtyText(q, unit) {
  const n = roundQty(q);
  return unit && unit !== "pcs" ? `${n} ${unit}` : String(n);
}

const pad = (n) => String(n).padStart(2, "0");

function dayKey(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso ?? "");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso ?? "");
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const STYLE = `  @page { size: 210mm 297mm; margin: 0; }
  html, body { margin: 0; padding: 0; font-family: "Segoe UI", system-ui, sans-serif; color: #1f2937; background: #f3fbf4; font-size: 12px; }
  .toolbar { position: sticky; top: 0; z-index: 5; display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 20px; background: #fff; border-bottom: 1px solid #d9efe0; }
  .toolbar .note { font-size: 12px; color: #3f7a4d; font-weight: 600; }
  #status { font-size: 12px; color: #b91c1c; margin-right: 8px; }
  button { padding: 8px 16px; border-radius: 8px; border: 1px solid #22a052; background: #22a052; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
  button:hover { background: #1c8845; }
  button.secondary { background: #fff; color: #204829; border-color: #bce3c6; }
  .sheet { box-sizing: border-box; width: 210mm; margin: 20px auto; background: #fff; box-shadow: 0 8px 24px rgba(0,0,0,.12); }
  table.wrap { width: 100%; border-collapse: collapse; }
  table.wrap > thead > tr > td, table.wrap > tfoot > tr > td { padding: 0; border: 0; }
  .sp { height: 12mm; }
  .content { padding: 0 12mm; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #15803d; padding-bottom: 10px; }
  h1 { margin: 0; font-family: Georgia, serif; font-size: 22px; color: #14532d; }
  .sub { color: #15803d; font-weight: 600; margin-top: 2px; }
  .title { text-align: right; }
  .title .t { font-size: 16px; font-weight: 700; color: #14532d; letter-spacing: .05em; text-transform: uppercase; }
  .info { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin-top: 12px; padding: 10px 12px; background: #f0fdf4; border: 1px solid #dcf2e3; border-radius: 6px; }
  .info div span { color: #6b7280; display: inline-block; min-width: 112px; }
  .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 12px; }
  .box { border: 1px solid #dcf2e3; border-radius: 6px; padding: 8px 10px; }
  .box .l { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
  .box .v { font-size: 15px; font-weight: 700; color: #14532d; margin-top: 2px; }
  h3 { margin: 18px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #15803d; }
  table.t { width: 100%; border-collapse: collapse; }
  table.t th { background: #15803d; color: #fff; text-align: left; padding: 7px 8px; font-size: 10.5px; text-transform: uppercase; letter-spacing: .04em; }
  table.t thead { display: table-header-group; }
  table.t td { padding: 7px 8px; border-bottom: 1px solid #e5efe8; vertical-align: top; }
  table.t tbody tr:nth-child(even) td { background: #f8fcf9; }
  table.t tr { break-inside: avoid; page-break-inside: avoid; }
  th.num, td.num { text-align: right; white-space: nowrap; }
  .nw { white-space: nowrap; }
  .muted { color: #6b7280; font-size: 10.5px; margin-top: 1px; }
  tr.totals td { border-top: 2px solid #15803d; border-bottom: 0; font-weight: 700; background: #f0fdf4 !important; }
  .empty { padding: 30px; text-align: center; color: #6b7280; border: 1px dashed #bce3c6; border-radius: 6px; margin-top: 14px; }
  .foot { margin-top: 18px; padding-top: 8px; border-top: 1px solid #dcf2e3; text-align: center; color: #6b7280; font-size: 10.5px; }
  @media print {
    .toolbar { display: none !important; }
    html, body { background: #fff !important; }
    .sheet { margin: 0 !important; width: 100% !important; box-shadow: none !important; }
  }
`;

function buildStatementHtml(p) {
  const sales = (Array.isArray(p?.sales) ? p.sales : [])
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date) || String(a.billNumber).localeCompare(String(b.billNumber)));

  let running = 0;
  let itemLines = 0;
  const byDay = new Map();

  const rows = sales
    .map((s) => {
      const amount = roundMoney(s.grandTotal);
      running = roundMoney(running + amount);
      const lines = Array.isArray(s.lines) ? s.lines : [];
      itemLines += lines.length;
      const k = dayKey(s.date);
      const d = byDay.get(k) ?? { iso: s.date, bills: 0, total: 0 };
      d.bills += 1;
      d.total = roundMoney(d.total + amount);
      byDay.set(k, d);
      const items = lines.map((l) => `${esc(l.name)} (${esc(qtyText(l.quantity, l.unit))})`).join(", ");
      return `<tr>
        <td class="nw">${esc(dateText(s.date))}<div class="muted">${esc(s.time)}</div></td>
        <td class="nw">${esc(s.billNumber)}</td>
        <td><strong>${esc(s.customerName)}</strong><div class="muted">${items}</div></td>
        <td class="num">${money(amount)}</td>
        <td class="num">${money(running)}</td>
      </tr>`;
    })
    .join("");

  const total = running;
  const avg = sales.length ? roundMoney(total / sales.length) : 0;

  const dayRows = [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(
      ([, d]) =>
        `<tr><td>${esc(dateText(d.iso))}</td><td class="num">${d.bills}</td><td class="num">${money(d.total)}</td></tr>`
    )
    .join("");

  const generated = p?.generatedAt ? new Date(p.generatedAt) : new Date();
  const genText = `${generated.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} ${generated.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Sales Statement - ${esc(p?.rangeText)}</title>
<style>
${STYLE}
</style>
</head>
<body>
<div class="toolbar">
  <span class="note">Sales statement · A4 · ${sales.length} bill${sales.length === 1 ? "" : "s"}</span>
  <span><span id="status"></span><button class="secondary" id="closeBtn">Close</button> <button id="printBtn">Print</button></span>
</div>
<div class="sheet">
<table class="wrap">
  <thead><tr><td><div class="sp"></div></td></tr></thead>
  <tfoot><tr><td><div class="sp"></div></td></tr></tfoot>
  <tbody><tr><td><div class="content">
    <div class="head">
      <div>
        <h1>Himanshu Stationery</h1>
        <div class="sub">Sales &amp; Inventory Management</div>
        ${p?.panNumber ? `<div class="muted">PAN: ${esc(p.panNumber)}</div>` : ""}
      </div>
      <div class="title"><div class="t">Statement of Sales</div><div class="muted">${esc(p?.label)}</div></div>
    </div>
    <div class="info">
      <div><span>Statement period</span><strong>${esc(p?.rangeText)}</strong></div>
      <div><span>Generated on</span>${esc(genText)}</div>
      <div><span>Currency</span>NPR</div>
      <div><span>Transactions</span>${sales.length}</div>
    </div>
    <div class="summary">
      <div class="box"><div class="l">Total bills</div><div class="v">${sales.length}</div></div>
      <div class="box"><div class="l">Item lines sold</div><div class="v">${itemLines}</div></div>
      <div class="box"><div class="l">Average bill</div><div class="v">${money(avg)}</div></div>
      <div class="box"><div class="l">Total revenue</div><div class="v">${money(total)}</div></div>
    </div>
    ${
      sales.length === 0
        ? `<div class="empty">No sales were recorded in this period.</div>`
        : `<h3>Transactions</h3>
    <table class="t">
      <thead><tr><th>Date</th><th>Bill no.</th><th>Particulars</th><th class="num">Amount (NPR)</th><th class="num">Running total</th></tr></thead>
      <tbody>${rows}
        <tr class="totals"><td colspan="3">Closing total (${sales.length} bill${sales.length === 1 ? "" : "s"})</td><td class="num">${money(total)}</td><td class="num">${money(total)}</td></tr>
      </tbody>
    </table>
    ${
      byDay.size > 1
        ? `<h3>Daily summary</h3>
    <table class="t">
      <thead><tr><th>Date</th><th class="num">Bills</th><th class="num">Revenue (NPR)</th></tr></thead>
      <tbody>${dayRows}
        <tr class="totals"><td>Total</td><td class="num">${sales.length}</td><td class="num">${money(total)}</td></tr>
      </tbody>
    </table>`
        : ""
    }`
    }
    <div class="foot">This is a computer-generated statement from Himanshu Stationery and does not require a signature.</div>
  </div></td></tr></tbody>
</table>
</div>
<script>
  document.getElementById("closeBtn").addEventListener("click", function () { window.close(); });
  document.getElementById("printBtn").addEventListener("click", function () {
    var st = document.getElementById("status"); st.textContent = "";
    if (!window.printApi) { window.print(); return; }
    window.printApi.print({ key: "a4", w: 210, h: 297 }).then(function (res) {
      if (res && !res.ok && res.error && !/cancel/i.test(res.error)) st.textContent = "Print failed: " + res.error;
    });
  });
</script>
</body>
</html>`;
}


function buildInventoryHtml(p) {
  const items = (Array.isArray(p?.items) ? p.items : [])
    .slice()
    .sort((a, b) => String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name)));
  const threshold = Number(p?.lowStockThreshold);
  let totalValue = 0;
  let low = 0;
  const rows = items
    .map((it, i) => {
      const value = roundMoney(Number(it.price) * Number(it.stock));
      totalValue = roundMoney(totalValue + value);
      const isLow = Number.isFinite(threshold) && Number(it.stock) <= threshold;
      if (isLow) low += 1;
      const unit = it.unit && it.unit !== "pcs" ? it.unit : "";
      return `<tr>
        <td class="nw">${i + 1}</td>
        <td><strong>${esc(it.name)}</strong>${it.sku ? `<div class="muted">SKU: ${esc(it.sku)}</div>` : ""}</td>
        <td>${esc(it.category)}</td>
        <td class="num">${esc(roundQty(it.stock))}${unit ? " " + esc(unit) : ""}${isLow ? ' <span class="low">LOW</span>' : ""}</td>
        <td class="num">${money(it.price)}${unit ? `<span class="muted">/${esc(unit)}</span>` : ""}</td>
        <td class="num">${money(value)}</td>
      </tr>`;
    })
    .join("");

  const generated = p?.generatedAt ? new Date(p.generatedAt) : new Date();
  const genText = `${generated.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} ${generated.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Inventory List</title>
<style>
${STYLE}
  .low { display: inline-block; margin-left: 4px; padding: 0 5px; border-radius: 8px; background: #fee2e2; color: #b91c1c; font-size: 9px; font-weight: 700; }
</style>
</head>
<body>
<div class="toolbar">
  <span class="note">Inventory list · A4 · ${items.length} item${items.length === 1 ? "" : "s"}</span>
  <span><span id="status"></span><button class="secondary" id="closeBtn">Close</button> <button id="printBtn">Print</button></span>
</div>
<div class="sheet">
<table class="wrap">
  <thead><tr><td><div class="sp"></div></td></tr></thead>
  <tfoot><tr><td><div class="sp"></div></td></tr></tfoot>
  <tbody><tr><td><div class="content">
    <div class="head">
      <div>
        <h1>Himanshu Stationery</h1>
        <div class="sub">Sales &amp; Inventory Management</div>
        ${p?.panNumber ? `<div class="muted">PAN: ${esc(p.panNumber)}</div>` : ""}
      </div>
      <div class="title"><div class="t">Inventory List</div><div class="muted">${esc(p?.label)}</div></div>
    </div>
    <div class="info">
      <div><span>Showing</span><strong>${esc(p?.rangeText)}</strong></div>
      <div><span>Generated on</span>${esc(genText)}</div>
      <div><span>Currency</span>NPR</div>
      <div><span>Low stock items</span>${low}</div>
    </div>
    <div class="summary">
      <div class="box"><div class="l">Total items</div><div class="v">${items.length}</div></div>
      <div class="box"><div class="l">Low stock</div><div class="v">${low}</div></div>
      <div class="box"><div class="l">Categories</div><div class="v">${new Set(items.map((i) => i.category)).size}</div></div>
      <div class="box"><div class="l">Inventory value</div><div class="v">${money(totalValue)}</div></div>
    </div>
    ${
      items.length === 0
        ? `<div class="empty">There are no items to list.</div>`
        : `<h3>Items</h3>
    <table class="t">
      <thead><tr><th>S.N.</th><th>Item name</th><th>Category</th><th class="num">Quantity</th><th class="num">Price (NPR)</th><th class="num">Value (NPR)</th></tr></thead>
      <tbody>${rows}
        <tr class="totals"><td colspan="5">Total inventory value (${items.length} item${items.length === 1 ? "" : "s"})</td><td class="num">${money(totalValue)}</td></tr>
      </tbody>
    </table>`
    }
    <div class="foot">Value = price × quantity. Generated by Himanshu Stationery.</div>
  </div></td></tr></tbody>
</table>
</div>
<script>
  document.getElementById("closeBtn").addEventListener("click", function () { window.close(); });
  document.getElementById("printBtn").addEventListener("click", function () {
    var st = document.getElementById("status"); st.textContent = "";
    if (!window.printApi) { window.print(); return; }
    window.printApi.print({ key: "a4", w: 210, h: 297 }).then(function (res) {
      if (res && !res.ok && res.error && !/cancel/i.test(res.error)) st.textContent = "Print failed: " + res.error;
    });
  });
</script>
</body>
</html>`;
}

module.exports = { buildStatementHtml, buildInventoryHtml };