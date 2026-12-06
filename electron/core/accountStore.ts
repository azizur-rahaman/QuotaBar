import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AccountsFile } from "../../src/shared/types";

export interface SettingsData {
  lastCheck: string | null;
  firedAlerts: string[];
  didInitialLoginSetup: boolean;
}

export class AccountFileStore {
  public readonly accountsPath: string;
  public readonly settingsPath: string;

  constructor(dataDir: string) {
    this.accountsPath = path.join(dataDir, "accounts.json");
    this.settingsPath = path.join(dataDir, "settings.json");
  }

  public loadAccounts(): AccountsFile {
    this.migrateLegacyMacStoreIfNeeded();
    try {
      const raw = fs.readFileSync(this.accountsPath, "utf8");
      const parsed = JSON.parse(raw) as Partial<AccountsFile>;
      return {
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
        activeAccountID: parsed.activeAccountID ?? null,
      };
    } catch {
      return { accounts: [], activeAccountID: null };
    }
  }

  public saveAccounts(file: AccountsFile): void {
    fs.mkdirSync(path.dirname(this.accountsPath), { recursive: true });
    const tmp = `${this.accountsPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(file, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, this.accountsPath);
  }

  public loadSettings(): SettingsData {
    try {
      const raw = fs.readFileSync(this.settingsPath, "utf8");
      const parsed = JSON.parse(raw) as Partial<SettingsData>;
      return {
        lastCheck: parsed.lastCheck ?? null,
        firedAlerts: Array.isArray(parsed.firedAlerts) ? parsed.firedAlerts : [],
        didInitialLoginSetup: Boolean(parsed.didInitialLoginSetup),
      };
    } catch {
      return { lastCheck: null, firedAlerts: [], didInitialLoginSetup: false };
    }
  }

  public saveSettings(settings: SettingsData): void {
    fs.mkdirSync(path.dirname(this.settingsPath), { recursive: true });
    const tmp = `${this.settingsPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, this.settingsPath);
  }

  private migrateLegacyMacStoreIfNeeded(): void {
    if (process.platform !== "darwin") return;
    if (fs.existsSync(this.accountsPath)) return;
    const legacy = path.join(os.homedir(), "Library", "Application Support", "AGYAccounts", "accounts.json");
    if (!fs.existsSync(legacy)) return;
    try {
      fs.mkdirSync(path.dirname(this.accountsPath), { recursive: true });
      fs.copyFileSync(legacy, this.accountsPath);
    } catch {
      // Ignore migration errors.
    }
  }
}
