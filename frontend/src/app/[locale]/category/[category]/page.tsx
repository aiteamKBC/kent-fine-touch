import { publicPageMetadata, categorySeoPages } from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import { CatalogListing } from "@/components/store/catalog-listing";
import { isLocale, isStoreCategory } from "@/components/store/routing";
export const dynamic = "force-dynamic";

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ locale: string; category: string }>;
}) {
  const { locale, category } = await params;
  if (!isLocale(locale) || !isStoreCategory(category)) notFound();
  return <CatalogListing locale={locale} category={category} />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; category: string }>;
}) {
  const { locale, category } = await params;
  if (!isLocale(locale)) notFound();
  if (!isStoreCategory(category)) notFound();
  return publicPageMetadata(locale, categorySeoPages[category]);
}
