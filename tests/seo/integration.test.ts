import test from "node:test";
import assert from "node:assert/strict";
import { runtimeSeoConfig } from "../../frontend/src/lib/seo/runtime-policy";
import { privatePageMetadata } from "../../frontend/src/lib/seo/route-metadata";
import { dictionaries, translate } from "../../frontend/src/lib/localization/dictionaries";
import { storeDictionaries } from "../../frontend/src/lib/localization/store-dictionaries";
import { productLabel } from "../../frontend/src/lib/localization/labels";
import { reviewedPublicCopy } from "../../frontend/src/lib/localization/public-copy";
import { parseCatalog } from "../../migration/shopify/parser";
import { readFile } from "node:fs/promises";
import { cardProduct, publicProduct } from "../../frontend/src/lib/model";

test("runtime launch lock rejects indexing and offers opt-ins, without inferring a domain", () => {
  assert.deepEqual(runtimeSeoConfig({ KENT_SEO_INDEXING: "true", KENT_SEO_OFFERS_ENABLED: "true" }), {
    siteUrl: null, locales: ["ar"], indexingEnabled: false, offersEnabled: false,
  });
  assert.deepEqual(runtimeSeoConfig({ KENT_SITE_URL: "https://seo.example.test", KENT_SEO_INDEXING: "true", KENT_SEO_OFFERS_ENABLED: "true" }), {
    siteUrl: "https://seo.example.test", locales: ["ar"], indexingEnabled: false, offersEnabled: false,
  });
  assert.throws(() => runtimeSeoConfig({ KENT_SITE_URL: "http://localhost:3000" }));
});

test("private pages never inherit canonical, alternate links or public sharing data", () => {
  for (const locale of ["ar", "en"] as const) {
    for (const page of ["cart", "wishlist", "search", "account", "login", "checkout", "policies", "__proto__"]) {
      const value = privatePageMetadata(locale, page);
      assert.deepEqual(value.robots, { index: false, follow: false });
      assert.equal(value.alternates, null);
      assert.equal(value.openGraph, null);
      assert.equal(value.twitter, null);
      assert.ok(JSON.stringify(value.title).includes("Kent Fine Touch"));
    }
  }
});

test("storefront dictionaries reuse bilingual interface keys and preserve complete key parity", () => {
  assert.deepEqual(Object.keys(storeDictionaries.ar).sort(), Object.keys(storeDictionaries.en).sort());
  for (const locale of ["ar", "en"] as const) {
    assert.equal(storeDictionaries[locale].home, translate(locale, "navigation.home"));
    assert.equal(storeDictionaries[locale].options, dictionaries[locale]["catalog.options"]);
    assert.equal(storeDictionaries[locale].add, dictionaries[locale]["actions.addToCart"]);
  }
});

test("only interface option labels translate; unknown source names remain intact", () => {
  assert.equal(productLabel("Color", "ar"), "اللون");
  assert.equal(productLabel("الخامة", "en"), "Material");
  assert.equal(productLabel("Size", "ar"), "المقاس");
  for (const raw of ["بني غامق", "Transparent Gold", "قلم نحاس", "__proto__", "Unverified component"]) {
    assert.equal(productLabel(raw, "en"), raw);
    assert.equal(productLabel(raw, "ar"), raw);
  }
});

test("pending English never publishes; original Arabic and stored English remain untouched", () => {
  const value = Object.freeze({ ar: "<p>وصف أصلي: ٧ قطع</p>", en: "Unapproved proposal" });
  for (const status of ["missing", "review"] as const) {
    assert.deepEqual(reviewedPublicCopy(value, status), { ar: value.ar, en: "" });
  }
  assert.deepEqual(reviewedPublicCopy(value, "complete"), value);
  assert.equal(value.en, "Unapproved proposal");
});

test("all 47 source Active products retain identities, prices, variants and Arabic in public projections", async () => {
  const { products } = parseCatalog(await readFile("migration/shopify/products_export_1.csv", "utf8"));
  const active = products.filter(p => p.status === "Active");
  assert.equal(active.length, 47);
  for (const product of active) {
    const before = JSON.stringify(product);
    const pending = { ...product, translation: "review" as const, title: { ...product.title, en: "Unapproved title" }, description: { ...product.description, en: "Unapproved description" } };
    const dto = publicProduct(pending);
    const card = cardProduct(dto);
    assert.equal(dto.title.ar, product.title.ar);
    assert.equal(dto.description.ar, product.description.ar);
    assert.equal(dto.title.en, "");
    assert.equal(dto.description.en, "");
    assert.equal(card.title.en, "");
    assert.equal(dto.id, product.id);
    assert.equal(dto.handle, product.handle);
    assert.equal(dto.category, product.category);
    assert.deepEqual(dto.attributes, product.attributes);
    assert.deepEqual(dto.variants, product.variants.map(v => ({ ...v, sku: "" })));
    assert.equal(JSON.stringify(product), before);
  }
});
