import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-16 text-center">
      <p className="label text-xs tracking-[0.2em] text-muted-foreground uppercase">404</p>
      <h1 className="mt-2 font-serif text-3xl tracking-tight">That page is not here.</h1>
      <p className="mt-3 text-base leading-relaxed text-muted-foreground">
        The practice room, progress, and method pages are all still where you left them.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:border-foreground/30"
      >
        Back to practice
      </Link>
    </div>
  );
}
