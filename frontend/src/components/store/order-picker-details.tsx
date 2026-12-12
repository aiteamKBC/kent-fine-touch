"use client";

import { useEffect, useId, useRef, useState } from "react";
import { officeDetails } from "@/lib/localization/office-details";
import {
  localized,
  money,
  type CardProduct,
  type CardVariant,
  type Locale,
} from "@/lib/model";
import type { OrderProductPreview } from "@/lib/product-detail/types";
import { OfficeGalleryView } from "./office-gallery";
import type { OrderDraftProduct } from "./order-product-picker";
import styles from "./account.module.css";

const words = {
  ar: {
    option: "اختر النوع",
    add: "أضف للطلب",
    loading: "جارٍ تحميل تفاصيل المنتج…",
    missing: "هذا المنتج غير متاح حاليًا.",
    failure: "تعذّر تحميل التفاصيل.",
    retry: "حاول مرة أخرى",
  },
  en: {
    option: "Choose an option",
    add: "Add to order",
    loading: "Loading product details…",
    missing: "This product is currently unavailable.",
    failure: "Could not load the product details.",
    retry: "Try again",
  },
};

function variantDetails(variant: CardVariant) {
  return variant.options
    .map((option) => option.value)
    .filter((value) => value !== "Default Title")
    .join(" · ");
}

export function OrderPickerDetails({
  product,
  locale,
  onAdd,
}: {
  product: CardProduct;
  locale: Locale;
  onAdd: (product: OrderDraftProduct) => void;
}) {
  const t = words[locale];
  const copy = officeDetails[locale];
  const heading = useRef<HTMLHeadingElement>(null);
  const contentsId = useId();
  const [result, setResult] = useState<
    OrderProductPreview | "missing" | "failed"
  >();
  const [attempt, setAttempt] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState("");
  const [photo, setPhoto] = useState<string>();
  const preview = typeof result === "object" ? result : null;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const controller = new AbortController();
    const params = new URLSearchParams({ handle: product.handle });
    async function load() {
      try {
        const response = await fetch(
          `/api/account/orders/items/detail?${params}`,
          {
            signal: controller.signal,
          },
        );
        if (response.status === 404) {
          if (!controller.signal.aborted) setResult("missing");
          return;
        }
        if (!response.ok) throw new Error("Could not load product details");
        const details = (await response.json()) as OrderProductPreview;
        if (!controller.signal.aborted) setResult(details);
      } catch {
        if (!controller.signal.aborted) setResult("failed");
      }
    }
    void load();
    return () => controller.abort();
  }, [product.handle, attempt]);

  const variants = preview?.variants ?? [];
  const variant =
    variants.length === 1
      ? variants[0]
      : variants.find((item) => item.id === selectedVariant);
  const name = preview?.title ?? localized(product.title, locale);
  const optionDetails = variant ? variantDetails(variant) : "";
  return (
    <div className={styles.orderProductDetail}>
      <div className={styles.orderProductSummary}>
        <h5 ref={heading} tabIndex={-1}>
          {name}
        </h5>
        {preview && variants.length > 0 && (
          <>
            {variant && (
              <p className={styles.orderPickerPrice}>
                {money(variant.price, locale)}
              </p>
            )}
            {variants.length > 1 ? (
              <select
                aria-label={t.option}
                value={selectedVariant}
                onChange={(event) => setSelectedVariant(event.target.value)}
              >
                <option value="">{t.option}</option>
                {variants.map((item) => (
                  <option key={item.id} value={item.id}>
                    {[variantDetails(item), money(item.price, locale)]
                      .filter(Boolean)
                      .join(" · ")}
                  </option>
                ))}
              </select>
            ) : (
              optionDetails && <p className="muted small">{optionDetails}</p>
            )}
            <button
              type="button"
              className="button"
              disabled={!variant}
              onClick={() => {
                if (variant)
                  onAdd({
                    variantId: variant.id,
                    title: name,
                    detail: optionDetails,
                    unit: variant.price,
                  });
              }}
            >
              {t.add}
            </button>
          </>
        )}
        {!result && <p role="status">{t.loading}</p>}
        {(result === "missing" || (preview && !variants.length)) && (
          <p role="status">{t.missing}</p>
        )}
        {result === "failed" && (
          <>
            <p role="status">{t.failure}</p>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setResult(undefined);
                setAttempt(attempt + 1);
              }}
            >
              {t.retry}
            </button>
          </>
        )}
      </div>
      {preview && (
        <OfficeGalleryView
          gallery={preview.gallery}
          title={name}
          locale={locale}
          selectedUrl={photo}
          selectPhoto={setPhoto}
          compact={product.category !== "office-sets"}
          information={
            <div className={styles.orderProductCopy}>
              {preview.contents !== null && (
                <section>
                  <h6 id={contentsId}>{copy.contents}</h6>
                  {preview.contents.length ? (
                    <ul aria-labelledby={contentsId}>
                      {preview.contents.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>{copy.noContents}</p>
                  )}
                </section>
              )}
              {preview.description && (
                <section>
                  <h6>{copy.description}</h6>
                  <p>{preview.description}</p>
                </section>
              )}
              {preview.specifications.length > 0 && (
                <section>
                  <h6>{copy.specs}</h6>
                  <dl>
                    {preview.specifications.map(({ label, value }) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
