# QuotaBar

Multi-account Antigravity quota monitor, reset tracker, and guided switcher for **macOS** and **Windows**, built with **Electron**, **Next.js**, **TypeScript**, and **Tailwind CSS**.

## Features
- **Menu bar / System tray status:** Shows `5h` and `Weekly` remaining percentages at a glance (macOS menu-bar text + icon; Windows tray ring + tooltip).
- **Auto-detection:** Automatically detects, adds, and switches to the currently logged-in Antigravity account via the official `agy usage --json` CLI without storing passwords or tokens.
- **Google profile pictures:** Reads non-secret display metadata (`picture_url`, `full_name`) from local browser `Preferences` files.
- **Multi-account credits dashboard:** View every account's `5-hour` and `Weekly` limits, paused state when weekly hits `0%`, and exact weekly reset dates/countdowns.
- **Low-quota & reset alerts:** Desktop notifications at `10%` and `5%` remaining and when depleted limits reset.
- **Guided account switch:** Brings Antigravity to the front, copies the target email to your clipboard, and detects when sign-in completes.

## Development & Packaging
```bash
npm install
npm test
npm run build
```

- **macOS (Universal `.dmg` & `.zip`):** `npm run pack:mac`
- **Windows (`.exe` NSIS installer & portable):** `npm run pack:win` (run on Windows, or use the included GitHub Actions workflow `.github/workflows/release.yml`)

## Credits
Built by **Azizur Rahaman** — [azizurrahaman.com](https://azizurrahaman.com)
