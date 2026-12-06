import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuotaBar",
  description: "Antigravity multi-account quota monitor and switcher",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased select-none bg-transparent text-zinc-900 dark:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
