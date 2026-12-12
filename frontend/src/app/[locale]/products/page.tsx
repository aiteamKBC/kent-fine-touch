import { publicPageMetadata } from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import { CatalogListing } from "@/components/store/catalog-listing";
import { isLocale } from "@/components/store/routing";
export const dynamic = "force-dynamic";

export default async function ProductsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <CatalogListing locale={locale} />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return publicPageMetadata(locale, "products");
}
