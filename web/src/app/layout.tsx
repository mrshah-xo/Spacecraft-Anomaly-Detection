import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Poppins } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

/*
 * Armstrong type system (DESIGN.md section 4) — three roles, no overlap:
 *  - Poppins 300 italic  : display + brand moments (the banner's face)
 *  - Poppins 600          : headings
 *  - IBM Plex Sans 400-600: body + interface
 *  - IBM Plex Mono 400-600: telemetry, section indexes, figures
 */
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Armstrong — Spacecraft Anomaly Detection",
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
  ],
  authors: [{ name: "mrshah-xo" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "Armstrong — Spacecraft Anomaly Detection",
    description:
      "Predict normal telemetry with an LSTM, flag where reality stops matching. Real NASA SMAP + MSL data, 105 expert-labeled anomalies.",
    siteName: "Armstrong",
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
      <body
        className={`${poppins.variable} ${plexSans.variable} ${plexMono.variable} antialiased bg-background text-foreground`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
