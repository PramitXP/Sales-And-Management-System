# Himanshu Stationery

An offline-first desktop application for sales and inventory management, built with
Electron, React, TypeScript, and Vite. It runs completely offline from first launch —
no internet services, CDNs, remote fonts, or external APIs are used. All data is stored
locally on the computer.

## Features

- **Inventory**: add, edit, and delete items with validation (unique name, category,
  price ≥ 0, whole-number stock ≥ 0, optional SKU). Live search, category filtering,
  total item count, total inventory value, and adjustable low-stock alerts (default 5).
- **Billing**: add items to a cart with stock validation, cart summary in the header,
  a dedicated billing page with line totals and a grand total, and a
  "Confirm & Generate Bill" action that deducts stock only after confirmation and
  re-checks stock sufficiency.
- **Invoices**: printable invoices with bill number, date, time, customer name, and line items.
- **Sales history**: list of past sales with a detail view for each sale.
- **UX**: responsive layout, toast notifications for errors and successes, and helpful
  empty states. Styling lives in an external stylesheet (`src/styles.css`).

All currency is displayed in Nepalese rupees using the `NPR` prefix with two decimals
(e.g. `NPR 125.00`).

## Prerequisites

- **Node.js** 18 or newer (includes npm). Required for development and building.
- **Windows** for producing the `.exe` installer. macOS and Linux packages are optional
  and only build when the platform-specific build environment supports them.

## Setup
