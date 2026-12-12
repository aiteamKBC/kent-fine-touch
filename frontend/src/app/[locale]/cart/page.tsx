import { privatePageMetadata } from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import { CartPage } from "@/components/store/cart-page";
import { isLocale } from "@/components/store/routing";

export default async function Cart({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <CartPage locale={locale} />;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return privatePageMetadata(locale, "cart");
}
