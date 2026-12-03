const { app, BrowserWindow, Tray, Menu, nativeImage, shell, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const appConfig = require("./config.json");

const APP_TITLE = "CuraTech Pharmacy Management System";
const REMOTE_URL = (process.env.CURATECH_APP_URL || appConfig.vercelUrl || "https://cura-tech-multi-branch.vercel.app").replace(/\/+$/, "");
const LOCAL_DIST_HTML = path.join(__dirname, "..", "dist", "index.html");
const ICON_PATH = path.join(__dirname, "..", "build", "icon.png");
const TRAY_ICON_PATH = path.join(__dirname, "tray.png");

let mainWindow = null;
let tray = null;
let isQuitting = false;
let usingOfflineFallback = false;

// Ensure single desktop application instance
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

function getWindowIcon() {
  if (fs.existsSync(ICON_PATH)) {
    return nativeImage.createFromPath(ICON_PATH);
  }
  return undefined;
}

function loadPrimaryOrFallback(win, forceLocal = false) {
  if (!win || win.isDestroyed()) return;
  const isDev = Boolean(process.env.ELECTRON_DEV_URL);
  if (isDev) {
    usingOfflineFallback = false;
    win.loadURL(process.env.ELECTRON_DEV_URL);
    return;
  }

  if (!forceLocal && REMOTE_URL) {
    usingOfflineFallback = false;
    win.loadURL(REMOTE_URL).catch(() => {
      if (fs.existsSync(LOCAL_DIST_HTML) && !win.isDestroyed()) {
        usingOfflineFallback = true;
        win.loadFile(LOCAL_DIST_HTML);
      }
    });
    return;
  }

  if (fs.existsSync(LOCAL_DIST_HTML)) {
    usingOfflineFallback = true;
    win.loadFile(LOCAL_DIST_HTML);
  }
}

function isAllowedInternalUrl(targetUrl) {
  try {
    const u = new URL(targetUrl);
    if (u.protocol === "file:" || u.protocol === "blob:" || u.protocol === "data:") return true;
    const remoteHost = new URL(REMOTE_URL).host;
    if (u.host === remoteHost || u.host.endsWith(".vercel.app")) return true;
    if (process.env.ELECTRON_DEV_URL && u.host === new URL(process.env.ELECTRON_DEV_URL).host) return true;
  } catch {
    return false;
  }
  return false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: appConfig.window?.width || 1366,
    height: appConfig.window?.height || 840,
    minWidth: appConfig.window?.minWidth || 900,
    minHeight: appConfig.window?.minHeight || 620,
    title: APP_TITLE,
    icon: getWindowIcon(),
    backgroundColor: "#f6f9fc",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  // Handle network/DNS failures cleanly by falling back to bundled dist/index.html
  mainWindow.webContents.on("did-fail-load", (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || usingOfflineFallback) return;
    // -3 is ERR_ABORTED (benign cancellation)
    if (errorCode === -3) return;
    if (validatedURL && !validatedURL.startsWith("file://") && fs.existsSync(LOCAL_DIST_HTML)) {
      usingOfflineFallback = true;
      mainWindow.loadFile(LOCAL_DIST_HTML);
    }
  });

  // Keep WhatsApp Helpdesk & external links opening cleanly in the OS browser/app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedInternalUrl(url)) {
      return { action: "allow" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedInternalUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Minimize to System Tray on close unless explicitly quitting
  mainWindow.on("close", (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  loadPrimaryOrFallback(mainWindow);
}

function createTray() {
  const iconFile = fs.existsSync(TRAY_ICON_PATH) ? TRAY_ICON_PATH : ICON_PATH;
  if (!fs.existsSync(iconFile)) return;

  const trayImg = nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 });
  tray = new Tray(trayImg);
  tray.setToolTip("CuraTech Pharmacy ERP");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Open CuraTech Pharmacy",
      click: () => {
        if (!mainWindow) createWindow();
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: "Reconnect to Live Vercel Portal",
      click: () => {
        if (mainWindow) {
          loadPrimaryOrFallback(mainWindow, false);
          mainWindow.show();
        }
      },
    },
    {
      label: "Open Web Portal in Browser",
      click: () => {
        shell.openExternal(REMOTE_URL);
      },
    },
    { type: "separator" },
    {
      label: "About CuraTech Desktop",
      click: () => {
        dialog.showMessageBox({
          type: "info",
          title: "CuraTech Pharmacy Desktop",
          message: "CuraTech Pharmacy Management System",
          detail: `Version: ${app.getVersion()}\nPortal: ${REMOTE_URL}`,
        });
      },
    },
    {
      label: "Quit CuraTech",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
    }
  });
  tray.on("double-click", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId(appConfig.appId || "com.curatech.pharmacy");
  createWindow();
  createTray();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" && isQuitting) {
    app.quit();
  }
});
