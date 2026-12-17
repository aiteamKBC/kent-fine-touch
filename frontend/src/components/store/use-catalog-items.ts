import { useEffect, useState } from "react";
import type { CardProduct } from "@/lib/model";

// Loads public card data for the given product IDs only. IDs already requested
// (found or not) are not fetched again, so removing a cart line does not reload.
// A failed request is not counted as an answer: it is tried again shortly, so
// one dropped connection never shows every bag line as unavailable.
export function useCatalogItems(ids: string[], enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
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
    let retry = 0;
    const requested = missingKey.split(",");
    fetch(`/api/catalog/items?ids=${encodeURIComponent(missingKey)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((data: { products: CardProduct[] } | null) => {
        if (cancelled) return;
        if (!data) {
          retry = window.setTimeout(() => setAttempt((n) => n + 1), 4000);
          return;
        }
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
      window.clearTimeout(retry);
    };
  }, [enabled, missingKey, attempt]);
  return {
    loaded: enabled && missing.length === 0,
    products: result.products.filter((p) => ids.includes(p.id)),
  };
}
