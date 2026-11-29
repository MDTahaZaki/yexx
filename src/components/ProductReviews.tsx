import "server-only";
import ReviewsSection from "./ReviewsSection";
import { createClient } from "@/lib/supabase/server";

/**
 * Async Server Component that owns the reviews query, so the product page
 * can render it under its own <Suspense> boundary: the product detail
 * (static data, no network) streams to the browser immediately, and this
 * fills in when Supabase answers — rather than the whole page waiting on
 * the slowest query.
 */
export default async function ProductReviews() {
  // Approved-only, RLS-enforced (reviews_select_own_or_approved) — works
  // for a signed-out visitor too, since "status = 'approved'" doesn't
  // require a matching auth.uid().
  const supabase = await createClient();
  const { data: reviews } = await supabase
    .from("reviews")
    .select("id, rating, title, body, created_at")
    .eq("status", "approved")
    .order("created_at", { ascending: false });

  return (
    <ReviewsSection
      reviews={(reviews ?? []).map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        createdAt: r.created_at,
      }))}
    />
  );
}
