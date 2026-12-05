"use client";

import { Button } from "@/components/ui/button";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-16 text-center">
      <p className="label text-xs tracking-[0.2em] text-muted-foreground uppercase">Something broke</p>
      <h1 className="mt-2 font-serif text-3xl tracking-tight">This page hit an error.</h1>
      <p className="mt-3 text-base leading-relaxed text-muted-foreground">
        Cadence could not finish rendering this view. Your saved practice history on this device is untouched.
      </p>
      {process.env.NODE_ENV !== "production" && error?.message ? (
        <pre className="mt-5 overflow-x-auto rounded-xl border border-border bg-paper p-3 text-left text-xs leading-relaxed">
          {error.message}
        </pre>
      ) : null}
      <Button type="button" className="mt-6 h-11 rounded-full px-5" onClick={() => reset()}>
        Try again
      </Button>
    </div>
  );
}
