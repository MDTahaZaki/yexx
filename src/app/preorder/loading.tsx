import { layout } from "@/config/brand";
import { LoadingBar, PageHeaderSkeleton, Skeleton } from "@/components/loading/Skeleton";

/**
 * Pre-order loading state. The page can't pick which of its three views to
 * show (signed-out / unconfirmed email / the form) until getUser() and the
 * profile + existing-preorder queries return, so it shows this instead of
 * freezing the previous page during navigation.
 */
export default function PreorderLoading() {
  return (
    <>
      <LoadingBar />
      <PageHeaderSkeleton kicker="Pre-Order" />
      <div className={`${layout.container} max-w-lg px-6 pb-24 md:px-12 lg:px-20`}>
        <div className="flex flex-col gap-4 border-t border-ink/12 pt-10">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-40" />
        </div>
        <span className="sr-only">Loading pre-order…</span>
      </div>
    </>
  );
}
