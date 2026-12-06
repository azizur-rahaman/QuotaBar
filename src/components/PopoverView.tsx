"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ChevronRight,
  HelpCircle,
  MoreHorizontal,
  RefreshCw,
  User,
  Users,
} from "lucide-react";
import { Account, AppStateSnapshot, QuotaBucket, QuotaGroup, QuotaSnapshot } from "@/shared/types";
import {
  ago,
  groupEffectiveFraction,
  percent,
  projectedFraction,
  relative,
  resetDate,
  shortGroupName,
  shortWindowName,
  snapshotEffectiveFraction,
  sortedBuckets,
} from "@/lib/format";
import { Avatar, Card, GroupIcon, levelTextClass, Pill, QuotaBar, QuotaRing, TierBadge } from "./DesignSystem";

function BucketRow({ bucket, nowMs }: { bucket: QuotaBucket; nowMs: number }) {
  const f = projectedFraction(bucket, nowMs);
  const resetMs = bucket.resetTime ? Date.parse(bucket.resetTime) : null;
  const rel = resetMs ? relative(resetMs, nowMs).replace(/^in /, "") : "";

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-1.5 text-[11.5px]">
        <span className="font-medium text-zinc-600 dark:text-zinc-400">
          {shortWindowName(bucket)}
        </span>
        <span className="flex-1" />
        {bucket.disabled ? (
          <>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
              paused (weekly hit 0%)
            </span>
            <span className="w-9 text-right font-semibold text-zinc-400">—</span>
          </>
        ) : (
          <>
            {resetMs && resetMs > nowMs && f < 0.999 ? (
              <span className="inline-flex items-center gap-1 text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500">
                <RefreshCw className="w-2.5 h-2.5" />
                {bucket.window === "weekly" ? `${resetDate(resetMs, nowMs)} · ${rel}` : rel}
              </span>
            ) : bucket.remainingFraction < 0.999 ? (
              <span className="text-[10px] text-emerald-500 font-medium">refreshed</span>
            ) : null}
            <span className="w-9 text-right text-[12px] font-semibold tabular-nums">
              {percent(f)}
            </span>
          </>
        )}
      </div>
      <QuotaBar fraction={bucket.disabled ? 0 : f} />
    </div>
  );
}

function GroupCard({ group, nowMs }: { group: QuotaGroup; nowMs: number }) {
  const eff = groupEffectiveFraction(group, nowMs);
  return (
    <Card>
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <GroupIcon name={group.name} />
          <span className="text-[13px] font-semibold">{shortGroupName(group.name)}</span>
          <span className="flex-1" />
          <Pill text={`${percent(eff)} left`} fraction={eff} />
        </div>
        <div className="space-y-2">
          {sortedBuckets(group.buckets).map((b) => (
            <BucketRow key={b.id} bucket={b} nowMs={nowMs} />
          ))}
        </div>
      </div>
    </Card>
  );
}

function otherSubtitle(snap: QuotaSnapshot, nowMs: number): string {
  const seen = `Seen ${ago(snap.fetchedAt, nowMs)}`;
  const next5h = snap.groups
    .flatMap((g) => g.buckets)
    .filter((b) => b.window === "5h" && !b.disabled && b.remainingFraction < 0.95 && b.resetTime)
    .map((b) => Date.parse(b.resetTime!))
    .filter((ms) => ms > nowMs)
    .sort((a, z) => a - z)[0];

  if (next5h) return `5h resets ${relative(next5h, nowMs)} · ${seen}`;
  return seen;
}

