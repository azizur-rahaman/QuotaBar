import { QuotaBucket, QuotaGroup, QuotaSnapshot } from "../../src/shared/types";

export class UsageParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageParseError";
  }
}

interface RawBucket {
  id: string;
  name?: string;
  window?: string;
  disabled?: boolean;
  remaining_fraction?: number;
  reset_time?: string;
}

interface RawGroup {
  name: string;
  buckets?: RawBucket[];
}

interface RawRoot {
  status?: string;
  response?: string;
  command?: {
    data?: {
      groups?: RawGroup[];
    };
  };
}

export function parseUsageJSON(rawText: string, now: Date = new Date()): QuotaSnapshot {
  const idx = rawText.indexOf("{");
  if (idx === -1) throw new UsageParseError("Could not read `agy usage` output.");
  let root: RawRoot;
  try {
    root = JSON.parse(rawText.slice(idx)) as RawRoot;
  } catch {
    throw new UsageParseError("Could not read `agy usage` output.");
  }

  if (root.status && root.status !== "SUCCESS") {
    throw new UsageParseError(`agy usage failed: ${(root.response ?? root.status).trim()}`);
  }

  const groups: QuotaGroup[] = (root.command?.data?.groups ?? [])
    .map((g): QuotaGroup => {
      const buckets: QuotaBucket[] = (g.buckets ?? []).map((b) => {
        const parsedReset = b.reset_time ? Date.parse(b.reset_time) : NaN;
        const frac = Math.min(Math.max(b.remaining_fraction ?? 0, 0), 1);
        return {
          id: b.id,
          name: b.name ?? b.id,
          window: b.window ?? "",
          remainingFraction: frac,
          resetTime: Number.isNaN(parsedReset) ? null : new Date(parsedReset).toISOString(),
          disabled: Boolean(b.disabled),
        };
      });
      return { name: g.name, buckets };
    })
    .filter((g) => g.buckets.length > 0);

  if (groups.length === 0) {
    throw new UsageParseError("No quota groups returned (signed out?).");
  }

  return { groups, fetchedAt: now.toISOString() };
}

export function extractEmailFromLog(text: string): string | null {
  const patterns = [
    /OAuth:\s*authenticated successfully as\s+([^\s,;]+@[^\s,;]+)/gi,
    /applyAuthResult:\s*email=([^\s,;]+@[^\s,;]+)/gi,
  ];
  for (const re of patterns) {
    let lastMatch: string | null = null;
    for (const m of text.matchAll(re)) {
      const candidate = m[1]?.trim();
      if (candidate && candidate.includes("@")) lastMatch = candidate;
    }
    if (lastMatch) return lastMatch;
  }
  return null;
}
