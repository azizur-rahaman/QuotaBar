"use client";

import React, { useEffect, useState } from "react";
import { AppStateSnapshot } from "@/shared/types";
import { AccountsView } from "@/components/AccountsView";
import { PopoverView } from "@/components/PopoverView";
import { SwitchView } from "@/components/SwitchView";

type ViewKind = "popover" | "accounts" | "switch";

export default function HomePage() {
  const [view, setView] = useState<ViewKind>("popover");
  const [state, setState] = useState<AppStateSnapshot | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get("view");
    if (v === "accounts" || v === "switch" || v === "popover") setView(v);

    const bridge = window.quotaBar;
    if (!bridge) return;

    void bridge.getState().then(setState);
    const unsubscribe = bridge.onStateChange((next) => {
      setState(next);
      setNowMs(Date.now());
    });

    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  if (!state) {
    return (
      <div className="h-screen w-screen flex items-center justify-center text-[12px] text-zinc-500">
        Loading QuotaBar…
      </div>
    );
  }

  if (view === "accounts") return <AccountsView state={state} nowMs={nowMs} />;
  if (view === "switch") return <SwitchView state={state} />;
  return <PopoverView state={state} nowMs={nowMs} />;
}
