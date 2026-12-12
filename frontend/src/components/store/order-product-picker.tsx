"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LayoutGrid, Package, X } from "lucide-react";
import {
  categoryLabels,
  localized,
  lowestPrice,
  money,
  type CardProduct,
  type Category,
  type Locale,
} from "@/lib/model";
import { storeCategories } from "./routing";
import { OrderPickerDetails } from "./order-picker-details";
import styles from "./account.module.css";

export type OrderDraftProduct = {
  variantId: string;
  title: string;
  detail: string;
  unit: number;
};

const words = {
  ar: {
    browse: "تصفّح المنتجات",
    title: "اختر منتجًا لإضافته إلى الطلب",
    close: "إغلاق",
    back: "العودة للطلب",
    categories: "فئات المنتجات",
    all: "كل الفئات",
    search: "بحث",
    find: "ابحث باسم المنتج (اختياري)",
    loading: "جارٍ تحميل المنتجات…",
    empty: "لا توجد منتجات متاحة بهذا الاختيار.",
    failure: "تعذّر تحميل المنتجات. حاول مرة أخرى.",
    more: "عرض المزيد",
    from: "يبدأ من",
    details: "عرض التفاصيل",
    backToProducts: "الرجوع للمنتجات",
    productDetails: "تفاصيل المنتج",
    added: (title: string) => `أُضيف «${title}» إلى التعديلات.`,
    limit: "وصلت للحد الأقصى للكمية أو عدد المنتجات.",
  },
  en: {
    browse: "Browse products",
    title: "Choose a product to add to your order",
    close: "Close",
    back: "Back to order",
    categories: "Product categories",
    all: "All categories",
    search: "Search",
    find: "Search by name (optional)",
    loading: "Loading products…",
    empty: "No available products match this selection.",
    failure: "Could not load products. Try again.",
    more: "Show more",
    from: "From",
    details: "View details",
    backToProducts: "Back to products",
    productDetails: "Product details",
    added: (title: string) => `“${title}” was added to your changes.`,
    limit: "The quantity or product limit was reached.",
  },
};

type PickerCategory = Category | "all";
type Filter = { category: PickerCategory; q: string };
type ProductPage = { products: CardProduct[]; nextOffset: number | null };
const categories = ["all", ...storeCategories, "review"] as const;
const emptyPage: ProductPage = { products: [], nextOffset: null };
const firstFilter: Filter = { category: "all", q: "" };

