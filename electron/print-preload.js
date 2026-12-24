const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("printApi", {
  print: (req) => ipcRenderer.invoke("print:run", req),
  saveSize: (prefs) => ipcRenderer.invoke("print:save-size", prefs),
});