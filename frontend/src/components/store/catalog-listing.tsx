import type { CardProduct, Locale } from "@/lib/model";
import { Catalog } from "./catalog";
import type { StoreCategory } from "./routing";

// All products, or one category in its saved collection order.
export function CatalogListing({
  locale,
  category,
  products: cards,
  collections,
}: {
  locale: Locale;
  category?: StoreCategory;
  products: CardProduct[];
  collections: Partial<Record<StoreCategory, string[]>>;
}) {
  const products = category
    ? cards.filter((card) => card.category === category)
    : cards;
  const savedIds = category ? collections[category] : undefined;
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
