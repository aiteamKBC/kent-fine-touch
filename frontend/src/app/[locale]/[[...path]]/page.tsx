import { notFound } from "next/navigation";
import { publicCatalog } from "@/lib/data";
import Store from "@/components/store";
export const dynamic = "force-dynamic";
const routes = [
  "products",
  "category",
  "product",
  "search",
  "cart",
  "wishlist",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "checkout",
  "order-confirmation",
  "account",
  "tracking",
  "returns",
  "about",
  "contact",
  "faq",
  "policies",
];
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; path?: string[] }>;
}) {
  const { locale, path = [] } = await params;
  if (locale !== "ar" && locale !== "en") notFound();
  if (path[0] && !routes.includes(path[0])) notFound();
  const products = await publicCatalog();
  if (
    path[0] === "product" &&
    !products.some((p) => p.handle === decodeURIComponent(path[1] || ""))
  )
    notFound();
  if (
    path[0] === "category" &&
    !["office-sets", "accessories", "crystal"].includes(path[1])
  )
    notFound();
  return (
    <Store
      key={`${locale}/${path.join("/")}`}
      locale={locale}
      path={path}
      products={products}
    />
  );
}
