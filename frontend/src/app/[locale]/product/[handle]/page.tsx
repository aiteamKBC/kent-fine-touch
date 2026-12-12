import { notFound } from "next/navigation";
import { catalogCards } from "@/lib/data";
import { loadPublicProduct, publicSeoProduct } from "@/lib/seo/server";
import { productSeoMetadata } from "@/lib/seo/metadata";
import {
  productJsonLd,
  serializeProductJsonLd,
} from "@/lib/seo/product-jsonld";
import { runtimeSeoConfig } from "@/lib/seo/runtime-policy";
import { ProductDetails } from "@/components/store/product-details";
import { OfficeSetDetails } from "@/components/store/office-set-details";
import { AccessoryProductDetails } from "@/components/store/accessory-product-details";
import { detailCopy, detailGallery } from "@/lib/product-detail/server";
import {
  officeContents,
  officeGallery,
  officePublicCopy,
  officeWoodConfirmed,
} from "@/lib/office-sets/server";
import { ProductCard } from "@/components/store/product-card";
import { localized } from "@/lib/model";
import { text } from "@/components/store/text";
import { decodeParam, isLocale } from "@/components/store/routing";
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; handle: string }>;
}) {
  const { locale, handle } = await params;
  if (!isLocale(locale)) notFound();
  const product = await loadPublicProduct(decodeParam(handle));
  if (!product) notFound();
  return productSeoMetadata(
    runtimeSeoConfig(),
    locale,
    publicSeoProduct(product),
  );
}

// Product page: the one visible product plus up to four related cards.
// Hidden, deleted or unknown handles return 404.
export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; handle: string }>;
}) {
  const { locale, handle } = await params;
  if (!isLocale(locale)) notFound();
  const product = await loadPublicProduct(decodeParam(handle));
  if (!product) notFound();
  const jsonLd = serializeProductJsonLd(
    productJsonLd(runtimeSeoConfig(), locale, publicSeoProduct(product)),
  );
  const officeCopy =
    product.category === "office-sets" ? officePublicCopy(product) : null;
  const related =
    product.category === "review"
      ? []
      : (await catalogCards())
          .filter((x) => x.category === product.category && x.id !== product.id)
          .slice(0, 4);
  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd }}
        />
      )}
      {officeCopy ? (
        <OfficeSetDetails
          key={product.id}
          locale={locale}
          product={{
            id: product.id,
            title: officeCopy.title,
            variants: product.variants,
            customization: product.customization,
          }}
          description={localized(officeCopy.description, locale)}
          gallery={officeGallery(product)}
          contents={officeContents(product)}
          woodConfirmed={officeWoodConfirmed(product)}
        />
      ) : product.category === "accessories" ||
        product.category === "crystal" ? (
        <AccessoryProductDetails
          key={product.id}
          locale={locale}
          product={{
            id: product.id,
            category: product.category,
            title: product.title,
            variants: product.variants,
            customization: product.customization,
          }}
          gallery={detailGallery(product)}
          content={detailCopy(product, locale)}
        />
      ) : (
        <ProductDetails key={product.id} product={product} locale={locale} />
      )}
      {product.category !== "review" && (
        <div data-brand-watermarks="related-products">
          <section
            className={`container section related-products${product.category === "office-sets" ? " related-office" : ""}`}
          >
            <div className="section-heading">
              <h2>{text[locale].related}</h2>
            </div>
            <div className="product-grid related-grid">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} locale={locale} />
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
