"use client";
import { ViewTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, ShoppingCart } from "lucide-react";
import {
  available,
  categoryLabels,
  localized,
  money,
  type CardProduct,
  type Locale,
} from "@/lib/model";
import { useStore } from "./store-context";
import { text } from "./text";
import { productPhotoName } from "./page-transition";

import { lowestPrice } from "@/lib/model";
export { lowestPrice };

export function ProductCard({
  product: p,
  locale,
  addLabel = text[locale].add,
}: {
  product: CardProduct;
  locale: Locale;
  addLabel?: string;
}) {
  const t = text[locale];
  const base = `/${locale}`;
  const router = useRouter();
  const { add } = useStore();
  const name = localized(p.title, locale);
  const v = p.variants.find(available);
  const direct = p.variants.length === 1 && !!v;
  const price = lowestPrice(p);
  return (
    <article className="product-card">
      <div className="product-visual">
        <Link href={`${base}/product/${p.handle}`} aria-label={name}>
          {p.image ? (
            <ViewTransition
              name={productPhotoName(p.id)}
              share="morph"
              default="none"
            >
              <img src={p.image.url} alt={p.image.alt || name} loading="lazy" />
            </ViewTransition>
          ) : (
            <div className="image-placeholder">
              <Package size={40} />
            </div>
          )}
        </Link>
        {!p.variants.some(available) && (
          <span className="stock-badge">
            {p.variants.every((v) => v.price <= 0 || v.incomplete)
              ? t.review
              : t.out}
          </span>
        )}
      </div>
      <div className="product-meta">
        <span className="sr-only">{categoryLabels[p.category][locale]}</span>
        <h3>
          <Link href={`${base}/product/${p.handle}`}>{name}</Link>
        </h3>
        <div className="product-bottom">
          <span className="price">
            {Number.isFinite(price) ? money(price, locale) : t.review}
          </span>
          <button
            className="bag-button"
            onClick={() =>
              direct && v
                ? add(p.id, v, 1)
                : router.push(`${base}/product/${p.handle}`)
            }
            disabled={!p.variants.some(available)}
          >
            <ShoppingCart size={16} aria-hidden="true" />
            {/* Multi-variant products open their page to choose options. */}
            {direct || !v
              ? addLabel
              : locale === "ar"
                ? "اختر الخيارات"
                : "Choose options"}
          </button>
        </div>
      </div>
    </article>
  );
}
