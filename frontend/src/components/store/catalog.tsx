"use client";
import { useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import {
  available,
  byPrice,
  categoryLabels,
  type CardProduct,
  type Locale,
} from "@/lib/model";
import { ProductCard } from "./product-card";
import { byCollectionOrder } from "@/lib/collections";
import { translate } from "@/lib/localization/dictionaries";
import { storeCategories, type StoreCategory } from "./routing";
import { text } from "./text";

// All products, category and search pages. Receives lightweight card DTOs;
// search and sorting run in the browser exactly as before.
export function Catalog({
  locale,
  page,
  products,
  category,
  initialQuery = "",
  initialSort = "",
  collectionOrder,
}: {
  locale: Locale;
  page: "products" | "search";
  products: CardProduct[];
  category?: StoreCategory;
  // Prefilled from the header search (`/search?q=`).
  initialQuery?: string;
  // Category and all-products pages open sorted from the highest price
  // (owner's default).
  initialSort?: "" | "high" | "low";
  collectionOrder?: string[];
}) {
  const t = text[locale];
  const base = `/${locale}`;
  const listing = page === "products";
  const heading = !listing
    ? t.search
    : category
      ? categoryLabels[category][locale]
      : t.products;
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<string>(
    collectionOrder ? "manual" : initialSort,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [maxPrice, setMaxPrice] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const priceLimit = maxPrice === "" ? Infinity : Number(maxPrice);
  const hasFilters = onlyAvailable || maxPrice !== "";
  const search = query.trim().toLocaleLowerCase();
  const effectiveSort =
    sort === "manual" && !collectionOrder ? initialSort : sort;
  const filtered = products
    .filter(
      (p) =>
        (!search ||
          `${p.title.ar} ${p.title.en} ${Object.values(p.attributes).join(" ")}`
            .toLocaleLowerCase()
            .includes(search)) &&
        (!hasFilters ||
          p.variants.some(
            (v) =>
              v.price > 0 &&
              v.price <= priceLimit &&
              (!onlyAvailable || available(v)),
          )),
    )
    .sort(
      effectiveSort === "manual" && collectionOrder
        ? byCollectionOrder(collectionOrder)
        : effectiveSort === "low" || effectiveSort === "high"
          ? byPrice(effectiveSort)
          : () => 0,
    );
  const manualLabel = locale === "ar" ? "ترتيب المجموعة" : "Collection order";
  return (
    <section className="container section catalog">
      <header className="catalog-hero">
        <nav className="breadcrumb" aria-label={t.home}>
          <Link href={base}>{t.home}</Link>
          <span>/</span>
          <span>{heading}</span>
        </nav>
        <div className="catalog-heading">
          <h1>{heading}</h1>
          <p>{t.selectionIntro}</p>
        </div>
      </header>
      <div className="catalog-results">
        {listing && (
          <nav
            className="catalog-categories"
            aria-label={translate(locale, "catalog.categories")}
          >
            <Link
              href={`${base}/products`}
              aria-current={category ? undefined : "page"}
            >
              {t.allCategories}
            </Link>
            {storeCategories.map((key) => (
              <Link
                key={key}
                href={`${base}/category/${key}`}
                aria-current={key === category ? "page" : undefined}
              >
                {categoryLabels[key][locale]}
              </Link>
            ))}
          </nav>
        )}
        <div className="catalog-toolbar">
          <form
            className="search-field"
            onSubmit={(e) => e.preventDefault()}
            role="search"
          >
            <Search size={19} aria-hidden="true" />
            <input
              aria-label={t.search}
              placeholder={t.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t.clear}
              >
                <X size={18} />
              </button>
            )}
          </form>
          <div className="catalog-sort">
            <label className="sr-only" htmlFor="sort">
              {t.sort}
            </label>
            <select
              id="sort"
              value={effectiveSort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="">{t.sort}</option>
              {collectionOrder && <option value="manual">{manualLabel}</option>}
              <option value="low">{t.low}</option>
              <option value="high">{t.high}</option>
            </select>
          </div>
          {listing && (
            <>
              <button
                type="button"
                className="catalog-filter-toggle"
                aria-expanded={filtersOpen}
                aria-controls="catalog-filter-fields"
                data-active={hasFilters}
                onClick={() => setFiltersOpen(!filtersOpen)}
              >
                <SlidersHorizontal size={17} aria-hidden="true" />
                {t.filter}
              </button>
              <div
                className="catalog-filter-fields"
                id="catalog-filter-fields"
                hidden={!filtersOpen}
              >
                <label>
                  {translate(locale, "catalog.maximumPrice")}
                  <input
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={maxPrice}
                    onChange={(e) =>
                      setMaxPrice(e.target.validity.valid ? e.target.value : "")
                    }
                  />
                </label>
                <label className="catalog-stock-filter">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                  />
                  {t.availableOnly}
                </label>
                <button
                  type="button"
                  className="catalog-clear-filters"
                  disabled={!hasFilters && !query}
                  onClick={() => {
                    setQuery("");
                    setMaxPrice("");
                    setOnlyAvailable(false);
                  }}
                >
                  {t.clear}
                </button>
              </div>
            </>
          )}
        </div>
        {filtered.length ? (
          <div className="product-grid catalog-grid">
            {filtered.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                locale={locale}
                addLabel={locale === "ar" ? "أضف إلى السلة" : t.add}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Search size={40} />
            <p>{t.noResults}</p>
          </div>
        )}
      </div>
    </section>
  );
}
