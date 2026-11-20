import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  title: "Cadence — voice practice",
  description:
    "A practice room that listens for loudness, pace, rashness, melody, articulation, and warmth, then tells you the one thing to change.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <footer className="mx-auto w-full max-w-6xl px-5 py-8 text-xs leading-relaxed text-muted-foreground">
          Cadence measures loudness, pitch, and pace on this device. Transcripts use the browser’s speech recognizer.
        </footer>
      </body>
    </html>
  );
}
