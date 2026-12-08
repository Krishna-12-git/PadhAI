import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  APP_NAME,
  APP_TAGLINE,
} from "@/lib/shared/constants";
import "./globals.css";

const publicDescription = "Explore questions with PadhAI, a conversation-first tutor with experimental on-device AI.";

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — ${APP_TAGLINE}`,
    template: `%s | ${APP_NAME}`,
  },
  description: publicDescription,
  applicationName: APP_NAME,
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
  openGraph: {
    title: `${APP_NAME} — AI Learning Tutor`,
    description: publicDescription,
    siteName: APP_NAME,
    type: "website",
  },
  twitter: {
    card: "summary",
    title: `${APP_NAME} — AI Learning Tutor`,
    description: publicDescription,
  },
};

const THEME_INIT_SCRIPT = `
  (function() {
    try {
      var saved = localStorage.getItem("mindbridge-theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.setAttribute("data-theme", saved);
      } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        document.documentElement.setAttribute("data-theme", "dark");
      } else {
        document.documentElement.setAttribute("data-theme", "light");
      }
    } catch (e) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col antialiased selection:bg-[#A78BFA]/30">
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
