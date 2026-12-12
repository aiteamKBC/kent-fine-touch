import { notFound, redirect } from "next/navigation";
import { isLocale } from "@/components/store/routing";

// The wishlist was removed (owner decision); old links open the products.
export default async function Wishlist({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}/products`);
}
