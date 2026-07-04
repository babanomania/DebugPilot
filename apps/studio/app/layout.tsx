import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "DebugPilot Studio"
};

const THEME_INIT_SCRIPT = `
  (function () {
    var stored = window.localStorage.getItem("dp-theme");
    var dark = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", dark);
  })();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
