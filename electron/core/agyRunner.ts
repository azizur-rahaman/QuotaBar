import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { UsageFetchResult } from "../../src/shared/types";
import { extractEmailFromLog, parseUsageJSON } from "./usageParser";

export function candidateAgyPaths(
  platform: NodeJS.Platform = process.platform,
  home: string = os.homedir(),
  localAppData: string = process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local")
): string[] {
  if (platform === "win32") {
    return [
      path.join(home, ".local", "bin", "agy.exe"),
      path.join(home, ".local", "bin", "agy.cmd"),
      path.join(localAppData, "Programs", "Antigravity", "bin", "agy.exe"),
      path.join(localAppData, "Programs", "Antigravity", "agy.exe"),
      path.join(localAppData, "Antigravity", "agy.exe"),
    ];
  }
  return [
    path.join(home, ".local", "bin", "agy"),
    "/opt/homebrew/bin/agy",
    "/usr/local/bin/agy",
  ];
}

function resolveFromPath(cmd: string): Promise<string | null> {
  const finder = process.platform === "win32" ? "where" : "which";
  return new Promise((resolve) => {
    execFile(finder, [cmd], { timeout: 3000, windowsHide: true }, (err, stdout) => {
      if (err || !stdout) return resolve(null);
      const first = stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
      resolve(first ?? null);
    });
  });
}

export async function locateAgy(): Promise<string | null> {
  for (const candidate of candidateAgyPaths()) {
    try {
      fs.accessSync(candidate, process.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK);
      return candidate;
    } catch {
      // Try next candidate.
    }
  }
  return resolveFromPath(process.platform === "win32" ? "agy.exe" : "agy");
}

export async function fetchUsage(timeoutMs: number = 30_000): Promise<UsageFetchResult> {
  const agyPath = await locateAgy();
  if (!agyPath) {
    throw new Error(
      process.platform === "win32"
        ? "Antigravity CLI (agy.exe) not found in PATH or %USERPROFILE%\\.local\\bin."
        : "Antigravity CLI (agy) not found in ~/.local/bin or PATH."
    );
  }

  const logPath = path.join(os.tmpdir(), `quotabar-agy-${crypto.randomUUID()}.log`);
  const extraBin = path.dirname(agyPath);
  const sep = process.platform === "win32" ? ";" : ":";
  const basePath =
    process.platform === "win32"
      ? process.env.PATH ?? ""
      : `${extraBin}:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH ?? ""}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: process.platform === "win32" ? `${extraBin}${sep}${basePath}` : basePath,
    NO_COLOR: "1",
  };

  const cleanup = () => {
    try {
      fs.unlinkSync(logPath);
    } catch {
      // Ignore cleanup errors.
    }
  };

  return new Promise<UsageFetchResult>((resolve, reject) => {
    const child = execFile(
      agyPath,
      ["--log-file", logPath, "usage", "--json"],
      {
        env,
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        let logText = "";
        try {
          logText = fs.readFileSync(logPath, "utf8");
        } catch {
          // Log file is optional.
        }
        cleanup();

        if (err && (!stdout || stdout.trim().length === 0)) {
          if ((err as NodeJS.ErrnoException & { killed?: boolean }).killed) {
            return reject(new Error("agy usage timed out."));
          }
          const msg = (stderr || err.message || "agy usage failed").trim();
          return reject(new Error(msg));
        }

        try {
          const snapshot = parseUsageJSON(stdout);
          const detectedEmail = logText ? extractEmailFromLog(logText) : null;
          resolve({ snapshot, detectedEmail });
        } catch (parseErr) {
          reject(parseErr instanceof Error ? parseErr : new Error(String(parseErr)));
        }
      }
    );
    child.stdin?.end();
  });
}
