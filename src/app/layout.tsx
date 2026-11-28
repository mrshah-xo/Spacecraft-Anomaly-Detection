import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Spacecraft Anomaly Detection — Mission Control",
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
  authors: [{ name: "Mission Control" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "Spacecraft Anomaly Detection — Mission Control",
    description:
      "Predict normal telemetry with an LSTM, flag where reality stops matching. Real NASA SMAP + MSL data, 105 expert-labeled anomalies.",
    siteName: "Spacecraft Anomaly Detection",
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
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
