"use client";

import React from "react";
import { CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { AppStateSnapshot } from "@/shared/types";
import { Avatar, Card } from "./DesignSystem";

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="w-[18px] h-[18px] rounded-full bg-gradient-to-b from-blue-500 to-indigo-600 text-white text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
        {n}
      </span>
      <p className="text-[12.5px] leading-snug">{children}</p>
    </div>
  );
}

export function SwitchView({ state }: { state: AppStateSnapshot }) {
  const flow = state.switchFlow;
  const bridge = window.quotaBar;

  if (!flow) {
    return (
      <div className="h-screen w-screen bg-slate-50 dark:bg-zinc-900 p-5 flex flex-col justify-between">
        <p className="text-[13px] text-zinc-500">No switch in progress.</p>
        <div className="flex justify-end">
          <button
            onClick={() => bridge?.closeCurrentWindow()}
            className="px-3 py-1.5 rounded-lg text-[12px] font-medium bg-zinc-500/15"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-slate-50 dark:bg-zinc-900 p-4.5 flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        <Avatar
          name={flow.target.label || flow.target.email}
          seed={flow.target.email}
          avatarURL={flow.target.avatarURL}
          size={40}
        />
        <div className="min-w-0">
          <h1 className="text-[15px] font-semibold truncate">
            Switch to {flow.target.label || flow.target.email}
          </h1>
          <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">
            {flow.target.email}
          </p>
        </div>
      </div>

      <Card>
        <div className="space-y-2.5">
          <Step n={1}>
            In Antigravity, click your <strong>profile icon</strong> (bottom-right).
          </Step>
          <Step n={2}>
            Choose <strong>Sign out from Google account</strong>.
          </Step>
          <Step n={3}>
            Click <strong>Sign in</strong>. In the browser, choose{" "}
            <strong>{flow.target.email}</strong> (copied to clipboard).
          </Step>
          <Step n={4}>Come back. This window detects the new account automatically.</Step>
        </div>
      </Card>

      <div className="flex items-center gap-2 text-[12.5px]">
        {flow.status === "waiting" && <RefreshCw className="w-4 h-4 animate-spin text-blue-500 shrink-0" />}
        {flow.status === "done" && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
        {flow.status === "timedOut" && <Clock className="w-4 h-4 text-amber-500 shrink-0" />}
        <span>{flow.lastMessage}</span>
      </div>

      <span className="flex-1" />

      <div className="flex items-center gap-2">
        <button
          onClick={() => bridge?.openAntigravity()}
          className="px-3 py-1.5 rounded-lg text-[12px] font-medium bg-zinc-900/8 dark:bg-white/10 hover:bg-zinc-900/15 dark:hover:bg-white/15"
        >
          Open Antigravity
        </button>
        <span className="flex-1" />
        {flow.status === "done" ? (
          <button
            onClick={() => {
              bridge?.cancelSwitch();
              bridge?.closeCurrentWindow();
            }}
            className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold bg-blue-600 text-white hover:bg-blue-500"
          >
            Done
          </button>
        ) : (
          <>
            <button
              onClick={() => {
                bridge?.cancelSwitch();
                bridge?.closeCurrentWindow();
              }}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium hover:bg-zinc-500/15"
            >
              Cancel
            </button>
            <button
              onClick={() => bridge?.confirmSwitchManually()}
              className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold bg-blue-600 text-white hover:bg-blue-500"
            >
              I&apos;m signed in
            </button>
          </>
        )}
      </div>
    </div>
  );
}
