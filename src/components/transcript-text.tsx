import { transcriptParts } from "@/lib/coach/text";

export function TranscriptText({ text }: { text: string }) {
  const parts = transcriptParts(text);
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
