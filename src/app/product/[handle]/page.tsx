import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { findProduct, products } from "@/lib/products";
import ProductDetail from "@/components/ProductDetail";
import ProductReviews from "@/components/ProductReviews";
import { ReviewsSkeleton } from "@/components/loading/Skeleton";

export function generateStaticParams() {
  return products.map((product) => ({ handle: product.handle }));
}

export async function generateMetadata(props: PageProps<"/product/[handle]">): Promise<Metadata> {
  const { handle } = await props.params;
  const product = findProduct(handle);
  if (!product) return {};
  return {
    title: `${product.title} — YEXX Energy Drink`,
    description: product.description,
  };
}

export default async function ProductPage(props: PageProps<"/product/[handle]">) {
  const { handle } = await props.params;
  const product = findProduct(handle);
  // notFound() must run before any Suspense boundary starts streaming, so
  // an unknown handle gets a real 404 status rather than a 200 soft-404.
  // (This is also why this route deliberately has no loading.tsx — that
  // would wrap the whole page and begin streaming before this line runs.)
  if (!product) notFound();

  return (
    <>
      <ProductDetail product={product} />
      <Suspense fallback={<ReviewsSkeleton />}>
        <ProductReviews />
      </Suspense>
    </>
  );
}
