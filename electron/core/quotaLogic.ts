import { QuotaBucket, QuotaGroup, QuotaSnapshot } from "../../src/shared/types";

export const THRESHOLDS = [0.1, 0.05] as const;

export interface QuotaAlert {
  key: string;
  title: string;
  body: string;
}

export function projectedFraction(bucket: QuotaBucket, nowMs: number = Date.now()): number {
  if (bucket.disabled) return 0;
  if (bucket.resetTime) {
    const r = Date.parse(bucket.resetTime);
    if (!Number.isNaN(r) && r <= nowMs) return 1;
  }
  return bucket.remainingFraction;
}

export function shortWindowName(bucket: QuotaBucket): string {
  if (bucket.window === "5h") return "5-hour";
  if (bucket.window === "weekly") return "Weekly";
  return bucket.name || bucket.id;
}

export function shortGroupName(groupName: string): string {
  const lower = groupName.toLowerCase();
  if (lower.includes("gemini")) return "Gemini";
  if (lower.includes("claude") || lower.includes("gpt")) return "Claude/GPT";
  return groupName;
}

export function limitingBucket(
  group: QuotaGroup,
  nowMs: number = Date.now(),
  projected: boolean = true
): QuotaBucket | null {
  const active = group.buckets.filter((b) => !b.disabled);
  const pool = active.length > 0 ? active : group.buckets;
  if (pool.length === 0) return null;
  return pool.reduce((best, b) => {
    const fb = projected ? projectedFraction(b, nowMs) : b.remainingFraction;
    const fBest = projected ? projectedFraction(best, nowMs) : best.remainingFraction;
    return fb < fBest ? b : best;
  });
}

export function groupEffectiveFraction(
  group: QuotaGroup,
  nowMs: number = Date.now(),
  projected: boolean = true
): number {
  const b = limitingBucket(group, nowMs, projected);
  if (!b) return 1;
  return projected ? projectedFraction(b, nowMs) : b.remainingFraction;
}

export function snapshotEffectiveFraction(
  snap: QuotaSnapshot,
  nowMs: number = Date.now(),
  projected: boolean = true
): number {
  if (snap.groups.length === 0) return 1;
  return Math.min(...snap.groups.map((g) => groupEffectiveFraction(g, nowMs, projected)));
}

export function snapshotWindowFraction(
  snap: QuotaSnapshot,
  window: string,
  nowMs: number = Date.now(),
  projected: boolean = true
): number | null {
  const vals = snap.groups
    .flatMap((g) => g.buckets)
    .filter((b) => b.window === window && !b.disabled)
    .map((b) => (projected ? projectedFraction(b, nowMs) : b.remainingFraction));
  return vals.length > 0 ? Math.min(...vals) : null;
}

export function allBuckets(snap: QuotaSnapshot): QuotaBucket[] {
  return snap.groups.flatMap((g) => g.buckets);
}

export function findBucket(snap: QuotaSnapshot, id: string): QuotaBucket | undefined {
  for (const g of snap.groups) {
    const found = g.buckets.find((b) => b.id === id);
    if (found) return found;
  }
  return undefined;
}

export function looksLikeDifferentAccount(
  previous: QuotaSnapshot,
  current: QuotaSnapshot,
  tolerance: number = 0.05
): boolean {
  const nowMs = Date.parse(current.fetchedAt);
  for (const old of allBuckets(previous)) {
    const next = findBucket(current, old.id);
    if (!next) continue;
    const oldResetMs = old.resetTime ? Date.parse(old.resetTime) : null;
    const resetPassed = oldResetMs !== null ? oldResetMs <= nowMs + 60_000 : true;
    if (!resetPassed && next.remainingFraction > old.remainingFraction + tolerance) return true;

    if (
      old.window === "weekly" &&
      old.remainingFraction < 0.999 &&
      next.remainingFraction < 0.999 &&
      old.resetTime &&
      next.resetTime &&
      !resetPassed
    ) {
      const o = Date.parse(old.resetTime);
      const n = Date.parse(next.resetTime);
      if (n < o - 3_600_000) return true;
    }
  }
  return false;
}

