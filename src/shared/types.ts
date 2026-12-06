export type AccountTier = "" | "Free" | "Pro" | "Ultra";

export interface QuotaBucket {
  id: string;
  name: string;
  window: string; // "5h" | "weekly" | other
  remainingFraction: number;
  resetTime: string | null; // ISO-8601 string
  disabled: boolean;
}

export interface QuotaGroup {
  name: string;
  buckets: QuotaBucket[];
}

export interface QuotaSnapshot {
  groups: QuotaGroup[];
  fetchedAt: string; // ISO-8601 string
}

export interface Account {
  id: string;
  email: string;
  label: string;
  tier: AccountTier;
  avatarURL: string | null;
  lastSnapshot: QuotaSnapshot | null;
}

export interface AccountsFile {
  accounts: Account[];
  activeAccountID: string | null;
}

export interface UsageFetchResult {
  snapshot: QuotaSnapshot;
  detectedEmail: string | null;
}

export interface GoogleProfileInfo {
  email: string;
  fullName: string | null;
  pictureURL: string | null;
}

export type SwitchStatus = "waiting" | "done" | "timedOut";

export interface SwitchFlowState {
  target: Account;
  baseline: QuotaSnapshot | null;
  sawFailure: boolean;
  startedAt: string;
  status: SwitchStatus;
  lastMessage: string;
}

export interface AppStateSnapshot {
  file: AccountsFile;
  live: QuotaSnapshot | null;
  lastError: string | null;
  isRefreshing: boolean;
  mismatchPending: boolean;
  switchFlow: SwitchFlowState | null;
  launchAtLogin: boolean;
  platform: "darwin" | "win32" | "linux";
}

export interface QuotaBarBridge {
  getState: () => Promise<AppStateSnapshot>;
  onStateChange: (cb: (state: AppStateSnapshot) => void) => () => void;
  refresh: () => Promise<void>;
  refreshIfStale: () => Promise<void>;
  addAccount: (input: { email: string; label: string; tier: AccountTier; makeActive: boolean }) => Promise<void>;
  updateAccount: (account: Account) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  markActive: (id: string) => Promise<void>;
  beginSwitch: (id: string) => Promise<void>;
  cancelSwitch: () => Promise<void>;
  confirmSwitchManually: () => Promise<void>;
  openAccountsWindow: () => Promise<void>;
  openAntigravity: () => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  setLaunchAtLogin: (enabled: boolean) => Promise<void>;
  closeCurrentWindow: () => Promise<void>;
  quitApp: () => Promise<void>;
}

declare global {
  interface Window {
    quotaBar?: QuotaBarBridge;
  }
}
