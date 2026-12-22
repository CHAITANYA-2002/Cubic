"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const EVENTS = ["desk:panel", "desk:activity", "desk:poll", "desk:log", "desk:running", "desk:backup", "desk:os-offline", "desk:client-sites"];

/** The only bridge between the app's own pages and the main process. Cubic OS itself gets none. */
contextBridge.exposeInMainWorld("desk", {
  state: () => ipcRenderer.invoke("desk:state"),
  panel: (name) => ipcRenderer.invoke("desk:panel", name),
  osGo: (href) => ipcRenderer.invoke("desk:os-go", href),
  osReload: () => ipcRenderer.invoke("desk:os-reload"),
  markSeen: () => ipcRenderer.invoke("desk:mark-seen"),
  siteStatus: (id) => ipcRenderer.invoke("desk:site-status", id),
  siteRun: (id, action) => ipcRenderer.invoke("desk:site-run", id, action),
  siteOpen: (id, what, file) => ipcRenderer.invoke("desk:site-open", id, what, file),
  backupNow: () => ipcRenderer.invoke("desk:backup-now"),
  backupList: () => ipcRenderer.invoke("desk:backup-list"),
  backupSummary: (name) => ipcRenderer.invoke("desk:backup-summary", name),
  backupFolder: () => ipcRenderer.invoke("desk:backup-folder"),
  setPassphrase: (passphrase) => ipcRenderer.invoke("desk:backup-passphrase", passphrase),
  saveSettings: (patch) => ipcRenderer.invoke("desk:settings-save", patch),
  pickFolder: () => ipcRenderer.invoke("desk:pick-folder"),
  quickAdd: (input) => ipcRenderer.invoke("desk:quick-add", input),
  quickOptions: () => ipcRenderer.invoke("desk:quick-options"),
  quickOpen: () => ipcRenderer.invoke("desk:quick-open"),
  clientSites: () => ipcRenderer.invoke("desk:client-sites"),
  checkClientSites: () => ipcRenderer.invoke("desk:client-sites-check"),
  quickClose: () => ipcRenderer.invoke("desk:quick-close"),
  openExternal: (url) => ipcRenderer.invoke("desk:open-external", url),
  on: (channel, fn) => {
    if (!EVENTS.includes(channel)) return () => {};
    const listener = (_event, payload) => fn(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
