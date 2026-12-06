import { QuotaBucket, QuotaGroup, QuotaSnapshot } from "@/shared/types";

export function projectedFraction(bucket: QuotaBucket, nowMs: number): number {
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

export function shortGroupName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("gemini")) return "Gemini";
  if (lower.includes("claude") || lower.includes("gpt")) return "Claude/GPT";
  return name;
}

export function groupEffectiveFraction(group: QuotaGroup, nowMs: number): number {
  const active = group.buckets.filter((b) => !b.disabled);
  const pool = active.length > 0 ? active : group.buckets;
  if (pool.length === 0) return 1;
  return Math.min(...pool.map((b) => projectedFraction(b, nowMs)));
}

export function snapshotEffectiveFraction(snap: QuotaSnapshot, nowMs: number): number {
  if (snap.groups.length === 0) return 1;
  return Math.min(...snap.groups.map((g) => groupEffectiveFraction(g, nowMs)));
}

export function sortedBuckets(buckets: QuotaBucket[]): QuotaBucket[] {
  return [...buckets].sort((a, b) => {
    if (a.window === "5h" && b.window !== "5h") return -1;
    if (a.window !== "5h" && b.window === "5h") return 1;
    return 0;
  });
}

export function percent(f: number): string {
  return `${Math.round(f * 100)}%`;
}

export function relative(isoOrMs: string | number, fromMs: number): string {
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

export function ago(isoOrMs: string | number, fromMs: number): string {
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

export function resetDate(isoOrMs: string | number, fromMs: number): string {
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
