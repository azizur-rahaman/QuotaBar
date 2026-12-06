import { contextBridge, ipcRenderer } from "electron";
import { Account, AccountTier, AppStateSnapshot, QuotaBarBridge } from "../src/shared/types";

const bridge: QuotaBarBridge = {
  getState: () => ipcRenderer.invoke("state:get"),
  onStateChange: (cb: (state: AppStateSnapshot) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: AppStateSnapshot) => cb(state);
    ipcRenderer.on("state:changed", listener);
    return () => ipcRenderer.removeListener("state:changed", listener);
  },
  refresh: () => ipcRenderer.invoke("quota:refresh"),
  refreshIfStale: () => ipcRenderer.invoke("quota:refreshIfStale"),
  addAccount: (input: { email: string; label: string; tier: AccountTier; makeActive: boolean }) =>
    ipcRenderer.invoke("accounts:add", input),
  updateAccount: (account: Account) => ipcRenderer.invoke("accounts:update", account),
  deleteAccount: (id: string) => ipcRenderer.invoke("accounts:delete", id),
  markActive: (id: string) => ipcRenderer.invoke("accounts:markActive", id),
  beginSwitch: (id: string) => ipcRenderer.invoke("switch:begin", id),
  cancelSwitch: () => ipcRenderer.invoke("switch:cancel"),
  confirmSwitchManually: () => ipcRenderer.invoke("switch:confirmManual"),
  openAccountsWindow: () => ipcRenderer.invoke("window:accounts"),
  openAntigravity: () => ipcRenderer.invoke("platform:openAntigravity"),
  openExternal: (url: string) => ipcRenderer.invoke("platform:openExternal", url),
  setLaunchAtLogin: (enabled: boolean) => ipcRenderer.invoke("platform:launchAtLogin", enabled),
  closeCurrentWindow: () => ipcRenderer.invoke("window:close"),
  quitApp: () => ipcRenderer.invoke("app:quit"),
};

contextBridge.exposeInMainWorld("quotaBar", bridge);