export function PopoverView({ state, nowMs }: { state: AppStateSnapshot; nowMs: number }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const bridge = window.quotaBar;

  const activeAccount = state.file.accounts.find((a) => a.id === state.file.activeAccountID) ?? null;
  const otherAccounts = state.file.accounts.filter((a) => a.id !== state.file.activeAccountID);
  const effective = state.live ? snapshotEffectiveFraction(state.live, nowMs) : null;
  const limitingGroup = state.live?.groups.reduce<QuotaGroup | null>((best, g) => {
    if (!best) return g;
    return groupEffectiveFraction(g, nowMs) < groupEffectiveFraction(best, nowMs) ? g : best;
  }, null);

  return (
    <div className="h-screen w-screen flex flex-col bg-white/85 dark:bg-zinc-900/88 backdrop-blur-2xl rounded-xl overflow-hidden border border-zinc-900/10 dark:border-white/10">
      {/* Header */}
      <div className="px-3.5 pt-3.5 pb-3 flex items-center gap-3 shrink-0">
        {activeAccount ? (
          <>
            <Avatar
              name={activeAccount.label || activeAccount.email}
              seed={activeAccount.email}
              avatarURL={activeAccount.avatarURL}
              size={38}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[14px] font-semibold truncate">
                  {activeAccount.label || activeAccount.email}
                </span>
                <TierBadge tier={activeAccount.tier} />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {activeAccount.email}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="w-9 h-9 rounded-full bg-zinc-900/8 dark:bg-white/10 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-zinc-500" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">Antigravity</div>
              <button
                onClick={() => bridge?.openAccountsWindow()}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-500 hover:text-blue-400"
              >
                Name this account <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </>
        )}

        {effective !== null && (
          <div className="flex flex-col items-center gap-0.5 shrink-0">
            <QuotaRing fraction={effective} size={44} />
            <span className="text-[9px] font-medium text-zinc-400 dark:text-zinc-500">
              {limitingGroup ? shortGroupName(limitingGroup.name) : ""}
            </span>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 space-y-2 pb-2">
        {state.mismatchPending && (
          <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/25 space-y-2">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold">
              <HelpCircle className="w-4 h-4 text-amber-500" />
              Which account is signed in?
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Quota changed in a way that suggests a different account.
            </p>
            <div className="space-y-1">
              {state.file.accounts.map((acct) => (
                <button
                  key={acct.id}
                  onClick={() => bridge?.markActive(acct.id)}
                  className="w-full flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-zinc-900/8 dark:hover:bg-white/10 text-left"
                >
                  <Avatar
                    name={acct.label || acct.email}
                    seed={acct.email}
                    avatarURL={acct.avatarURL}
                    size={20}
                  />
                  <span className="text-[12px] font-medium truncate">
                    {acct.label || acct.email}
                  </span>
                  <span className="flex-1" />
                  <span className="text-[10.5px] text-zinc-500 truncate max-w-[140px]">
                    {acct.email}
                  </span>
                </button>
              ))}
            </div>
            <button
              onClick={() => bridge?.openAccountsWindow()}
              className="text-[11px] font-medium text-blue-500 hover:underline px-1"
            >
              Add a new account…
            </button>
          </div>
        )}

        {state.lastError && (
          <div className="rounded-xl p-2.5 bg-amber-500/10 border border-amber-500/20 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-snug">
              {state.lastError}
            </span>
          </div>
        )}

        {state.live ? (
          state.live.groups.map((g) => <GroupCard key={g.name} group={g} nowMs={nowMs} />)
        ) : state.isRefreshing ? (
          <Card>
            <div className="flex items-center gap-2 text-[12px] text-zinc-500">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Reading quota…
            </div>
          </Card>
        ) : null}

        {otherAccounts.length > 0 && (
          <div className="pt-1.5 space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-semibold tracking-wider uppercase text-zinc-500 dark:text-zinc-400">
                Other accounts ({otherAccounts.length})
              </span>
              <button
                onClick={() => bridge?.openAccountsWindow()}
                className="text-[10.5px] font-medium text-blue-500 hover:text-blue-400"
              >
                View all
              </button>
            </div>
            <Card>
              <div className="divide-y divide-zinc-900/8 dark:divide-white/8">
                {otherAccounts.map((acct: Account, idx: number) => (
                  <div key={acct.id} className={idx > 0 ? "pt-2.5 mt-2.5 space-y-1.5" : "space-y-1.5"}>
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        name={acct.label || acct.email}
                        seed={acct.email}
                        avatarURL={acct.avatarURL}
                        size={26}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12.5px] font-semibold truncate">
                            {acct.label || acct.email}
                          </span>
                          <TierBadge tier={acct.tier} />
                        </div>
                        <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                          {acct.lastSnapshot
                            ? otherSubtitle(acct.lastSnapshot, nowMs)
                            : "Not checked yet — switch once to load"}
                        </p>
                      </div>
                      <button
                        disabled={state.switchFlow?.status === "waiting"}
                        onClick={() => bridge?.beginSwitch(acct.id)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-500/25 disabled:opacity-40 transition-colors shrink-0"
                      >
                        Switch
                      </button>
                    </div>

                    {acct.lastSnapshot && (
                      <div className="pl-[35px] space-y-1.5">
                        {acct.lastSnapshot.groups.map((g) => {
                          const b5h = g.buckets.find((b) => b.window === "5h");
                          const bWk = g.buckets.find((b) => b.window === "weekly");
                          const f5 = b5h ? projectedFraction(b5h, nowMs) : null;
                          const fw = bWk ? projectedFraction(bWk, nowMs) : null;
                          const wkResetMs = bWk?.resetTime ? Date.parse(bWk.resetTime) : null;

                          return (
                            <div key={g.name} className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-[10.5px]">
                                <span className="font-medium text-zinc-600 dark:text-zinc-400">
                                  {shortGroupName(g.name)}
                                </span>
                                <span className="flex-1" />
                                {b5h && (
                                  <>
                                    <span className="text-[9.5px] text-zinc-400">5h</span>
                                    {b5h.disabled ? (
                                      <span className="text-[10px] font-medium text-zinc-400">paused</span>
                                    ) : (
                                      <span className={`font-semibold tabular-nums ${levelTextClass(f5!)}`}>
                                        {percent(f5!)}
                                      </span>
                                    )}
                                  </>
                                )}
                                {b5h && bWk && <span className="text-zinc-400/50">·</span>}
                                {bWk && (
                                  <>
                                    <span className="text-[9.5px] text-zinc-400">Wk</span>
                                    {bWk.disabled ? (
                                      <span className="text-[10px] font-medium text-zinc-400">paused</span>
                                    ) : (
                                      <span className={`font-semibold tabular-nums ${levelTextClass(fw!)}`}>
                                        {percent(fw!)}
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                              {bWk && !bWk.disabled && bWk.remainingFraction < 0.999 && wkResetMs && (
                                <div className="text-right text-[9.5px] tabular-nums">
                                  {wkResetMs > nowMs ? (
                                    <span className="text-zinc-400 dark:text-zinc-500">
                                      Weekly resets {resetDate(wkResetMs, nowMs)} (
                                      {relative(wkResetMs, nowMs).replace(/^in /, "")})
                                    </span>
                                  ) : (
                                    <span className="text-emerald-500">Weekly refreshed</span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="relative px-2 py-1.5 border-t border-zinc-900/10 dark:border-white/10 flex items-center gap-1 shrink-0">
        <button
          disabled={state.isRefreshing}
          onClick={() => bridge?.refresh()}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11.5px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/8 dark:hover:bg-white/10 disabled:opacity-40 transition-colors"
        >
          <RefreshCw className={`w-3 h-3 ${state.isRefreshing ? "animate-spin" : ""}`} />
          <span>{state.live ? `Updated ${ago(state.live.fetchedAt, nowMs)}` : "Refresh"}</span>
        </button>

        <span className="flex-1" />

        <button
          onClick={() => bridge?.openAccountsWindow()}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11.5px] font-medium hover:bg-zinc-900/8 dark:hover:bg-white/10 transition-colors"
        >
          <Users className="w-3.5 h-3.5" />
          <span>All Credits</span>
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-zinc-900/8 dark:hover:bg-white/10 transition-colors"
            title="Settings"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 bottom-9 z-20 w-44 rounded-xl py-1 bg-white dark:bg-zinc-800 shadow-xl border border-zinc-900/10 dark:border-white/10 text-[12px]">
                <button
                  onClick={() => {
                    bridge?.setLaunchAtLogin(!state.launchAtLogin);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-blue-500 hover:text-white flex items-center justify-between"
                >
                  <span>Launch at Login</span>
                  {state.launchAtLogin && <span className="font-bold">✓</span>}
                </button>
                <button
                  onClick={() => {
                    bridge?.openAntigravity();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-blue-500 hover:text-white"
                >
                  Open Antigravity
                </button>
                <button
                  onClick={() => {
                    bridge?.openExternal("https://azizurrahaman.com");
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-zinc-500 dark:text-zinc-400 hover:bg-blue-500 hover:text-white"
                >
                  azizurrahaman.com
                </button>
                <div className="my-1 border-t border-zinc-900/10 dark:border-white/10" />
                <button
                  onClick={() => bridge?.quitApp()}
                  className="w-full px-3 py-1.5 text-left text-red-500 hover:bg-red-500 hover:text-white"
                >
                  Quit QuotaBar
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
