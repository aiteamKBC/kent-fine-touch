import { privatePageMetadata } from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import { catalogCards } from "@/lib/data";
import { Catalog } from "@/components/store/catalog";
import { isLocale } from "@/components/store/routing";
export const dynamic = "force-dynamic";

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.slice(0, 100) ?? "";
  return (
    <Catalog
      locale={locale}
      page="search"
      products={await catalogCards()}
      initialQuery={query}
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
  return privatePageMetadata(locale, "search");
}
