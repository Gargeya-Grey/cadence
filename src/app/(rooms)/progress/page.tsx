import type { Metadata } from "next";
import { ProgressBoard } from "@/components/progress-board";

export const metadata: Metadata = {
  title: "Progress — Cadence",
  description: "Saved voice practice sessions on this device.",
};

export default function ProgressPage() {
  return <ProgressBoard />;
}
