import crypto from "node:crypto";
import { clipboard } from "electron";
import {
  Account,
  AccountsFile,
  AccountTier,
  AppStateSnapshot,
  GoogleProfileInfo,
  QuotaSnapshot,
  SwitchFlowState,
  UsageFetchResult,
} from "../src/shared/types";
import { AccountFileStore } from "./core/accountStore";
import { fetchUsage } from "./core/agyRunner";
import {
  bringAntigravityToFront,
  getLaunchAtLogin,
  setLaunchAtLogin,
  showSystemNotification,
} from "./core/platform";
import { loadLocalProfiles } from "./core/profileLookup";
import {
  differs,
  looksLikeDifferentAccount,
  resetAlerts,
  thresholdAlerts,
} from "./core/quotaLogic";

export class AppStateController {
  private static readonly REFRESH_INTERVAL_MS = 15 * 60 * 1000;
  private readonly store: AccountFileStore;
  private file: AccountsFile;
  private live: QuotaSnapshot | null = null;
  private lastError: string | null = null;
  private isRefreshing = false;
  private mismatchPending = false;
  private switchFlow: SwitchFlowState | null = null;
  private launchAtLogin = false;
  private switchTimer: NodeJS.Timeout | null = null;
  private switchDeadlineMs = 0;
  private refreshTimer: NodeJS.Timeout | null = null;
  private listeners = new Set<(state: AppStateSnapshot) => void>();

  constructor(dataDir: string) {
    this.store = new AccountFileStore(dataDir);
    this.file = this.store.loadAccounts();
    this.enrichProfiles(true);
    if (this.file.activeAccountID) {
      this.live = this.file.accounts.find((a) => a.id === this.file.activeAccountID)?.lastSnapshot ?? null;
    }
    this.setupLaunchAtLogin();
  }

  public start(): void {
    void this.refresh();
    this.refreshTimer = setInterval(() => {
      void this.refresh();
    }, AppStateController.REFRESH_INTERVAL_MS);
  }

  public stop(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    if (this.switchTimer) clearInterval(this.switchTimer);
  }

