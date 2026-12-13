"use client";
import { useState, ViewTransition } from "react";
import Link from "next/link";
import { Package, ShoppingBag } from "lucide-react";
import {
  available,
  categoryLabels,
  localized,
  maxQuantity,
  money,
  type Locale,
  type PublicProduct,
} from "@/lib/model";
import { useStore } from "./store-context";
import { productPhotoName } from "./page-transition";
import { ProductCustomization } from "./product-customization";
import { text } from "./text";
import { productLabel } from "@/lib/localization/labels";

// Product detail: gallery, variants, customization and purchase controls.
// Receives only the one product being viewed.
export function ProductDetails({
  product: p,
  locale,
}: {
  product: PublicProduct;
  locale: Locale;
}) {
  const { add } = useStore();
  const t = text[locale];
  const [variantId, setVariant] = useState(p.variants[0]?.id);
  const v = p.variants.find((v) => v.id === variantId) || p.variants[0];
  const [photo, setPhoto] = useState(p.images[0]?.url);
  const [quantity, setQuantity] = useState(1);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  return (
    <section className="container section">
      <div className="breadcrumb">
        <Link href={`/${locale}/products`}>{t.products}</Link>
        <span>/</span>
        <span>{localized(p.title, locale)}</span>
      </div>
      <div className="detail-grid">
        <div className="gallery">
          <ViewTransition
            name={productPhotoName(p.id)}
            share="morph"
            default="none"
          >
            <div className="gallery-main">
              {photo ? (
                <img
                  src={photo}
                  alt={
                    p.images.find((i) => i.url === photo)?.alt ||
                    localized(p.title, locale)
                  }
                />
              ) : (
                <Package size={60} />
              )}
            </div>
          </ViewTransition>
          <div className="thumbnails">
            {p.images.map((i, index) => (
              <button
                className={i.url === photo ? "selected" : ""}
                key={i.url}
                onClick={() => setPhoto(i.url)}
                aria-label={`${t.details} ${index + 1}`}
              >
                <img
                  src={i.url}
                  alt={i.alt || `${localized(p.title, locale)} ${index + 1}`}
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        </div>
        <div className="detail-copy">
          <span className="eyebrow orange">
            {categoryLabels[p.category][locale]}
          </span>
          <h1>{localized(p.title, locale)}</h1>
          <p className="detail-price">
            {v?.price > 0 ? money(v.price, locale) : t.review}
          </p>
          <span
            className={`stock-status ${v && available(v) ? "in-stock" : ""}`}
          >
            {v && available(v)
              ? t.stock
              : v?.price <= 0 || v?.incomplete
                ? t.review
                : t.out}
          </span>
          {p.variants.length > 1 && (
            <label>
              {t.options}
              <select
                value={variantId}
                onChange={(e) => {
                  setVariant(e.target.value);
                  setQuantity(1);
                  const image = p.variants.find(
                    (v) => v.id === e.target.value,
                  )?.image;
                  if (image) setPhoto(image);
                }}
              >
                {p.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.options
                      .map((o) => `${productLabel(o.name, locale)}: ${o.value}`)
                      .join(" / ")}{" "}
                    · {money(v.price, locale)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ProductCustomization
            locale={locale}
            customization={p.customization}
            custom={custom}
            setCustom={setCustom}
            setError={setError}
          />
          <div className="purchase-row">
            <label className="sr-only" htmlFor="quantity">
              {t.quantity}
            </label>
            <input
              id="quantity"
              type="number"
              min="1"
              max={v ? maxQuantity(v) : 1}
              value={quantity}
              onChange={(e) =>
                setQuantity(
                  Math.max(
                    1,
                    Math.min(
                      v ? maxQuantity(v) : 1,
                      Number(e.target.value) || 1,
                    ),
                  ),
                )
              }
            />
            <button
              className="button"
              disabled={!v || !available(v)}
              onClick={() => {
                if (v) {
                  add(p.id, v, quantity, custom);
                  setError("");
                }
              }}
            >
              <ShoppingBag size={19} />
              {t.add}
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="product-description">
            <h2>{t.details}</h2>
            {localized(p.description, locale) ? (
              <div
                className="prose"
                dangerouslySetInnerHTML={{
                  __html: localized(p.description, locale),
                }}
              />
            ) : (
              <p className="muted">
                {locale === "ar"
                  ? "لم تُضف تفاصيل إضافية لهذا المنتج بعد."
                  : "No additional details have been provided yet."}
              </p>
            )}
            {Object.entries(p.attributes).length > 0 && (
              <dl>
                {Object.entries(p.attributes).map(([key, value]) => (
                  <div key={key}>
                    <dt>{productLabel(key, locale)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
