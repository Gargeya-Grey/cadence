"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatClock } from "@/lib/format";
import type { Take } from "@/lib/takes";
import { cn } from "@/lib/utils";

export function TakePlayer({ take, autoPlay = false }: { take: Take; autoPlay?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [played, setPlayed] = useState(0);
  const [broken, setBroken] = useState(false);
  const { sound, outline, number } = take;
  /** Coming back from another page reconnects the player, and must not start the voice again. */
  const started = useRef(false);
  const lengthMs = take.review.durationMs;

  useEffect(() => {
    const player = audio.current;
    if (!player || !sound) return;
    const url = URL.createObjectURL(sound);
    player.src = url;
    if (autoPlay && !started.current) {
      started.current = true;
      void player.play().catch(() => {});
    }
    return () => {
      player.pause();
      player.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [sound, autoPlay]);

  if (!sound || broken) {
    return <p className="text-sm text-muted-foreground">This browser could not play back take {number}.</p>;
  }

  function toggle() {
    const player = audio.current;
    if (!player) return;
    if (player.paused) {
      void player.play().catch((error: unknown) => {
        // Pausing before the sound begins also rejects, and the take is fine.
        if (error instanceof DOMException && error.name === "NotSupportedError") setBroken(true);
      });
    }
    else player.pause();
  }

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-border bg-paper px-4 py-3">
      <button
        type="button"
        onClick={toggle}
        aria-label={`${playing ? "Pause" : "Play"} take ${number}`}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {playing ? <Pause className="size-4 fill-current" aria-hidden /> : <Play className="ml-0.5 size-4 fill-current" aria-hidden />}
      </button>
      <p className="shrink-0 text-base leading-tight">
        Take {number}
        <span className="block font-mono text-sm text-muted-foreground tabular-nums">{formatClock(lengthMs)}</span>
      </p>
      <div className="flex h-9 min-w-0 flex-1 items-center gap-px" aria-hidden>
        {outline.map((height, bar) => (
          <span
            key={bar}
            className={cn("min-w-0 flex-1 rounded-full", (bar + 0.5) / outline.length <= played ? "bg-sage" : "bg-foreground/25")}
            style={{ height: `${Math.max(6, height * 100)}%` }}
          />
        ))}
      </div>
      <audio
        ref={audio}
        onPlay={(event) => {
          // One voice at a time.
          for (const other of document.querySelectorAll("audio")) if (other !== event.currentTarget) other.pause();
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEmptied={() => {
          setPlaying(false);
          setPlayed(0);
        }}
        onTimeUpdate={(event) => setPlayed(Math.min(1, (event.currentTarget.currentTime * 1000) / Math.max(1, lengthMs)))}
        onEnded={() => {
          setPlaying(false);
          setPlayed(0);
        }}
        onError={(event) => {
          if (event.currentTarget.getAttribute("src")) setBroken(true);
        }}
      />
    </div>
  );
}
