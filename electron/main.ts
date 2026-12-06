import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, ipcMain, Menu, nativeTheme, net, protocol, screen, shell, Tray } from "electron";
import { pathToFileURL } from "node:url";
import { AppStateController } from "./appState";
import { bringAntigravityToFront } from "./core/platform";
import { percent, snapshotEffectiveFraction, snapshotWindowFraction } from "./core/quotaLogic";
import { buildTrayIcon } from "./core/trayIcon";
import { Account, AccountTier, AppStateSnapshot } from "../src/shared/types";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const isDev = process.env.ELECTRON_DEV === "1";
const outDir = path.resolve(__dirname, "..", "..", "out");

let tray: Tray | null = null;
let popoverWin: BrowserWindow | null = null;
let accountsWin: BrowserWindow | null = null;
let switchWin: BrowserWindow | null = null;
let controller: AppStateController;

function viewURL(view: "popover" | "accounts" | "switch"): string {
  if (isDev) return `http://localhost:3190/?view=${view}`;
  return `app://quotabar/index.html?view=${view}`;
}

function registerAppProtocol(): void {
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    let relPath = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (!relPath) relPath = "index.html";
    let filePath = path.resolve(outDir, relPath);
    if (!filePath.startsWith(outDir + path.sep)) {
      filePath = path.join(outDir, "index.html");
    } else if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const htmlFallback = path.resolve(outDir, relPath, "index.html");
      filePath =
        htmlFallback.startsWith(outDir + path.sep) && fs.existsSync(htmlFallback)
          ? htmlFallback
          : path.join(outDir, "index.html");
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });
}

function secureWebPreferences(): Electron.WebPreferences {
  return {
    preload: path.join(__dirname, "preload.js"),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}

function hardenWindow(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, targetUrl) => {
    const allowedPrefix = isDev ? "http://localhost:3190/" : "app://quotabar/";
    if (!targetUrl.startsWith(allowedPrefix)) {
      event.preventDefault();
    }
  });
}

function updateTrayDisplay(state: AppStateSnapshot): void {
  if (!tray) return;
  const now = Date.now();
  const snap = state.live;
  const eff = snap ? snapshotEffectiveFraction(snap, now, true) : null;
  const f5h = snap ? snapshotWindowFraction(snap, "5h", now, true) : null;
  const fwk = snap ? snapshotWindowFraction(snap, "weekly", now, true) : null;

  tray.setImage(buildTrayIcon(eff, process.platform));

  let title = "";
  let tooltip = "QuotaBar — Antigravity Multi-Account Quota";
  if (f5h !== null && fwk !== null) {
    const q = state.mismatchPending ? "?" : "";
    title = ` 5h ${percent(f5h)} · Wk ${percent(fwk)}${q}`;
    tooltip = `QuotaBar — 5-hour: ${percent(f5h)} | Weekly: ${percent(fwk)}`;
  } else if (eff !== null) {
    const q = state.mismatchPending ? "?" : "";
    title = ` ${percent(eff)}${q}`;
    tooltip = `QuotaBar — ${percent(eff)} remaining`;
  } else if (state.lastError) {
    title = " !";
    tooltip = `QuotaBar — ${state.lastError}`;
  } else {
    title = " …";
  }

  if (process.platform === "darwin") {
    tray.setTitle(title, { fontType: "monospacedDigit" });
  }
  tray.setToolTip(tooltip);
}

function createPopoverWindow(): BrowserWindow {
  const isMac = process.platform === "darwin";
  const win = new BrowserWindow({
    width: 390,
    height: 540,
    show: false,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: isMac,
    vibrancy: isMac ? "popover" : undefined,
    visualEffectState: isMac ? "active" : undefined,
    backgroundColor: isMac ? "#00000000" : nativeTheme.shouldUseDarkColors ? "#18181b" : "#f8fafc",
    webPreferences: secureWebPreferences(),
  });
  hardenWindow(win);
  void win.loadURL(viewURL("popover"));
  win.on("blur", () => {
    if (!win.webContents.isDevToolsOpened()) win.hide();
  });
  return win;
}

function positionAndTogglePopover(): void {
  if (!popoverWin || popoverWin.isDestroyed()) popoverWin = createPopoverWindow();
  if (popoverWin.isVisible()) {
    popoverWin.hide();
    return;
  }

  if (tray) {
    const trayBounds = tray.getBounds();
    const winBounds = popoverWin.getBounds();
    const display = screen.getDisplayNearestPoint({ x: trayBounds.x, y: trayBounds.y });
    const area = display.workArea;

    let x = Math.round(trayBounds.x + trayBounds.width / 2 - winBounds.width / 2);
    x = Math.max(area.x + 8, Math.min(x, area.x + area.width - winBounds.width - 8));

    let y: number;
    if (process.platform === "darwin") {
      y = Math.round(trayBounds.y + trayBounds.height + 4);
    } else {
      // Windows taskbar can be bottom, top, left, or right; anchor cleanly inside workArea.
      y =
        trayBounds.y > area.y + area.height / 2
          ? Math.round(trayBounds.y - winBounds.height - 6)
          : Math.round(trayBounds.y + trayBounds.height + 6);
      y = Math.max(area.y + 8, Math.min(y, area.y + area.height - winBounds.height - 8));
    }
    popoverWin.setPosition(x, y, false);
  }

  popoverWin.show();
  popoverWin.focus();
  void controller.refreshIfStale();
}

