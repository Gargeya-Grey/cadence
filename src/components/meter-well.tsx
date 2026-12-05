"use client";

import { Button } from "@/components/ui/button";
import { Waveform } from "@/components/waveform";
import type { LiveSnapshot } from "@/lib/coach/metrics";
import { formatClock } from "@/lib/format";
import { loudnessMeterAria } from "@/lib/meter-a11y";
import { cn } from "@/lib/utils";

export function MeterWell({
  live,
  pinned,
  clockMs,
  onPin,
  pinEnabled,
}: {
  live: LiveSnapshot;
  pinned: boolean;
  clockMs: number;
  onPin: () => void;
  pinEnabled: boolean;
}) {
  return (
    <aside aria-label="Live meters" className="rounded-[28px] bg-booth p-4 text-booth-ink sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="label text-xs tracking-[0.18em] text-booth-muted uppercase">The room</p>
        <p className="mono font-mono text-sm text-booth-muted tabular-nums">{formatClock(clockMs)}</p>
      </div>
      <Waveform values={live.wave} relative={live.waveRelative} />
      <LoudnessMeter relative={live.relativeDb} ready={live.levelDb != null} speaking={live.speakingNow} />
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat
          label="Pace"
          value={live.paceWpm == null ? "—" : `${Math.round(live.paceWpm)}`}
          unit={live.paceWpm == null ? "" : "wpm"}
          hint={
            live.paceSource === "rhythm"
              ? "Estimated from rhythm"
              : live.paceSource === "words"
                ? "From the words"
                : "Waiting for speech"
          }
        />
        <Stat
          label="Melody"
          value={melodyWord(live.melodyLabel)}
          hint={
            live.melodySpread == null ? "Pitch appears as you speak" : `${live.melodySpread.toFixed(1)} semitones`
          }
        />
        <Stat
          label="Rashness"
          value={live.levelDb == null ? "\u2014" : rashWord(live.rashLabel)}
          hint={
            live.rashJumps === 0
              ? "Sudden jumps in loudness"
              : `${live.rashJumps} jump${live.rashJumps === 1 ? "" : "s"}`
          }
          tone={live.rashLabel === "rash" ? "clay" : live.rashLabel === "edgy" ? "amber" : "sage"}
        />
        <Stat
          label="Edge"
          value={live.edge == null ? "—" : String(live.edge)}
          hint="Consonant energy"
        />
      </div>
      {live.scriptScore != null || live.warmth != null || live.definiteFillers > 0 ? (
        <div className="mt-4 space-y-1 text-sm leading-relaxed text-booth-muted">
          {live.scriptScore != null ? (
            <p>
              Transcript match {live.scriptScore}
              {live.scriptMiss ? ` · first difference “${live.scriptMiss}”` : ""}
            </p>
          ) : null}
          {live.warmth != null ? <p>Warmth {live.warmth}, from the wording.</p> : null}
          {live.definiteFillers > 0 ? (
            <p>
              {live.definiteFillers} filler{live.definiteFillers === 1 ? "" : "s"}
              {live.lastFiller ? ` · last one “${live.lastFiller}”` : ""}
            </p>
          ) : null}
        </div>
      ) : null}
      {pinEnabled ? (
        <Button
          type="button"
          variant="outline"
          className="mt-4 h-10 w-full border-white/15 bg-transparent text-booth-ink hover:bg-white/10"
          onClick={onPin}
        >
          {pinned ? "Level is set" : "Set this as my level"}
        </Button>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-booth-muted">
          The green band is your level, once a sentence has set it. You can lock it while you speak.
        </p>
      )}
    </aside>
  );
}

function LoudnessMeter({
  relative,
  ready,
  speaking,
}: {
  relative: number | null;
  ready: boolean;
  speaking: boolean;
}) {
  const shown = ready && relative != null ? Math.min(12, Math.max(-12, relative)) : 0;
  const percent = ((shown + 12) / 24) * 100;
  const zoneStart = ((-3.5 + 12) / 24) * 100;
  const zoneWidth = (7 / 24) * 100;

  let stateLabel = "Finding your level";
  let holding = false;
  if (ready && relative != null) {
    if (relative > 6) stateLabel = "Pushing";
    else if (relative < -6) stateLabel = "Falling away";
    else stateLabel = "In the pocket";
    holding = !speaking;
  }
  const caption =
    ready && relative != null
      ? `${stateLabel}.${holding ? " Holding." : ""}`
      : "Finding your level. Speak a sentence.";

  return (
    <div className="mt-4">
      <div className="flex items-end justify-between gap-3">
        <p className="label text-xs tracking-[0.16em] text-booth-muted uppercase">Loudness</p>
        <p className="num font-mono text-4xl leading-none tabular-nums">
          {ready && relative != null ? `${relative > 0 ? "+" : ""}${relative.toFixed(1)}` : "—"}
          <span className="ml-1 font-sans text-sm text-booth-muted">dB</span>
        </p>
      </div>
      <div
        className="relative mt-3 h-3 rounded-full bg-white/10"
        {...loudnessMeterAria(ready, relative, shown, stateLabel, holding)}
      >
        <div
          className="absolute inset-y-0 rounded-full bg-sage-bright/70"
          style={{ left: `${zoneStart}%`, width: `${zoneWidth}%` }}
        />
        {ready && relative != null ? (
          <div
            className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-2 border-booth bg-amber-bright"
            style={{ left: `calc(${percent}% - 8px)` }}
          />
        ) : null}
      </div>
      <p className="mt-2 text-sm text-booth-muted">{caption}</p>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  hint,
  tone = "ink",
}: {
  label: string;
  value: string;
  unit?: string;
  hint: string;
  tone?: "ink" | "sage" | "amber" | "clay";
}) {
  return (
    <div className="rounded-2xl bg-white/5 px-3 py-3">
      <p className="label text-xs tracking-[0.14em] text-booth-muted uppercase">{label}</p>
      <p
        className={cn(
          "num mt-1 font-mono text-2xl leading-none capitalize",
          tone === "sage" && "text-sage-bright",
          tone === "amber" && "text-amber-bright",
          tone === "clay" && "text-clay-bright",
        )}
      >
        {value}
        {unit ? <span className="ml-1 font-sans text-xs text-booth-muted">{unit}</span> : null}
      </p>
      <p className="label mt-2 text-xs leading-snug text-booth-muted">{hint}</p>
    </div>
  );
}

function melodyWord(label: LiveSnapshot["melodyLabel"]): string {
  if (label === "listening") return "—";
  return label;
}

function rashWord(label: LiveSnapshot["rashLabel"]): string {
  if (label === "edgy") return "Edgy";
  if (label === "rash") return "Rash";
  return "Smooth";
}