  public subscribe(listener: (state: AppStateSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getState(): AppStateSnapshot {
    const platform =
      process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : "linux";
    return {
      file: this.file,
      live: this.live,
      lastError: this.lastError,
      isRefreshing: this.isRefreshing,
      mismatchPending: this.mismatchPending,
      switchFlow: this.switchFlow,
      launchAtLogin: this.launchAtLogin,
      platform,
    };
  }

  private emit(): void {
    const snap = this.getState();
    for (const cb of this.listeners) cb(snap);
  }

  public async refresh(): Promise<void> {
    if (this.isRefreshing) return;
    this.isRefreshing = true;
    this.emit();
    try {
      const result = await fetchUsage();
      this.lastError = null;
      this.ingest(result);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
    } finally {
      this.isRefreshing = false;
      this.emit();
    }
  }

  public async refreshIfStale(): Promise<void> {
    if (this.live) {
      const ageMs = Date.now() - Date.parse(this.live.fetchedAt);
      if (ageMs < 60_000) return;
    }
    await this.refresh();
  }

  private ingest(result: UsageFetchResult): void {
    const snap = result.snapshot;
    const checkMs = Date.parse(snap.fetchedAt);
    const settings = this.store.loadSettings();
    const sinceMs = settings.lastCheck ? Date.parse(settings.lastCheck) : checkMs;
    settings.lastCheck = snap.fetchedAt;
    this.store.saveSettings(settings);

    for (const acct of this.file.accounts) {
      if (!acct.lastSnapshot) continue;
      this.deliverAlerts(
        resetAlerts(acct.lastSnapshot, acct.label || acct.email, acct.id, sinceMs, checkMs)
      );
    }
    if (!this.file.activeAccountID && this.live) {
      this.deliverAlerts(resetAlerts(this.live, "Antigravity", "unassigned", sinceMs, checkMs));
    }

    if (this.switchFlow?.status === "waiting") return;

    const profiles = loadLocalProfiles();
    this.applyProfiles(profiles);

    if (result.detectedEmail) {
      const acct = this.upsertActiveAccount(result.detectedEmail, snap, profiles);
      this.live = snap;
      this.mismatchPending = false;
      this.saveAccounts();
      this.deliverAlerts(thresholdAlerts(snap, acct.label || acct.email, acct.id));
      return;
    }

    const active = this.file.accounts.find((a) => a.id === this.file.activeAccountID);
    if (active?.lastSnapshot && !this.mismatchPending && looksLikeDifferentAccount(active.lastSnapshot, snap)) {
      this.mismatchPending = true;
    }

    this.live = snap;
    if (this.mismatchPending) return;

    if (active) {
      active.lastSnapshot = snap;
      this.saveAccounts();
    }
    this.deliverAlerts(
      thresholdAlerts(snap, active ? active.label || active.email : "Antigravity", active?.id ?? "unassigned")
    );
  }

  private upsertActiveAccount(
    email: string,
    snapshot: QuotaSnapshot,
    profiles: Record<string, GoogleProfileInfo>
  ): Account {
    const profile = profiles[email.toLowerCase()];
    const existing = this.file.accounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      existing.lastSnapshot = snapshot;
      if (!existing.avatarURL && profile?.pictureURL) existing.avatarURL = profile.pictureURL;
      if (!existing.label && profile?.fullName) existing.label = profile.fullName;
      this.file.activeAccountID = existing.id;
      return existing;
    }
    const created: Account = {
      id: crypto.randomUUID(),
      email,
      label: profile?.fullName ?? "",
      tier: "",
      avatarURL: profile?.pictureURL ?? null,
      lastSnapshot: snapshot,
    };
    this.file.accounts.push(created);
    this.file.activeAccountID = created.id;
    return created;
  }

  private enrichProfiles(saveIfChanged: boolean): void {
    const changed = this.applyProfiles(loadLocalProfiles());
    if (changed && saveIfChanged) this.saveAccounts();
  }

  private applyProfiles(profiles: Record<string, GoogleProfileInfo>): boolean {
    let changed = false;
    for (const acct of this.file.accounts) {
      const info = profiles[acct.email.toLowerCase()];
      if (!info) continue;
      if (info.pictureURL && acct.avatarURL !== info.pictureURL) {
        acct.avatarURL = info.pictureURL;
        changed = true;
      }
      if (!acct.label && info.fullName) {
        acct.label = info.fullName;
        changed = true;
      }
    }
    return changed;
  }

  private saveAccounts(): void {
    try {
      this.store.saveAccounts(this.file);
    } catch (err) {
      this.lastError = `Could not save accounts: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  public addAccount(input: { email: string; label: string; tier: AccountTier; makeActive: boolean }): void {
    const cleanEmail = input.email.trim();
    const cleanLabel = input.label.trim();
    const profile = loadLocalProfiles()[cleanEmail.toLowerCase()];

    const existing = this.file.accounts.find((a) => a.email.toLowerCase() === cleanEmail.toLowerCase());
    if (existing) {
      if (cleanLabel) existing.label = cleanLabel;
      if (input.tier) existing.tier = input.tier;
      if (!existing.avatarURL && profile?.pictureURL) existing.avatarURL = profile.pictureURL;
      if (input.makeActive) this.markActive(existing.id);
      else {
        this.saveAccounts();
        this.emit();
      }
      return;
    }

    const acct: Account = {
      id: crypto.randomUUID(),
      email: cleanEmail,
      label: cleanLabel || profile?.fullName || "",
      tier: input.tier,
      avatarURL: profile?.pictureURL ?? null,
      lastSnapshot: null,
    };
    this.file.accounts.push(acct);
    if (input.makeActive || this.file.accounts.length === 1) {
      this.markActive(acct.id);
    } else {
      this.saveAccounts();
      this.emit();
    }
  }

  public updateAccount(acct: Account): void {
    const idx = this.file.accounts.findIndex((a) => a.id === acct.id);
    if (idx === -1) return;
    this.file.accounts[idx].email = acct.email.trim();
    this.file.accounts[idx].label = acct.label.trim();
    this.file.accounts[idx].tier = acct.tier;
    this.saveAccounts();
    this.emit();
  }

  public deleteAccount(id: string): void {
    this.file.accounts = this.file.accounts.filter((a) => a.id !== id);
    if (this.file.activeAccountID === id) this.file.activeAccountID = null;
    this.saveAccounts();
    this.emit();
  }

  public markActive(id: string): void {
    this.file.activeAccountID = id;
    this.mismatchPending = false;
    const acct = this.file.accounts.find((a) => a.id === id);
    if (acct && this.live) acct.lastSnapshot = this.live;
    this.saveAccounts();
    this.emit();
  }

  public beginSwitch(id: string): void {
    const target = this.file.accounts.find((a) => a.id === id);
    if (!target) return;
    if (this.switchTimer) clearInterval(this.switchTimer);

    clipboard.writeText(target.email);
    this.switchFlow = {
      target,
      baseline: this.live,
      sawFailure: false,
      startedAt: new Date().toISOString(),
      status: "waiting",
      lastMessage: "Waiting for you to sign in…",
    };
    this.switchDeadlineMs = Date.now() + 180_000;
    bringAntigravityToFront();
    this.emit();

    const previousEmail = this.file.accounts.find((a) => a.id === this.file.activeAccountID)?.email;
    this.switchTimer = setInterval(() => {
      void this.pollSwitchTick(previousEmail);
    }, 5_000);
  }

  public cancelSwitch(): void {
    if (this.switchTimer) {
      clearInterval(this.switchTimer);
      this.switchTimer = null;
    }
    this.switchFlow = null;
    this.emit();
  }

  public async confirmSwitchManually(): Promise<void> {
    if (!this.switchFlow) return;
    try {
      const result = await fetchUsage();
      this.completeSwitch(result);
    } catch (err) {
      if (this.switchFlow) {
        this.switchFlow.lastMessage = `Couldn't read quota yet: ${err instanceof Error ? err.message : String(err)}`;
        this.emit();
      }
    }
  }

