import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Literata, IBM_Plex_Mono } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
});

const reading = Literata({
  subsets: ["latin"],
  variable: "--font-literata",
});

const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: "400", variable: "--font-plex" });

export const metadata: Metadata = {
  title: "Cadence — voice practice",
  description:
    "A practice room that listens for your volume, pace, pauses, and melody, then tells you the one thing to change.",
};

/** Lets the bottom bar on a phone keep clear of the home indicator. */
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${reading.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-foreground focus:px-4 focus:py-2 focus:text-background"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
        <footer className="mx-auto w-full max-w-6xl px-5 py-8 text-xs leading-relaxed text-muted-foreground">
          Cadence measures loudness, pitch, and pauses on this device, and keeps no recording once you close the page. Transcripts use the browser’s speech recognizer.
        </footer>
      </body>
    </html>
  );
}
