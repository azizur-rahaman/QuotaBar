"use client";

import React, { useMemo, useState } from "react";
import {
  Clock,
  MoreHorizontal,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Account, AccountTier, AppStateSnapshot, QuotaGroup, QuotaSnapshot } from "@/shared/types";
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
import { Avatar, Card, GroupIcon, Pill, QuotaBar, TierBadge } from "./DesignSystem";

type SortMode = "activeFirst" | "mostCredits";

const TIERS: AccountTier[] = ["", "Free", "Pro", "Ultra"];

function CompactGroupBox({ group, nowMs }: { group: QuotaGroup; nowMs: number }) {
  const eff = groupEffectiveFraction(group, nowMs);

  return (
    <div className="flex-1 min-w-0 rounded-xl p-2.5 bg-zinc-900/[0.035] dark:bg-white/[0.04] space-y-2">
      <div className="flex items-center gap-1.5">
        <GroupIcon name={group.name} size={18} />
        <span className="text-[12px] font-semibold truncate">{shortGroupName(group.name)}</span>
        <span className="flex-1" />
        <Pill text={percent(eff)} fraction={eff} />
      </div>

      <div className="space-y-1.5">
        {sortedBuckets(group.buckets).map((b) => {
          const f = projectedFraction(b, nowMs);
          const resetMs = b.resetTime ? Date.parse(b.resetTime) : null;
          const rel = resetMs ? relative(resetMs, nowMs).replace(/^in /, "") : "";

          return (
            <div key={b.id} className="space-y-1">
              <div className="flex items-baseline gap-1 text-[10.5px]">
                <span className="text-zinc-500 dark:text-zinc-400">{shortWindowName(b)}</span>
                <span className="flex-1" />
                {b.disabled ? (
                  <>
                    <span className="text-[9.5px] text-zinc-400">paused</span>
                    <span className="w-8 text-right font-semibold text-zinc-400">—</span>
                  </>
                ) : (
                  <>
                    {resetMs && resetMs > nowMs && f < 0.999 ? (
                      <span className="text-[9.5px] tabular-nums text-zinc-400 dark:text-zinc-500">
                        {b.window === "weekly" ? `${resetDate(resetMs, nowMs)} · ${rel}` : rel}
                      </span>
                    ) : b.remainingFraction < 0.999 ? (
                      <span className="text-[9.5px] text-emerald-500">refreshed</span>
                    ) : null}
                    <span className="w-8 text-right text-[11px] font-semibold tabular-nums">
                      {percent(f)}
                    </span>
                  </>
                )}
              </div>
              <QuotaBar fraction={b.disabled ? 0 : f} height={5} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AccountCreditCard({
  account,
  snapshot,
  isActive,
  nowMs,
  switchDisabled,
  onSwitch,
  onEdit,
  onMarkActive,
  onDelete,
}: {
  account: Account;
  snapshot: QuotaSnapshot | null;
  isActive: boolean;
  nowMs: number;
  switchDisabled: boolean;
  onSwitch: () => void;
  onEdit: () => void;
  onMarkActive: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={`rounded-xl p-3 space-y-2.5 transition-colors ${
        isActive
          ? "bg-blue-500/[0.06] border border-blue-500/35"
          : "bg-zinc-900/[0.04] dark:bg-white/[0.045] border border-zinc-900/[0.07] dark:border-white/[0.08]"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <Avatar
          name={account.label || account.email}
          seed={account.email}
          avatarURL={account.avatarURL}
          size={34}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[13.5px] font-semibold truncate">
              {account.label || account.email}
            </span>
            <TierBadge tier={account.tier} />
            {isActive ? (
              <Pill text="Live" fraction={1} />
            ) : snapshot ? (
              <span className="text-[10.5px] text-zinc-400 dark:text-zinc-500">
                Seen {ago(snapshot.fetchedAt, nowMs)}
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{account.email}</p>
        </div>

        {!isActive && (
          <button
            disabled={switchDisabled}
            onClick={onSwitch}
            className="px-3 py-1 rounded-full text-[11.5px] font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-500/25 disabled:opacity-40 transition-colors"
          >
            {snapshot ? "Switch" : "Switch & Load"}
          </button>
        )}

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-zinc-900/8 dark:hover:bg-white/10"
          >
            <MoreHorizontal className="w-4 h-4 text-zinc-500" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-7 z-20 w-48 rounded-xl py-1 bg-white dark:bg-zinc-800 shadow-xl border border-zinc-900/10 dark:border-white/10 text-[12px]">
                <button
                  onClick={() => {
                    onEdit();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-blue-500 hover:text-white"
                >
                  Edit…
                </button>
                {!isActive && (
                  <button
                    onClick={() => {
                      onMarkActive();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-blue-500 hover:text-white"
                  >
                    Mark as signed in now
                  </button>
                )}
                <div className="my-1 border-t border-zinc-900/10 dark:border-white/10" />
                <button
                  onClick={() => {
                    onDelete();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-red-500 hover:bg-red-500 hover:text-white"
                >
                  Remove
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {snapshot ? (
        <div className="flex gap-2.5">
          {snapshot.groups.map((g) => (
            <CompactGroupBox key={g.name} group={g} nowMs={nowMs} />
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-900/[0.03] dark:bg-white/[0.03] text-[11px] text-zinc-500">
          <Clock className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
          <span>
            No credits recorded yet — switch to this account once to load its 5-hour & weekly credits.
          </span>
        </div>
      )}
    </div>
  );
}

function AccountModal({
  title,
  subtitle,
  initialEmail,
  initialLabel,
  initialTier,
  showCurrentToggle,
  initialCurrent,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle?: string;
  initialEmail: string;
  initialLabel: string;
  initialTier: AccountTier;
  showCurrentToggle: boolean;
  initialCurrent: boolean;
  submitLabel: string;
  onSubmit: (v: { email: string; label: string; tier: AccountTier; isCurrent: boolean }) => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [label, setLabel] = useState(initialLabel);
  const [tier, setTier] = useState<AccountTier>(initialTier);
  const [isCurrent, setIsCurrent] = useState(initialCurrent);

  const valid = email.includes("@");

  return (
    <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSubmit({ email, label, tier, isCurrent });
        }}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 shadow-2xl p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-zinc-500/15">
            <X className="w-4 h-4" />
          </button>
        </div>

        {subtitle && <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{subtitle}</p>}

        <div className="space-y-2">
          <input
            type="email"
            placeholder="Email (e.g. me@gmail.com)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
            className="w-full px-3 py-1.5 rounded-lg text-[12.5px] bg-zinc-900/5 dark:bg-white/8 border border-zinc-900/10 dark:border-white/10 outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="text"
            placeholder="Label (e.g. Pro #1, Work)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg text-[12.5px] bg-zinc-900/5 dark:bg-white/8 border border-zinc-900/10 dark:border-white/10 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-zinc-900/5 dark:bg-white/8">
          {TIERS.map((t) => (
            <button
              type="button"
              key={t || "none"}
              onClick={() => setTier(t)}
              className={`py-1 rounded-md text-[11.5px] font-medium transition-colors ${
                tier === t
                  ? "bg-white dark:bg-zinc-700 shadow-xs text-zinc-900 dark:text-white"
                  : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              {t || "—"}
            </button>
          ))}
        </div>

        {showCurrentToggle && (
          <label className="flex items-center gap-2 text-[12px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isCurrent}
              onChange={(e) => setIsCurrent(e.target.checked)}
              className="rounded accent-blue-500"
            />
            This account is signed in right now
          </label>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-[12px] font-medium hover:bg-zinc-500/15"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!valid}
            className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AccountsView({ state, nowMs }: { state: AppStateSnapshot; nowMs: number }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortMode>("activeFirst");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const bridge = window.quotaBar;

  const snapFor = (acct: Account): QuotaSnapshot | null => {
    if (acct.id === state.file.activeAccountID) return state.live ?? acct.lastSnapshot;
    return acct.lastSnapshot;
  };

  const readyCount = useMemo(
    () =>
      state.file.accounts.filter((a) => {
        const s = snapFor(a);
        return s ? snapshotEffectiveFraction(s, nowMs) >= 0.2 : false;
      }).length,
    [state.file.accounts, state.file.activeAccountID, state.live, nowMs]
  );

  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = state.file.accounts.filter(
      (a) =>
        !q ||
        a.email.toLowerCase().includes(q) ||
        a.label.toLowerCase().includes(q)
    );
    if (sort === "activeFirst") {
      return [
        ...filtered.filter((a) => a.id === state.file.activeAccountID),
        ...filtered.filter((a) => a.id !== state.file.activeAccountID),
      ];
    }
    return [...filtered].sort((a, b) => {
      const sa = snapFor(a);
      const sb = snapFor(b);
      const fa = sa ? snapshotEffectiveFraction(sa, nowMs) : -1;
      const fb = sb ? snapshotEffectiveFraction(sb, nowMs) : -1;
      if (Math.abs(fa - fb) > 0.001) return fb - fa;
      if (a.id === state.file.activeAccountID) return -1;
      if (b.id === state.file.activeAccountID) return 1;
      return 0;
    });
  }, [state.file.accounts, state.file.activeAccountID, state.live, search, sort, nowMs]);

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 dark:bg-zinc-900 p-4 gap-3">
      {/* Header */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shrink-0">
          <Users className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[17px] font-semibold leading-tight">Accounts & Credits</h1>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Live credits for the active account; saved + auto-reset projected for others.
          </p>
        </div>
        <button
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-blue-600 text-white hover:bg-blue-500 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Account
        </button>
      </div>

      {/* Controls */}
      {state.file.accounts.length > 0 ? (
        <>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Pill text={`${state.file.accounts.length} accounts`} />
            <Pill
              text={`${readyCount} ready (≥20%)`}
              fraction={readyCount > 0 ? 1 : 0.15}
            />
            <span className="flex-1" />
            {state.file.accounts.length >= 4 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/5 dark:bg-white/8">
                <Search className="w-3.5 h-3.5 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Filter accounts"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-transparent outline-none text-[12px] w-32"
                />
                {search && (
                  <button onClick={() => setSearch("")}>
                    <X className="w-3 h-3 text-zinc-400" />
                  </button>
                )}
              </div>
            )}
            <div className="inline-flex p-0.5 rounded-lg bg-zinc-900/6 dark:bg-white/8 text-[11.5px]">
              <button
                onClick={() => setSort("activeFirst")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  sort === "activeFirst"
                    ? "bg-white dark:bg-zinc-700 shadow-xs"
                    : "text-zinc-500"
                }`}
              >
                Active First
              </button>
              <button
                onClick={() => setSort("mostCredits")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  sort === "mostCredits"
                    ? "bg-white dark:bg-zinc-700 shadow-xs"
                    : "text-zinc-500"
                }`}
              >
                Most Credits
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
            {displayed.map((acct) => (
              <AccountCreditCard
                key={acct.id}
                account={acct}
                snapshot={snapFor(acct)}
                isActive={acct.id === state.file.activeAccountID}
                nowMs={nowMs}
                switchDisabled={state.switchFlow?.status === "waiting"}
                onSwitch={() => bridge?.beginSwitch(acct.id)}
                onEdit={() => setEditing(acct)}
                onMarkActive={() => bridge?.markActive(acct.id)}
                onDelete={() => bridge?.deleteAccount(acct.id)}
              />
            ))}
          </div>
        </>
      ) : (
        <Card>
          <div className="flex items-start gap-3">
            <UserPlus className="w-6 h-6 text-blue-500 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <div>
                <h2 className="text-[14px] font-semibold">Add your Google accounts</h2>
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                  The active Antigravity account is added automatically on refresh. You can also add your other Pro/Free accounts here.
                </p>
              </div>
              <button
                onClick={() => setAdding(true)}
                className="px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-blue-600 text-white hover:bg-blue-500"
              >
                Add First Account
              </button>
            </div>
          </div>
        </Card>
      )}

      {adding && (
        <AccountModal
          title="Add account"
          subtitle="The currently logged-in account is added automatically. Enter an existing email to update/select it without duplicating."
          initialEmail=""
          initialLabel=""
          initialTier="Pro"
          showCurrentToggle={true}
          initialCurrent={!state.file.activeAccountID || state.mismatchPending}
          submitLabel="Add Account"
          onSubmit={(v) => {
            bridge?.addAccount({
              email: v.email,
              label: v.label,
              tier: v.tier,
              makeActive: v.isCurrent,
            });
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}

      {editing && (
        <AccountModal
          title="Edit account"
          initialEmail={editing.email}
          initialLabel={editing.label}
          initialTier={editing.tier}
          showCurrentToggle={false}
          initialCurrent={false}
          submitLabel="Save"
          onSubmit={(v) => {
            bridge?.updateAccount({
              ...editing,
              email: v.email,
              label: v.label,
              tier: v.tier,
            });
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}

      <div className="pt-1 border-t border-zinc-900/10 dark:border-white/10 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0">
        <span>QuotaBar</span>
        <button
          onClick={() => bridge?.openExternal("https://azizurrahaman.com")}
          className="hover:text-blue-500 transition-colors"
        >
          Built by azizurrahaman.com
        </button>
      </div>
    </div>
  );
}