  private async pollSwitchTick(previousEmail: string | undefined): Promise<void> {
    const flow = this.switchFlow;
    if (!flow || flow.status !== "waiting") {
      if (this.switchTimer) {
        clearInterval(this.switchTimer);
        this.switchTimer = null;
      }
      return;
    }

    if (Date.now() >= this.switchDeadlineMs) {
      if (this.switchTimer) {
        clearInterval(this.switchTimer);
        this.switchTimer = null;
      }
      flow.status = "timedOut";
      flow.lastMessage = "No change detected. If you're signed in, press “I'm signed in”.";
      this.emit();
      return;
    }

    try {
      const result = await fetchUsage();
      if (!this.switchFlow || this.switchFlow.status !== "waiting") return;
      const detected = result.detectedEmail;
      const emailChanged =
        Boolean(detected) &&
        (detected!.toLowerCase() === flow.target.email.toLowerCase() ||
          (Boolean(previousEmail) && detected!.toLowerCase() !== previousEmail!.toLowerCase()));

      if (emailChanged || !flow.baseline || flow.sawFailure || differs(flow.baseline, result.snapshot)) {
        this.completeSwitch(result);
        return;
      }
      flow.lastMessage = "Still seeing the previous account…";
    } catch {
      if (!this.switchFlow || this.switchFlow.status !== "waiting") return;
      flow.sawFailure = true;
      flow.lastMessage = "Signed out — waiting for sign-in…";
    }
    this.emit();
  }

  private completeSwitch(result: UsageFetchResult): void {
    const flow = this.switchFlow;
    if (!flow) return;
    if (this.switchTimer) {
      clearInterval(this.switchTimer);
      this.switchTimer = null;
    }
    this.live = result.snapshot;
    this.lastError = null;
    const profiles = loadLocalProfiles();
    this.applyProfiles(profiles);

    let active: Account;
    if (result.detectedEmail) {
      active = this.upsertActiveAccount(result.detectedEmail, result.snapshot, profiles);
      this.mismatchPending = false;
      this.saveAccounts();
    } else {
      this.markActive(flow.target.id);
      active = this.file.accounts.find((a) => a.id === flow.target.id) ?? flow.target;
    }

    this.switchFlow = {
      ...flow,
      target: active,
      status: "done",
      lastMessage: `Now using ${active.label || active.email}.`,
    };
    this.deliverAlerts(thresholdAlerts(result.snapshot, active.label || active.email, active.id));
    this.emit();
  }

  private deliverAlerts(alerts: Array<{ key: string; title: string; body: string }>): void {
    if (alerts.length === 0) return;
    const settings = this.store.loadSettings();
    const fired = new Set(settings.firedAlerts);
    let added = false;
    for (const a of alerts) {
      if (fired.has(a.key)) continue;
      fired.add(a.key);
      added = true;
      showSystemNotification(a.title, a.body);
    }
    if (added) {
      settings.firedAlerts = Array.from(fired).slice(-400);
      this.store.saveSettings(settings);
    }
  }

  private setupLaunchAtLogin(): void {
    const settings = this.store.loadSettings();
    if (!settings.didInitialLoginSetup) {
      settings.didInitialLoginSetup = true;
      this.store.saveSettings(settings);
      setLaunchAtLogin(true);
    }
    this.launchAtLogin = getLaunchAtLogin();
  }

  public updateLaunchAtLogin(enabled: boolean): void {
    this.launchAtLogin = setLaunchAtLogin(enabled);
    this.emit();
  }
}
