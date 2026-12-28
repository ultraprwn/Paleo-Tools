const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("paleoUpdater", {
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  getAppVersion: () => ipcRenderer.invoke("updater:version"),
  onStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("updater:status", handler);
    return () => ipcRenderer.removeListener("updater:status", handler);
  },
});
