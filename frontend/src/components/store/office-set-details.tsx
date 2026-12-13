"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import {
  available,
  localized,
  maxQuantity,
  money,
  type Bilingual,
  type Locale,
  type PublicProduct,
} from "@/lib/model";
import type { OfficeGallery } from "@/lib/office-sets/presentation";
import { officeDetails } from "@/lib/localization/office-details";
import { productLabel } from "@/lib/localization/labels";
import { OfficeGalleryView } from "./office-gallery";
import { productPhotoName } from "./page-transition";
import { ProductCustomization } from "./product-customization";
import { useStore } from "./store-context";
import { text } from "./text";
import styles from "./office-set-details.module.css";

type Product = Pick<
  PublicProduct,
  "id" | "title" | "variants" | "customization"
>;
const tabs = ["description", "contents", "specs"] as const;
type Tab = (typeof tabs)[number];

export function OfficeSetDetails({
  product,
  locale,
  gallery,
  description,
  contents,
  woodConfirmed,
}: {
  product: Product;
  locale: Locale;
  gallery: OfficeGallery;
  description: string;
  contents: Bilingual[];
  woodConfirmed: boolean;
}) {
  const ui = text[locale];
  const t = officeDetails[locale];
  const { add } = useStore();
  const [variantId, setVariantId] = useState<string | undefined>(
    product.variants[0]?.id,
  );
  const [quantity, setQuantity] = useState(1);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [tab, setTab] = useState<Tab>("description");
  const variant = product.variants.find((item) => item.id === variantId);
  const canAdd = Boolean(variant && available(variant));
  const limit = variant ? Math.max(1, maxQuantity(variant)) : 1;
  const title = localized(product.title, locale);
  // Personalization is free (owner rule).
  const price = variant ? variant.price : 0;
  const changeQuantity = (value: number) =>
    setQuantity(Math.max(1, Math.min(limit, Math.trunc(value) || 1)));
  const tabKeys = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.indexOf(tab);
    const step = locale === "ar" ? -1 : 1;
    let next: Tab;
    if (event.key === "Home") next = tabs[0];
    else if (event.key === "End") next = tabs[tabs.length - 1];
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight")
      next =
        tabs[
          (index + step * (event.key === "ArrowRight" ? 1 : -1) + tabs.length) %
            tabs.length
        ];
    else return;
    event.preventDefault();
    setTab(next);
    document.getElementById(`office-tab-${next}`)?.focus();
  };
  const information = (
    <div className={styles.information}>
      <div role="tablist" aria-label={ui.details} className={styles.tabs}>
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`office-tab-${key}`}
            aria-controls={`office-panel-${key}`}
            aria-selected={key === tab}
            tabIndex={key === tab ? 0 : -1}
            onKeyDown={tabKeys}
            onClick={() => setTab(key)}
          >
            {t[key]}
          </button>
        ))}
      </div>
      {tabs.map((key) => (
        <div
          key={key}
          className={styles.panel}
          role="tabpanel"
          id={`office-panel-${key}`}
          aria-labelledby={`office-tab-${key}`}
          hidden={tab !== key}
          tabIndex={0}
        >
          {key === "description" && (
            <p>{description || t.descriptionPending}</p>
          )}
          {key === "contents" &&
            (contents.length ? (
              <ul>
                {contents.map((item, index) => (
                  <li key={`${index}-${item.ar}`}>{localized(item, locale)}</li>
                ))}
              </ul>
            ) : (
              <p>{t.noContents}</p>
            ))}
          {key === "specs" &&
            (woodConfirmed ? (
              <dl>
                <dt>{t.material}</dt>
                <dd>{t.wood}</dd>
              </dl>
            ) : (
              <p>{t.specsPending}</p>
            ))}
        </div>
      ))}
    </div>
  );
  return (
    <div
      className={`${styles.surface} ${styles.officeSet}`}
      data-brand-watermarks="product"
    >
      <div className={styles.layout}>
        <section className={styles.copy}>
          <nav className={styles.breadcrumb} aria-label={t.breadcrumb}>
            <Link href={`/${locale}`}>{ui.home}</Link>
            <span aria-hidden>›</span>
            <Link href={`/${locale}/products`}>{ui.products}</Link>
            <span aria-hidden>›</span>
            <Link href={`/${locale}/category/office-sets`}>{ui.sets}</Link>
            <span aria-hidden>›</span>
            <span aria-current="page">{title}</span>
          </nav>
          <h1>{title}</h1>
          {description && <p className={styles.intro}>{description}</p>}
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
                  if (
                    selected &&
                    gallery.product.some((item) => item.url === selected.image)
                  )
                    setPhoto(selected.image);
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
                aria-label={t.less}
                disabled={quantity <= 1}
                onClick={() => changeQuantity(quantity - 1)}
              >
                <Minus size={17} aria-hidden />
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
                aria-label={t.more}
                disabled={quantity >= limit}
                onClick={() => changeQuantity(quantity + 1)}
              >
                <Plus size={17} aria-hidden />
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
              {ui.add}
            </button>
          </div>
          {!canAdd && variant && variant.price > 0 && (
            <p className={styles.notice}>
              {variant.incomplete ? ui.review : ui.out}
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {information}
        </section>
        <OfficeGalleryView
          gallery={gallery}
          title={title}
          locale={locale}
          selectedUrl={photo}
          selectPhoto={setPhoto}
          information={null}
          transitionName={productPhotoName(product.id)}
        />
      </div>
    </div>
  );
}
