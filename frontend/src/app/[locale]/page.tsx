import { publicPageMetadata } from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import { catalogCards, collectionOrders } from "@/lib/data";
import { applyOrder } from "@/lib/collections";
import { backend } from "@/lib/backend";
import { Home, type HomeData } from "@/components/store/home";
import type { StoreReview } from "@/components/store/home-reviews";
import { isLocale, storeCategories } from "@/components/store/routing";
export const dynamic = "force-dynamic";

// Homepage: sends eight office-set cards (the saved collection order, else
// highest price first) and category images/counts, instead of the whole
// catalog. The hero uses the approved design photograph.
export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [cards, orders, reviews, video] = await Promise.all([
    catalogCards(),
    collectionOrders(),
    backend<{ reviews: StoreReview[] }>("storefront/reviews")
      .then((r) => r.data?.reviews ?? [])
      .catch(() => []),
    backend<{
      video: {
        src: string;
        title: string;
        eyebrow?: string;
        subtitle?: string;
      } | null;
    }>("storefront/home-video")
      .then((r) => r.data?.video ?? null)
      .catch(() => null),
  ]);
  const categories = Object.fromEntries(
    storeCategories.map((c) => {
      const inCategory = cards.filter((p) => p.category === c);
      return [
        c,
        { image: inCategory[0]?.image?.url ?? null, count: inCategory.length },
      ];
    }),
  ) as HomeData["categories"];
  return (
    <Home
      locale={locale}
      categories={categories}
      featured={applyOrder(
        cards.filter((p) => p.category === "office-sets"),
        orders["office-sets"]?.ids,
      ).slice(0, 8)}
      reviews={reviews}
      video={video}
    />
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return publicPageMetadata(locale, "home");
}
