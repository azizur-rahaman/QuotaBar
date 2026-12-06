import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { describe, expect, it } from "vitest";
import { AccountFileStore } from "../electron/core/accountStore";
import {
  differs,
  groupEffectiveFraction,
  looksLikeDifferentAccount,
  percent,
  projectedFraction,
  resetAlerts,
  resetDate,
  snapshotEffectiveFraction,
  snapshotWindowFraction,
  thresholdAlerts,
} from "../electron/core/quotaLogic";
import { browserProfileRoots, parseBrowserPreferences } from "../electron/core/profileLookup";
import { extractEmailFromLog, parseUsageJSON, UsageParseError } from "../electron/core/usageParser";
import { QuotaSnapshot } from "../src/shared/types";

const sampleJSON = JSON.stringify({
  conversation_id: "",
  status: "SUCCESS",
  response: "...",
  command: {
    name: "usage",
    data: {
      groups: [
        {
          name: "Gemini Models",
          buckets: [
            {
              id: "gemini-weekly",
              name: "Weekly Limit Remaining",
              window: "weekly",
              remaining_fraction: 0.0097,
              reset_time: "2026-12-08T06:15:33Z",
            },
            {
              id: "gemini-5h",
              name: "Five Hour Limit Remaining",
              window: "5h",
              remaining_fraction: 1,
              reset_time: "2026-12-05T10:05:35Z",
            },
          ],
        },
        {
          name: "Claude and GPT models",
          buckets: [
            {
              id: "3p-weekly",
              name: "Weekly Limit Remaining",
              window: "weekly",
              remaining_fraction: 0.898,
              reset_time: "2026-12-12T05:03:08Z",
            },
            {
              id: "3p-5h",
              name: "Five Hour Limit Remaining",
              window: "5h",
              remaining_fraction: 0.796,
              reset_time: "2026-12-05T10:03:08Z",
            },
          ],
        },
      ],
    },
  },
});

const t0 = new Date("2026-12-05T05:05:00Z");

function cloneReplacing(
  snap: QuotaSnapshot,
  id: string,
  patch: { remainingFraction?: number; resetTime?: string | null; disabled?: boolean; fetchedAt?: string }
): QuotaSnapshot {
  return {
    fetchedAt: patch.fetchedAt ?? snap.fetchedAt,
    groups: snap.groups.map((g) => ({
      ...g,
      buckets: g.buckets.map((b) =>
        b.id === id
          ? {
              ...b,
              remainingFraction: patch.remainingFraction ?? b.remainingFraction,
              resetTime: patch.resetTime !== undefined ? patch.resetTime : b.resetTime,
              disabled: patch.disabled ?? b.disabled,
            }
          : b
      ),
    })),
  };
}