function openAccountsWindow(): void {
  if (accountsWin && !accountsWin.isDestroyed()) {
    accountsWin.show();
    accountsWin.focus();
    return;
  }
  accountsWin = new BrowserWindow({
    title: "QuotaBar — Accounts & Credits",
    width: 650,
    height: 660,
    minWidth: 560,
    minHeight: 480,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#111827" : "#f8fafc",
    webPreferences: secureWebPreferences(),
  });
  hardenWindow(accountsWin);
  accountsWin.setMenuBarVisibility(false);
  void accountsWin.loadURL(viewURL("accounts"));
  accountsWin.on("closed", () => {
    accountsWin = null;
  });
}

function openSwitchWindow(): void {
  if (switchWin && !switchWin.isDestroyed()) {
    switchWin.show();
    switchWin.focus();
    return;
  }
  switchWin = new BrowserWindow({
    title: "Switch Account",
    width: 450,
    height: 410,
    resizable: false,
    minimizable: false,
    maximizable: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#111827" : "#f8fafc",
    webPreferences: secureWebPreferences(),
  });
  hardenWindow(switchWin);
  switchWin.setMenuBarVisibility(false);
  void switchWin.loadURL(viewURL("switch"));
  switchWin.on("closed", () => {
    switchWin = null;
  });
}

function broadcastState(state: AppStateSnapshot): void {
  updateTrayDisplay(state);
  for (const win of [popoverWin, accountsWin, switchWin]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send("state:changed", state);
    }
  }
}

function registerIPC(): void {
  ipcMain.handle("state:get", () => controller.getState());
  ipcMain.handle("quota:refresh", () => controller.refresh());
  ipcMain.handle("quota:refreshIfStale", () => controller.refreshIfStale());
  ipcMain.handle(
    "accounts:add",
    (_e, input: { email: string; label: string; tier: AccountTier; makeActive: boolean }) =>
      controller.addAccount(input)
  );
  ipcMain.handle("accounts:update", (_e, acct: Account) => controller.updateAccount(acct));
  ipcMain.handle("accounts:delete", (_e, id: string) => controller.deleteAccount(id));
  ipcMain.handle("accounts:markActive", (_e, id: string) => controller.markActive(id));
  ipcMain.handle("switch:begin", (_e, id: string) => {
    controller.beginSwitch(id);
    if (popoverWin?.isVisible()) popoverWin.hide();
    openSwitchWindow();
  });
  ipcMain.handle("switch:cancel", () => controller.cancelSwitch());
  ipcMain.handle("switch:confirmManual", () => controller.confirmSwitchManually());
  ipcMain.handle("window:accounts", () => {
    if (popoverWin?.isVisible()) popoverWin.hide();
    openAccountsWindow();
  });
  ipcMain.handle("platform:openAntigravity", () => bringAntigravityToFront());
  ipcMain.handle("platform:openExternal", (_e, rawUrl: string) => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === "https:" && parsed.hostname === "azizurrahaman.com") {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore invalid URLs.
    }
  });
  ipcMain.handle("platform:launchAtLogin", (_e, enabled: boolean) => controller.updateLaunchAtLogin(enabled));
  ipcMain.handle("window:close", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });
  ipcMain.handle("app:quit", () => app.quit());
}

app.setName("QuotaBar");
if (process.platform === "win32") {
  app.setAppUserModelId("com.azizur.quotabar");
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    openAccountsWindow();
  });

  app.whenReady().then(() => {
    if (process.platform === "darwin" && app.dock) {
      app.dock.hide();
    }
    if (!isDev) registerAppProtocol();

    controller = new AppStateController(app.getPath("userData"));
    registerIPC();

    tray = new Tray(buildTrayIcon(null, process.platform));
    tray.on("click", () => positionAndTogglePopover());
    tray.on("right-click", () => {
      const ctx = Menu.buildFromTemplate([
        { label: "Open QuotaBar", click: () => positionAndTogglePopover() },
        { label: "All Accounts & Credits…", click: () => openAccountsWindow() },
        { label: "Refresh Now", click: () => void controller.refresh() },
        { type: "separator" },
        { label: "Quit QuotaBar", click: () => app.quit() },
      ]);
      tray?.popUpContextMenu(ctx);
    });

    popoverWin = createPopoverWindow();
    controller.subscribe(broadcastState);
    updateTrayDisplay(controller.getState());
    controller.start();
  });

  app.on("window-all-closed", () => {
    // Keep the tray app alive when all windows are closed on both macOS and Windows.
  });

  app.on("before-quit", () => {
    controller?.stop();
  });
}
