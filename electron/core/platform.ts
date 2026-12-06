import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { app, Notification, shell } from "electron";

export function bringAntigravityToFront(): void {
  if (process.platform === "darwin") {
    const bundleIDs = ["com.google.antigravity", "com.google.antigravity-ide"];
    const tryNext = (i: number) => {
      if (i >= bundleIDs.length) return;
      execFile("open", ["-b", bundleIDs[i]], (err) => {
        if (err) tryNext(i + 1);
      });
    };
    tryNext(0);
    return;
  }

  if (process.platform === "win32") {
    // Focus an existing Antigravity window, or launch it from common Windows install paths.
    const ps = `
$p = Get-Process | Where-Object { $_.ProcessName -match 'antigravity' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if ($p) {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinFocus {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
}
"@
  [WinFocus]::ShowWindowAsync($p.MainWindowHandle, 9) | Out-Null
  [WinFocus]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
  exit 0
}
exit 1
`;
    execFile("powershell.exe", ["-NoProfile", "-Command", ps], { windowsHide: true }, (err) => {
      if (!err) return;
      const localAppData = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
      const candidates = [
        path.join(localAppData, "Programs", "Antigravity", "Antigravity.exe"),
        path.join(localAppData, "Antigravity", "Antigravity.exe"),
      ];
      for (const exe of candidates) {
        if (fs.existsSync(exe)) {
          void shell.openPath(exe);
          return;
        }
      }
    });
  }
}

export function showSystemNotification(title: string, body: string): void {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: false });
  n.show();
}

export function getLaunchAtLogin(): boolean {
  try {
    return app.getLoginItemSettings().openAtLogin;
  } catch {
    return false;
  }
}

export function setLaunchAtLogin(enabled: boolean): boolean {
  try {
    app.setLoginItemSettings({ openAtLogin: enabled });
  } catch {
    // Ignore on unsupported environments.
  }
  return getLaunchAtLogin();
}
