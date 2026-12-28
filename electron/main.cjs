const { app, BrowserWindow, Menu, shell, ipcMain } = require("electron");
const path = require("node:path");
const { autoUpdater } = require("electron-updater");

let mainWin = null;

function sendStatus(payload)
{
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("updater:status", payload);
  }
}

function setupAutoUpdater()
{
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    sendStatus({ state: "checking", message: "Checking GitHub for updates..." });
  });

  autoUpdater.on("update-available", (info) => {
    sendStatus({
      state: "available",
      version: info?.version || "",
      message: `Downloading v${info?.version || "latest"} in background...`,
    });
  });

  autoUpdater.on("update-not-available", (info) => {
    sendStatus({
      state: "not-available",
      version: info?.version || app.getVersion(),
      message: `Up to date (v${app.getVersion()})`,
    });
  });

  autoUpdater.on("download-progress", (prog) => {
    sendStatus({
      state: "progress",
      percent: Math.round(prog?.percent || 0),
      message: `Downloading update... ${Math.round(prog?.percent || 0)}%`,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    sendStatus({
      state: "downloaded",
      version: info?.version || "",
      message: `v${info?.version || "Update"} ready — restart to install.`,
    });
  });

  autoUpdater.on("error", (err) => {
    sendStatus({
      state: "error",
      message: err?.message ? `Update check failed: ${err.message}` : "Update check failed.",
    });
  });
}

async function checkFromSourceFallback()
{
  sendStatus({ state: "checking", message: "Checking GitHub Releases..." });
  try {
    const res = await fetch("https://api.github.com/repos/ultraprwn/Paleo-Tools/releases/latest", {
      headers: { "User-Agent": "Paleo-Tools-Updater" },
    });
    if (res.status === 404) {
      sendStatus({
        state: "not-available",
        version: app.getVersion(),
        message: `Running dev build (v${app.getVersion()}) — no GitHub Releases published yet.`,
      });
      return { ok: true };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const latest = String(data.tag_name || "").replace(/^v/i, "");
    const current = app.getVersion();
    if (latest && latest !== current) {
      sendStatus({
        state: "dev-available",
        version: latest,
        url: data.html_url || "https://github.com/ultraprwn/Paleo-Tools/releases/latest",
        message: `v${latest} is on GitHub (running dev v${current}).`,
      });
    } else {
      sendStatus({
        state: "not-available",
        version: current,
        message: `Up to date (v${current})`,
      });
    }
    return { ok: true };
  } catch (err) {
    sendStatus({ state: "error", message: `GitHub check failed: ${err.message}` });
    return { ok: false, error: err.message };
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  mainWin = new BrowserWindow({
    width: 760,
    height: 900,
    minWidth: 380,
    backgroundColor: "#111418",
    title: "Paleo Tools",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https:")) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWin.loadFile(path.join(__dirname, "..", "dist", "index.html"));

  setupAutoUpdater();

  ipcMain.handle("updater:version", () => app.getVersion());
  ipcMain.handle("updater:check", async () => {
    if (!app.isPackaged) {
      return checkFromSourceFallback();
    }
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (err) {
      sendStatus({ state: "error", message: err?.message || "Update check failed." });
      return { ok: false, error: err?.message };
    }
  });
  ipcMain.handle("updater:install", () => {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall();
    }
  });

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 3000);
  }
});

app.on("window-all-closed", () => app.quit());
