import { transcriptParts } from "@/lib/coach/text";

export function TranscriptText({ text, english = true }: { text: string; english?: boolean }) {
  // The filler list is English. "Er" is an ordinary word in German.
  const parts = english ? transcriptParts(text) : [{ text, filler: false }];
  return (
    <>
      {parts.map((part, index) =>
        part.filler ? (
          <mark key={index} className="rounded bg-amber/25 px-0.5 text-foreground">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