export function differs(baseline: QuotaSnapshot, current: QuotaSnapshot): boolean {
  const ids = new Set([
    ...allBuckets(baseline).map((b) => b.id),
    ...allBuckets(current).map((b) => b.id),
  ]);
  for (const id of ids) {
    const a = findBucket(baseline, id);
    const b = findBucket(current, id);
    if (!a || !b) return true;
    if (a.disabled !== b.disabled) return true;
    if (a.remainingFraction >= 0.999 && b.remainingFraction >= 0.999) continue;
    if (Math.abs(a.remainingFraction - b.remainingFraction) > 0.005) return true;
    if ((a.remainingFraction >= 0.999) !== (b.remainingFraction >= 0.999)) return true;
    if (a.remainingFraction < 0.999 && b.remainingFraction < 0.999 && a.resetTime && b.resetTime) {
      if (Math.abs(Date.parse(a.resetTime) - Date.parse(b.resetTime)) > 120_000) return true;
    }
  }
  return false;
}

export function percent(f: number): string {
  return `${Math.round(f * 100)}%`;
}

export function relative(isoOrMs: string | number, fromMs: number = Date.now()): string {
  const targetMs = typeof isoOrMs === "string" ? Date.parse(isoOrMs) : isoOrMs;
  const s = Math.floor((targetMs - fromMs) / 1000);
  if (s <= 0) return "now";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `in ${d}d ${h}h`;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${Math.max(m, 1)}m`;
}

export function ago(isoOrMs: string | number, fromMs: number = Date.now()): string {
  const targetMs = typeof isoOrMs === "string" ? Date.parse(isoOrMs) : isoOrMs;
  const s = Math.floor((fromMs - targetMs) / 1000);
  if (s < 60) return "just now";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ${m}m ago`;
  return `${m}m ago`;
}

export function resetDate(isoOrMs: string | number, fromMs: number = Date.now()): string {
  const target = new Date(typeof isoOrMs === "string" ? Date.parse(isoOrMs) : isoOrMs);
  const now = new Date(fromMs);
  const timeStr = target.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(target, now)) return `Today, ${timeStr}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(target, tomorrow)) return `Tomorrow, ${timeStr}`;

  const dateStr = target.toLocaleDateString([], { month: "short", day: "numeric" });
  return `${dateStr}, ${timeStr}`;
}

export function thresholdAlerts(
  snapshot: QuotaSnapshot,
  accountName: string,
  accountKey: string
): QuotaAlert[] {
  const fetchedMs = Date.parse(snapshot.fetchedAt);
  const out: QuotaAlert[] = [];
  for (const g of snapshot.groups) {
    const b = limitingBucket(g, fetchedMs, false);
    if (!b || b.disabled) continue;
    const f = b.remainingFraction;
    const crossed = THRESHOLDS.filter((t) => f <= t).sort((a, z) => a - z)[0];
    if (crossed === undefined) continue;
    const windowKey = b.resetTime ? String(Math.floor(Date.parse(b.resetTime) / 600_000)) : "none";
    const key = `thr|${accountKey}|${b.id}|${windowKey}|${crossed}`;
    const resetMsg = b.resetTime ? ` Resets ${relative(b.resetTime, fetchedMs)}.` : "";
    out.push({
      key,
      title: `${shortGroupName(g.name)} at ${percent(f)} — ${accountName}`,
      body: `${shortWindowName(b)} limit is ${percent(f)} remaining.${resetMsg}`,
    });
  }
  return out;
}

export function resetAlerts(
  snapshot: QuotaSnapshot,
  accountName: string,
  accountKey: string,
  sinceMs: number,
  nowMs: number
): QuotaAlert[] {
  const out: QuotaAlert[] = [];
  for (const g of snapshot.groups) {
    for (const b of g.buckets) {
      if (b.disabled || b.remainingFraction >= 0.95 || !b.resetTime) continue;
      const rMs = Date.parse(b.resetTime);
      if (rMs <= nowMs && rMs > sinceMs) {
        out.push({
          key: `reset|${accountKey}|${b.id}|${Math.floor(rMs / 1000)}`,
          title: `${shortGroupName(g.name)} ${shortWindowName(b).toLowerCase()} limit reset — ${accountName}`,
          body: "This quota has refreshed and is available again.",
        });
      }
    }
  }
  return out;
}
