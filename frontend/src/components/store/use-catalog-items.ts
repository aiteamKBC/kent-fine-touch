"use client";
import { useEffect, useState } from "react";
import type { CardProduct } from "@/lib/model";

// Loads public card data for the given product IDs only. IDs already requested
// (found or not) are not fetched again, so removing a cart line does not reload.
export function useCatalogItems(ids: string[], enabled: boolean) {
  const [result, setResult] = useState<{
    requested: string[];
    products: CardProduct[];
  }>({ requested: [], products: [] });
  const missing = [...new Set(ids)]
    .filter((id) => !result.requested.includes(id))
    .sort();
  const missingKey = missing.join(",");
  useEffect(() => {
    if (!enabled || !missingKey) return;
    let cancelled = false;
    const requested = missingKey.split(",");
    fetch(`/api/catalog/items?ids=${encodeURIComponent(missingKey)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .catch(() => ({ products: [] }))
      .then((data: { products: CardProduct[] }) => {
        if (cancelled) return;
        setResult((prev) => ({
          requested: [...prev.requested, ...requested],
          products: [
            ...prev.products,
            ...data.products.filter(
              (p) => !prev.products.some((x) => x.id === p.id),
            ),
          ],
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, missingKey]);
  return {
    loaded: enabled && missing.length === 0,
    products: result.products.filter((p) => ids.includes(p.id)),
  };
}
