import { layout, type } from "@/config/brand";

/**
 * Loading-state primitives, shared by the route `loading.tsx` files
 * (account, preorder — the routes that block on Supabase before they can
 * render) and by in-page `<Suspense>` fallbacks (product reviews). Server Components with zero client JS —
 * the whole point of a loading state is to paint instantly, so nothing here
 * may pull in motion/three or wait on hydration.
 */

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-ink/[0.07] motion-reduce:animate-none ${className}`}
    />
  );
}

/** Mirrors PageHeader's spacing exactly, so the real header swaps in
 *  without the content below it jumping. */
export function PageHeaderSkeleton({ kicker }: { kicker?: string }) {
  return (
    <div className={`${layout.container} px-6 pt-[calc(var(--nav-h)+3rem)] pb-16 md:px-12 lg:px-20`}>
      {kicker ? (
        <p className={`${type.eyebrow} mb-4 text-gold-deep`}>{kicker}</p>
      ) : (
        <Skeleton className="mb-4 h-3 w-24" />
      )}
      <Skeleton className="h-[clamp(2.25rem,6vw,4.5rem)] w-full max-w-xl" />
      <Skeleton className="mt-6 h-4 w-full max-w-md" />
      <Skeleton className="mt-2 h-4 w-2/3 max-w-sm" />
    </div>
  );
}

/** Thin indeterminate gold bar pinned under the fixed Nav — the "something
 *  is happening" signal, visible even when the skeleton below it is
 *  scrolled out of view. */
export function LoadingBar() {
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      aria-busy="true"
      className="fixed inset-x-0 top-[var(--nav-h)] z-[60] h-[2px] overflow-hidden bg-gold/15"
    >
      <div className="h-full w-1/3 animate-[loading-bar_1.1s_ease-in-out_infinite] bg-gold motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  );
}

/** Placeholder for a list of reviews — same section shell as ReviewsSection. */
export function ReviewsSkeleton() {
  return (
    <section className={`${layout.section} bg-bone-deep text-ink`} aria-busy="true">
      <div className={`${layout.container} max-w-3xl`}>
        <h2 className={`${type.h3} mb-8 font-medium uppercase`}>Reviews</h2>
        <ul className="flex flex-col divide-y divide-ink/12 border-t border-ink/12">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex flex-col gap-3 py-6">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </li>
          ))}
        </ul>
        <span className="sr-only">Loading reviews…</span>
      </div>
    </section>
  );
}
