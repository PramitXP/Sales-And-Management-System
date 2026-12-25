const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("stationeryAPI", {
  loadData: () => ipcRenderer.invoke("store:load"),
  saveData: (data) => ipcRenderer.invoke("store:save", data),
  getDataLocation: () => ipcRenderer.invoke("store:location"),
  backupExport: () => ipcRenderer.invoke("backup:export"),
  backupImport: () => ipcRenderer.invoke("backup:import"),
  openPrintPreview: (sale, settings) => ipcRenderer.invoke("print:open-preview", sale, settings),
  openInventoryReport: (payload) => ipcRenderer.invoke("print:open-inventory", payload),
  openStatement: (payload) => ipcRenderer.invoke("print:open-statement", payload),
});