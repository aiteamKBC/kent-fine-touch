"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { accessoryDetails } from "@/lib/localization/accessory-details";
import { productLabel } from "@/lib/localization/labels";
import { officeDetails } from "@/lib/localization/office-details";
import {
  available,
  categoryLabels,
  localized,
  maxQuantity,
  money,
  type Locale,
  type PublicProduct,
} from "@/lib/model";
import type { DetailCopy, DetailGallery } from "@/lib/product-detail/types";
import { OfficeGalleryView } from "./office-gallery";
import { ProductCustomization } from "./product-customization";
import { productPhotoName } from "./page-transition";
import { useStore } from "./store-context";
import { text } from "./text";
import styles from "./office-set-details.module.css";

type DetailsProduct = Pick<
  PublicProduct,
  "id" | "title" | "variants" | "customization"
> & {
  category: "crystal" | "accessories";
};
type Tab = "description" | "specs";

function ProductInformation({
  content,
  locale,
}: {
  content: DetailCopy;
  locale: Locale;
}) {
  const t = accessoryDetails[locale];
  const [tab, selectTab] = useState<Tab>("description");
  const hasSpecs = content.specifications.length > 0;
  const tabs: Tab[] = hasSpecs ? ["description", "specs"] : ["description"];
  const keys = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      !hasSpecs ||
      !["Home", "End", "ArrowLeft", "ArrowRight"].includes(event.key)
    )
      return;
    const next =
      event.key === "Home"
        ? "description"
        : event.key === "End"
          ? "specs"
          : tab === "description"
            ? "specs"
            : "description";
    event.preventDefault();
    selectTab(next);
    document.getElementById(`accessory-tab-${next}`)?.focus();
  };
  if (!hasSpecs)
    return (
      <section className={styles.compactInfo}>
        <h2>{t.description}</h2>
        <p>{content.description}</p>
      </section>
    );
  return (
    <section className={styles.compactInfo} aria-label={text[locale].details}>
      <div
        role="tablist"
        aria-label={text[locale].details}
        className={styles.tabs}
      >
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`accessory-tab-${key}`}
            aria-controls={`accessory-panel-${key}`}
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => selectTab(key)}
            onKeyDown={keys}
          >
            {t[key]}
          </button>
        ))}
      </div>
      <div
        id="accessory-panel-description"
        role="tabpanel"
        aria-labelledby="accessory-tab-description"
        className={styles.panel}
        hidden={tab !== "description"}
        tabIndex={0}
      >
        <p>{content.description}</p>
      </div>
      <div
        id="accessory-panel-specs"
        role="tabpanel"
        aria-labelledby="accessory-tab-specs"
        className={styles.panel}
        hidden={tab !== "specs"}
        tabIndex={0}
      >
        <dl>
          {content.specifications.map(({ label, value }) => (
            <div className={styles.specRow} key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function AccessoryProductDetails({
  product,
  locale,
  gallery,
  content,
}: {
  product: DetailsProduct;
  locale: Locale;
  gallery: DetailGallery;
  content: DetailCopy;
}) {
  const ui = text[locale];
  const t = accessoryDetails[locale];
  const labels = officeDetails[locale];
  const { add } = useStore();
  const [variantId, setVariantId] = useState<string | undefined>(
    product.variants[0]?.id,
  );
  const [photo, setPhoto] = useState<string>();
  const [quantity, setQuantity] = useState(1);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const variant = product.variants.find((value) => value.id === variantId);
  const canAdd = Boolean(variant && available(variant));
  const limit = variant ? Math.max(1, maxQuantity(variant)) : 1;
  const title = localized(product.title, locale);
  const category = categoryLabels[product.category][locale];
  // Personalization is free (owner rule).
  const price = variant ? variant.price : 0;
  const changeQuantity = (value: number) =>
    setQuantity(Math.max(1, Math.min(limit, Math.trunc(value) || 1)));
  return (
    <div
      className={`${styles.surface} ${styles.compact}`}
      data-brand-watermarks="product"
      data-product-detail={product.category}
    >
      <div className={styles.layout}>
        <section className={styles.copy} aria-labelledby="accessory-title">
          <nav className={styles.breadcrumb} aria-label={labels.breadcrumb}>
            <Link href={`/${locale}`}>{ui.home}</Link>
            <span aria-hidden>›</span>
            <Link href={`/${locale}/products`}>{ui.products}</Link>
            <span aria-hidden>›</span>
            <Link href={`/${locale}/category/${product.category}`}>
              {category}
            </Link>
          </nav>
          <h1 id="accessory-title">{title}</h1>
          {content.summary && <p className={styles.intro}>{content.summary}</p>}
          <p className={styles.price}>
            {variant && variant.price > 0 ? money(price, locale) : ui.review}
          </p>
          {product.variants.length > 1 && (
            <label className={styles.options}>
              {ui.options}
              <select
                value={variantId}
                onChange={(event) => {
                  const selected = product.variants.find(
                    (item) => item.id === event.target.value,
                  );
                  setVariantId(selected?.id);
                  setQuantity(1);
                  setPhoto(
                    selected &&
                      gallery.product.some(
                        (item) => item.url === selected.image,
                      )
                      ? selected.image
                      : undefined,
                  );
                }}
              >
                {product.variants.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.options
                      .map(
                        (option) =>
                          `${productLabel(option.name, locale)}: ${option.value}`,
                      )
                      .join(" / ")}{" "}
                    · {money(item.price, locale)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {product.customization.enabled && (
            <div className={styles.personalization}>
              <ProductCustomization
                locale={locale}
                customization={product.customization}
                custom={custom}
                setCustom={setCustom}
                setError={setError}
              />
            </div>
          )}
          <div className={styles.purchase}>
            <div
              className={styles.quantity}
              aria-label={ui.quantity}
              role="group"
            >
              <button
                type="button"
                aria-label={labels.less}
                disabled={quantity <= 1}
                onClick={() => changeQuantity(quantity - 1)}
              >
                <Minus size={16} aria-hidden />
              </button>
              <input
                type="number"
                aria-label={ui.quantity}
                min={1}
                max={limit}
                value={quantity}
                onChange={(event) => changeQuantity(Number(event.target.value))}
              />
              <button
                type="button"
                aria-label={labels.more}
                disabled={quantity >= limit}
                onClick={() => changeQuantity(quantity + 1)}
              >
                <Plus size={16} aria-hidden />
              </button>
            </div>
            <button
              type="button"
              className={styles.add}
              disabled={!canAdd}
              onClick={() => {
                if (variant && available(variant))
                  add(product.id, variant, quantity, custom);
              }}
            >
              <ShoppingBag size={19} aria-hidden />
              {t.add}
            </button>
          </div>
          {!canAdd && variant && variant.price > 0 && (
            <p className={styles.notice}>
              {variant.incomplete ? ui.review : ui.out}
            </p>
          )}
          {error && (
            <p role="alert" className={styles.notice}>
              {error}
            </p>
          )}
          <ProductInformation content={content} locale={locale} />
        </section>
        <OfficeGalleryView
          gallery={gallery}
          title={title}
          locale={locale}
          selectedUrl={photo}
          selectPhoto={setPhoto}
          compact
          information={null}
          transitionName={productPhotoName(product.id)}
        />
      </div>
    </div>
  );
}