describe("QuotaBar core", () => {
  it("parses groups, buckets, and leading CLI noise", () => {
    const snap = parseUsageJSON("Update available!\n" + sampleJSON, t0);
    expect(snap.groups).toHaveLength(2);
    expect(snap.groups[0].name).toBe("Gemini Models");
    expect(snap.groups[1].buckets[1].remainingFraction).toBe(0.796);
  });

  it("throws on non-SUCCESS status", () => {
    expect(() => parseUsageJSON('{"status":"ERROR","response":"not signed in"}', t0)).toThrow(
      UsageParseError
    );
  });

  it("computes effective and per-window fractions", () => {
    const snap = parseUsageJSON(sampleJSON, t0);
    expect(groupEffectiveFraction(snap.groups[0], t0.getTime(), false)).toBeCloseTo(0.0097);
    expect(snapshotEffectiveFraction(snap, t0.getTime(), false)).toBeCloseTo(0.0097);
    expect(percent(groupEffectiveFraction(snap.groups[1], t0.getTime(), false))).toBe("80%");
    expect(snapshotWindowFraction(snap, "5h", t0.getTime(), false)).toBe(0.796);
    expect(snapshotWindowFraction(snap, "weekly", t0.getTime(), false)).toBe(0.0097);
  });

  it("projects past resets to 100% and ignores disabled buckets for 5h", () => {
    const snap = parseUsageJSON(sampleJSON, t0);
    const later = Date.parse("2026-12-09T00:00:00Z");
    expect(groupEffectiveFraction(snap.groups[0], later, true)).toBe(1);

    const disabledSnap = cloneReplacing(snap, "3p-5h", {
      disabled: true,
      remainingFraction: 1,
    });
    expect(projectedFraction(disabledSnap.groups[1].buckets[1], t0.getTime())).toBe(0);
    expect(snapshotWindowFraction(disabledSnap, "5h", t0.getTime(), true)).toBe(1);
  });

  it("detects mismatch and differs accurately", () => {
    const a = parseUsageJSON(sampleJSON, t0);
    const b = cloneReplacing(a, "gemini-weekly", {
      remainingFraction: 0.9,
      fetchedAt: new Date(t0.getTime() + 900_000).toISOString(),
    });
    expect(looksLikeDifferentAccount(a, b)).toBe(true);

    const normal = cloneReplacing(a, "3p-5h", {
      remainingFraction: 0.7,
      fetchedAt: new Date(t0.getTime() + 900_000).toISOString(),
    });
    expect(looksLikeDifferentAccount(a, normal)).toBe(false);

    const drifted = cloneReplacing(a, "gemini-5h", {
      resetTime: "2026-12-05T10:15:35Z",
    });
    expect(differs(a, drifted)).toBe(false);
    expect(differs(a, cloneReplacing(a, "3p-weekly", { remainingFraction: 0.5 }))).toBe(true);
  });

  it("generates threshold and reset alerts", () => {
    const snap = parseUsageJSON(sampleJSON, t0);
    const alerts = thresholdAlerts(snap, "Work", "k");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].key.endsWith("|0.05")).toBe(true);

    const resetMs = Date.parse("2026-12-05T10:03:08Z");
    expect(resetAlerts(snap, "Work", "k", resetMs - 60_000, resetMs + 60_000)).toHaveLength(1);
    expect(resetAlerts(snap, "Work", "k", resetMs + 60_000, resetMs + 120_000)).toHaveLength(0);
  });

  it("extracts email from agy log output and browser Preferences", () => {
    const log = `
I1205 11:55:38.443655 1 server_oauth.go:221] applyAuthResult: email=user@example.com, authMethod=consumer
I1205 11:55:38.443676 1 server_oauth.go:226] OAuth: authenticated successfully as user@example.com
`;
    expect(extractEmailFromLog(log)).toBe("user@example.com");
    expect(extractEmailFromLog("no user")).toBeNull();

    const profiles = parseBrowserPreferences(
      JSON.stringify({
        account_info: [
          { email: "Alice@Gmail.com", full_name: "Alice Example", picture_url: "https://lh3.googleusercontent.com/a/abc" },
          { email: "bob@gmail.com", given_name: "Bob" },
        ],
      })
    );
    expect(profiles["alice@gmail.com"]?.fullName).toBe("Alice Example");
    expect(profiles["alice@gmail.com"]?.pictureURL).toBe("https://lh3.googleusercontent.com/a/abc");
    expect(profiles["bob@gmail.com"]?.fullName).toBe("Bob");
  });

  it("builds Windows and macOS browser preference roots", () => {
    const norm = (s: string) => s.replace(/\\/g, "/");
    const winRoots = browserProfileRoots("win32", "C:\\Users\\Me", "C:\\Users\\Me\\AppData\\Local");
    expect(winRoots.some((r) => norm(r).includes("Google/Chrome"))).toBe(true);
    expect(winRoots.some((r) => norm(r).includes("Edge"))).toBe(true);

    const macRoots = browserProfileRoots("darwin", "/Users/me");
    expect(macRoots.some((r) => norm(r).includes("Library/Application Support/Google/Chrome"))).toBe(true);
  });

  it("round-trips accounts and settings on disk", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quotabar-test-"));
    const store = new AccountFileStore(dir);
    const snap = parseUsageJSON(sampleJSON, t0);
    store.saveAccounts({
      activeAccountID: "1",
      accounts: [
        {
          id: "1",
          email: "me@x.com",
          label: "Work",
          tier: "Pro",
          avatarURL: "https://example.com/a.png",
          lastSnapshot: snap,
        },
      ],
    });
    const loaded = store.loadAccounts();
    expect(loaded.activeAccountID).toBe("1");
    expect(loaded.accounts[0].avatarURL).toBe("https://example.com/a.png");

    const now = new Date();
    expect(resetDate(now.getTime(), now.getTime()).startsWith("Today,")).toBe(true);
  });
});
