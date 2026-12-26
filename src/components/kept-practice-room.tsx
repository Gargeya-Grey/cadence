"use client";

import { usePathname } from "next/navigation";
import { Activity } from "react";
import { PracticeRoom } from "@/components/practice-room";

/** Hidden, not removed, on the other pages, so that reading Method or Progress does not cost a take. */
export function KeptPracticeRoom() {
  return (
    <Activity mode={usePathname() === "/" ? "visible" : "hidden"}>
      <PracticeRoom />
    </Activity>
  );
}
