"use client";

import React, { useState } from "react";
import { Brain, Cpu, Sparkles } from "lucide-react";
import { AccountTier } from "@/shared/types";
import { percent } from "@/lib/format";

export function levelColor(f: number): string {
  if (f < 0.1) return "#ed4a45";
  if (f < 0.2) return "#f59421";
  return "#33b378";
}

export function levelTextClass(f: number): string {
  if (f < 0.1) return "text-red-500";
  if (f < 0.2) return "text-amber-500";
  return "text-emerald-500";
}

export function QuotaBar({ fraction, height = 6 }: { fraction: number; height?: number }) {
  const pct = fraction <= 0 ? 0 : Math.min(100, Math.max(3, fraction * 100));
  const color = levelColor(fraction);
  return (
    <div
      className="w-full rounded-full bg-zinc-900/10 dark:bg-white/10 overflow-hidden"
      style={{ height }}
    >
      <div
        className="h-full rounded-full transition-all duration-300 ease-out"
        style={{
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}bb, ${color})`,
        }}
      />
    </div>
  );
}

export function QuotaRing({ fraction, size = 44 }: { fraction: number; size?: number }) {
  const stroke = 4.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = fraction <= 0 ? 0 : Math.min(1, Math.max(0.025, fraction));
  const dashOffset = circ * (1 - clamped);
  const color = levelColor(fraction);

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-zinc-900/10 dark:text-white/10"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className="transition-all duration-300 ease-out"
        />
      </svg>
      <span className="absolute text-[11px] font-bold tabular-nums tracking-tight">
        {percent(fraction)}
      </span>
    </div>
  );
}

const AVATAR_GRADIENTS: Array<[string, string]> = [
  ["#3b82f6", "#8b5cf6"],
  ["#14b8a6", "#3b82f6"],
  ["#f97316", "#ec4899"],
  ["#6366f1", "#06b6d4"],
  ["#22c55e", "#14b8a6"],
  ["#ec4899", "#8b5cf6"],
];

function avatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const [c1, c2] = AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
  return `linear-gradient(135deg, ${c1}, ${c2})`;
}

function getInitials(name: string): string {
  const parts = name.split(/[ .@_]+/).filter(Boolean);
  const chars = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return chars || "?";
}

function isSafeImageURL(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function Avatar({
  name,
  seed,
  avatarURL,
  size = 34,
}: {
  name: string;
  seed: string;
  avatarURL?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const safeURL = isSafeImageURL(avatarURL);

  if (safeURL && !failed) {
    return (
      <img
        src={safeURL}
        alt={name}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className="rounded-full object-cover ring-1 ring-white/25 shrink-0"
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        background: avatarGradient(seed),
        fontSize: Math.round(size * 0.38),
      }}
      className="rounded-full flex items-center justify-center font-semibold text-white ring-1 ring-white/25 shrink-0"
    >
      {getInitials(name)}
    </div>
  );
}

export function GroupIcon({ name, size = 22 }: { name: string; size?: number }) {
  const lower = name.toLowerCase();
  const isGemini = lower.includes("gemini");
  const isClaude = lower.includes("claude") || lower.includes("gpt");
  const bg = isGemini
    ? "linear-gradient(135deg, #4285f4, #9e66f2)"
    : isClaude
      ? "linear-gradient(135deg, #d97757, #eda659)"
      : "linear-gradient(135deg, #64748b, #94a3b8)";

  const Icon = isGemini ? Sparkles : isClaude ? Brain : Cpu;

  return (
    <div
      style={{ width: size, height: size, background: bg, borderRadius: size * 0.28 }}
      className="flex items-center justify-center text-white shrink-0"
    >
      <Icon style={{ width: size * 0.56, height: size * 0.56 }} strokeWidth={2.2} />
    </div>
  );
}

export function TierBadge({ tier }: { tier: AccountTier }) {
  if (!tier) return null;
  if (tier === "Free") {
    return (
      <span className="text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded-full bg-zinc-500/15 text-zinc-600 dark:text-zinc-300">
        FREE
      </span>
    );
  }
  const bg =
    tier === "Ultra"
      ? "linear-gradient(90deg, #a855f7, #ec4899)"
      : "linear-gradient(90deg, #3b82f6, #6366f1)";
  return (
    <span
      style={{ background: bg }}
      className="text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded-full text-white"
    >
      {tier}
    </span>
  );
}

export function Pill({ text, fraction }: { text: string; fraction?: number }) {
  const color = fraction !== undefined ? levelColor(fraction) : "#71717a";
  return (
    <span
      style={{
        color,
        backgroundColor: `${color}22`,
      }}
      className="text-[10.5px] font-semibold tabular-nums px-2 py-0.5 rounded-full"
    >
      {text}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl p-3 bg-zinc-900/[0.045] dark:bg-white/[0.055] border border-zinc-900/[0.07] dark:border-white/[0.08] ${className}`}
    >
      {children}
    </div>
  );
}
