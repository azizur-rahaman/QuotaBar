import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GoogleProfileInfo } from "../../src/shared/types";

interface BrowserPreferences {
  account_info?: Array<{
    email?: string;
    full_name?: string;
    given_name?: string;
    picture_url?: string;
  }>;
}

export function parseBrowserPreferences(rawText: string): Record<string, GoogleProfileInfo> {
  let prefs: BrowserPreferences;
  try {
    prefs = JSON.parse(rawText) as BrowserPreferences;
  } catch {
    return {};
  }

  const out: Record<string, GoogleProfileInfo> = {};
  for (const entry of prefs.account_info ?? []) {
    const email = entry.email?.trim();
    if (!email || !email.includes("@")) continue;
    const fullName = entry.full_name?.trim() || entry.given_name?.trim() || null;
    const pictureURL = entry.picture_url?.trim() || null;
    out[email.toLowerCase()] = { email, fullName, pictureURL };
  }
  return out;
}

export function browserProfileRoots(
  platform: NodeJS.Platform = process.platform,
  home: string = os.homedir(),
  localAppData: string = process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local")
): string[] {
  if (platform === "win32") {
    return [
      path.join(home, ".gemini", "antigravity-browser-profile"),
      path.join(localAppData, "Google", "Chrome", "User Data"),
      path.join(localAppData, "Microsoft", "Edge", "User Data"),
      path.join(localAppData, "BraveSoftware", "Brave-Browser", "User Data"),
      path.join(localAppData, "Chromium", "User Data"),
    ];
  }
  if (platform === "darwin") {
    const appSupport = path.join(home, "Library", "Application Support");
    return [
      path.join(home, ".gemini", "antigravity-browser-profile"),
      path.join(appSupport, "Google", "Chrome"),
      path.join(appSupport, "BraveSoftware", "Brave-Browser"),
      path.join(appSupport, "Microsoft Edge"),
      path.join(appSupport, "Arc", "User Data"),
      path.join(appSupport, "Chromium"),
    ];
  }
  const configDir = path.join(home, ".config");
  return [
    path.join(home, ".gemini", "antigravity-browser-profile"),
    path.join(configDir, "google-chrome"),
    path.join(configDir, "chromium"),
    path.join(configDir, "BraveSoftware", "Brave-Browser"),
  ];
}

export function loadLocalProfiles(): Record<string, GoogleProfileInfo> {
  const merged: Record<string, GoogleProfileInfo> = {};
  for (const root of browserProfileRoots()) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const prefsPath = path.join(root, entry.name, "Preferences");
      try {
        const raw = fs.readFileSync(prefsPath, "utf8");
        const parsed = parseBrowserPreferences(raw);
        for (const [k, v] of Object.entries(parsed)) {
          const prev = merged[k];
          merged[k] = {
            email: v.email,
            fullName: v.fullName ?? prev?.fullName ?? null,
            pictureURL: v.pictureURL ?? prev?.pictureURL ?? null,
          };
        }
      } catch {
        // Skip unreadable or missing Preferences files.
      }
    }
  }
  return merged;
}
