import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { AuthLinkHandler } from "@/components/auth/AuthLinkHandler";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TradingMG Pro",
  description: "Journal de trading d'équipe en R-multiples",
};

const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem("theme");
    var cookie = document.cookie.match(/(?:^|; )theme=(light|dark)/);
    var theme = stored === "light" || stored === "dark" ? stored : cookie ? cookie[1] : "light";
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.style.colorScheme = theme;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {themeScript}
        </Script>
      </head>
      <body className="min-h-full">
        <AuthLinkHandler />
        {children}
      </body>
    </html>
  );
}
