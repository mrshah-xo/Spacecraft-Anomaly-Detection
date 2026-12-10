import type { Metadata } from "next";
/* ASTRO type system (DESIGN.md section 4, docs/brand/design-package.md):
 * two families, non-overlapping roles, plus the code substitution.
 *  - Space Grotesk 600/700 : headings, tracking -0.02em
 *  - Inter 400/500/600     : body and interface, line-height 1.6
 *  - JetBrains Mono 400/500: telemetry, indexes, figures (the declared
 *    substitute for code/data contexts)
 *
 * All three ship self-hosted via @fontsource-variable packages (woff2 +
 * font-display: swap, weight axes 300-700 / 100-900 / 100-800). They
 * replaced next/font/google after Vercel's Turbopack build failed to
 * resolve its generated font modules under a restored build cache
 * ("Can't resolve '@vercel/turbopack-next/internal/font/google/font'").
 * The CSS variables --font-inter / --font-space-grotesk /
 * --font-jetbrains-mono are defined in :root in globals.css.
 */
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "ASTRO — Spacecraft Anomaly Detection",
  description:
    "LSTM anomaly detection on real NASA SMAP and MSL Curiosity rover telemetry, with dynamic thresholding and event-level scoring against 105 expert-labeled anomalies.",
  keywords: [
    "NASA",
    "SMAP",
    "MSL",
    "anomaly detection",
    "LSTM",
    "Telemanom",
    "telemetry",
    "time series",
    "ASTRO",
  ],
  authors: [{ name: "mrshah-xo" }],
  /* Favicon comes from src/app/icon.png (the orbit-star mark) — no explicit
     icons entry so Next.js picks up icon.png + apple-icon.png automatically. */
  openGraph: {
    title: "ASTRO — Spacecraft Anomaly Detection",
    description:
      "Predict normal telemetry with an LSTM, flag where reality stops matching. Real NASA SMAP + MSL data, 105 expert-labeled anomalies.",
    siteName: "ASTRO",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
