import { layout } from "@/config/brand";
import { LoadingBar, PageHeaderSkeleton, Skeleton } from "@/components/loading/Skeleton";

/**
 * Account dashboard loading state. The page waits on getUser() plus three
 * Supabase queries before it can render anything, so this matters more
 * here than anywhere else on the site. Mirrors the page's section layout
 * (Profile / Pre-Orders / actions) so the real content swaps in without a
 * layout jump. Also covers the nested login/register/reset routes.
 *
 * Trade-off: because this boundary streams first, the page's own
 * signed-out redirect() arrives as an in-stream client redirect (HTTP 200)
 * rather than a 307. The intended 307 comes from proxy.ts's /account guard,
 * which runs before rendering.
 */
export default function AccountLoading() {
  return (
    <>
      <LoadingBar />
      <PageHeaderSkeleton kicker="Account" />
      <div className={`${layout.container} flex flex-col gap-16 px-6 pb-24 md:px-12 lg:px-20`}>
        {[0, 1].map((i) => (
          <section key={i} className="flex flex-col gap-6 border-t border-ink/12 pt-10">
            <Skeleton className="h-3 w-28" />
            <div className="flex max-w-xl flex-col gap-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-2/3" />
            </div>
          </section>
        ))}
        <span className="sr-only">Loading your account…</span>
      </div>
    </>
  );
}