export function OrderProductPicker({
  locale,
  onAdd,
}: {
  locale: Locale;
  onAdd: (product: OrderDraftProduct) => boolean;
}) {
  const t = words[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const cardOpener = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController>(null);
  const heading = useId();
  const [filter, setFilter] = useState(firstFilter);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(emptyPage);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<CardProduct | null>(
    null,
  );

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (selectedProduct) return;
    cardOpener.current?.focus({ preventScroll: true });
    cardOpener.current = null;
  }, [selectedProduct]);

  async function load(nextFilter: Filter, offset = 0) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setFilter(nextFilter);
    if (!offset) setPage(emptyPage);
    setLoading(true);
    setFailed(false);
    try {
      const params = new URLSearchParams({
        ...nextFilter,
        offset: String(offset),
      });
      const response = await fetch(`/api/account/orders/items?${params}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Could not load order products");
      const result = (await response.json()) as ProductPage;
      if (controller.signal.aborted) return;
      setPage((current) =>
        offset
          ? {
              products: [...current.products, ...result.products],
              nextOffset: result.nextOffset,
            }
          : result,
      );
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function selectCategory(category: PickerCategory) {
    void load({ category, q: query.trim() });
  }

  return (
    <>
      <button
        ref={opener}
        type="button"
        className={`button secondary ${styles.browseOrderProducts}`}
        aria-haspopup="dialog"
        onClick={() => {
          setQuery("");
          setMessage("");
          dialog.current?.showModal();
          void load(firstFilter);
        }}
      >
        <LayoutGrid size={17} aria-hidden="true" />
        {t.browse}
      </button>
      <dialog
        ref={dialog}
        className={styles.orderPicker}
        aria-labelledby={heading}
        onCancel={(event) => {
          if (event.target !== event.currentTarget || !selectedProduct) return;
          event.preventDefault();
          setSelectedProduct(null);
        }}
        onClose={(event) => {
          if (event.target !== event.currentTarget) return;
          request.current?.abort();
          cardOpener.current = null;
          setSelectedProduct(null);
          opener.current?.focus();
        }}
      >
        <div className={styles.orderPickerLayout}>
          <div className={styles.orderPickerHeader}>
            <div>
              <h4 id={heading}>
                {selectedProduct ? t.productDetails : t.title}
              </h4>
              {selectedProduct && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setSelectedProduct(null)}
                >
                  {t.backToProducts}
                </button>
              )}
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label={t.close}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.orderPickerBody} hidden={!!selectedProduct}>
            <div
              className={styles.orderPickerCategories}
              role="group"
              aria-label={t.categories}
            >
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  aria-pressed={filter.category === category}
                  onClick={() => selectCategory(category)}
                >
                  {category === "all"
                    ? t.all
                    : categoryLabels[category][locale]}
                </button>
              ))}
            </div>
            <div className={styles.searchOrderItems}>
              <input
                type="search"
                aria-label={t.find}
                placeholder={t.find}
                maxLength={100}
                value={query}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuery(value);
                  if (!value && filter.q) void load({ ...filter, q: "" });
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  selectCategory(filter.category);
                }}
              />
              <button
                type="button"
                className="button secondary"
                onClick={() => selectCategory(filter.category)}
              >
                {t.search}
              </button>
            </div>
            <div className={styles.orderPickerGrid} aria-busy={loading}>
              {page.products.map((product) => (
                <PickerCard
                  key={product.id}
                  product={product}
                  locale={locale}
                  onOpen={(trigger) => {
                    cardOpener.current = trigger;
                    setSelectedProduct(product);
                  }}
                />
              ))}
            </div>
            {(failed || loading || !page.products.length) && (
              <p className="muted small" role="status">
                {failed ? t.failure : loading ? t.loading : t.empty}
              </p>
            )}
            {page.nextOffset !== null && (
              <button
                type="button"
                className={`button secondary ${styles.orderPickerMore}`}
                disabled={loading}
                onClick={() => void load(filter, page.nextOffset ?? 0)}
              >
                {t.more}
              </button>
            )}
          </div>
          {selectedProduct && (
            <div className={styles.orderPickerBody}>
              <OrderPickerDetails
                key={selectedProduct.id}
                product={selectedProduct}
                locale={locale}
                onAdd={(draft) =>
                  setMessage(onAdd(draft) ? t.added(draft.title) : t.limit)
                }
              />
            </div>
          )}
          <div className={styles.orderPickerFooter}>
            <span role="status">{message}</span>
            <button
              type="button"
              className="button secondary"
              onClick={() => dialog.current?.close()}
            >
              {t.back}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function PickerCard({
  product,
  locale,
  onOpen,
}: {
  product: CardProduct;
  locale: Locale;
  onOpen: (trigger: HTMLButtonElement) => void;
}) {
  const t = words[locale];
  const name = localized(product.title, locale);
  const heading = useId();
  const price = lowestPrice(product);
  const fromPrice = product.variants.some((item) => item.price !== price);

  return (
    <article className={styles.orderPickerCard} aria-labelledby={heading}>
      <button
        type="button"
        className={styles.orderPickerCardButton}
        aria-label={`${t.details} · ${name}`}
        onClick={(event) => onOpen(event.currentTarget)}
      >
        <span className={styles.orderPickerPhoto}>
          {product.image ? (
            <img src={product.image.url} alt="" loading="lazy" />
          ) : (
            <Package size={30} aria-hidden="true" />
          )}
        </span>
        <span className={styles.orderPickerInfo}>
          <span id={heading} className={styles.orderPickerName}>
            {name}
          </span>
          <span className={styles.orderPickerPrice}>
            {fromPrice && `${t.from} `}
            {money(price, locale)}
          </span>
          <span className={`button secondary ${styles.orderPickerAdd}`}>
            {t.details}
          </span>
        </span>
      </button>
    </article>
  );
}
