import { catalogCards, collectionOrders } from "@/lib/data";
import type { Locale } from "@/lib/model";
import { Catalog } from "./catalog";
import type { StoreCategory } from "./routing";

export async function CatalogListing({
  locale,
  category,
}: {
  locale: Locale;
  category?: StoreCategory;
}) {
  const [cards, orders] = await Promise.all([
    catalogCards(),
    category ? collectionOrders() : undefined,
  ]);
  const products = category
    ? cards.filter((card) => card.category === category)
    : cards;
  const savedIds = category ? orders?.[category]?.ids : undefined;
  const publicIds = new Set(products.map((product) => product.id));

  return (
    <Catalog
      key={category ?? "products"}
      locale={locale}
      page="products"
      products={products}
      category={category}
      initialSort="high"
      collectionOrder={savedIds?.filter((id) => publicIds.has(id))}
    />
  );
}
