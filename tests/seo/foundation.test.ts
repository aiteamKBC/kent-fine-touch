import test from "node:test";
import assert from "node:assert/strict";
import { load } from "cheerio";
import {
  canonicalUrl,
  createSeoConfig,
  createSeoHandlers,
  excludedSeoMetadata,
  hreflangUrls,
  isSeoPublic,
  localizedPath,
  pageSeoMetadata,
  plainSeoText,
  productJsonLd,
  productSeoMetadata,
  publicImageUrl,
  readSeoConfig,
  robotsTxt,
  SEO_PAGE_IDS,
  serializeProductJsonLd,
  sitemapEntries,
  sitemapXml,
  type SeoPageId,
  type SeoProduct,
  type SeoVariant,
} from "../../frontend/src/lib/seo";

// Synthetic fixtures only. Never read/write the live catalog or shared test fixtures.
const production = createSeoConfig({
  siteUrl: "https://store.example.test/",
  indexingEnabled: true,
});
function variant(values: Partial<SeoVariant> = {}): SeoVariant {
  return {
    price: 1250.5,
    inventory: 3,
    tracker: "shopify",
    policy: "deny",
    incomplete: false,
    options: [{ name: "Color", value: "Brown" }],
    ...values,
  };
}
function product(values: Partial<SeoProduct> = {}): SeoProduct {
  return {
    handle: "طقم-مكتب",
    status: "Active",
    deletedAt: null,
    title: { ar: "طقم مكتب حقيقي", en: "Actual desk set" },
    description: {
      ar: "<p>خشب &amp; جلد</p>",
      en: "<p>Wood &amp; leather</p>",
    },
    images: [{ url: "/media/real-photo.webp", alt: "طقم مكتب" }],
    variants: [variant()],
    attributes: { Material: "wood; leather", Color: "brown" },
    ...values,
  };
}

test("domain is explicit, normalized and never inferred from Shopify, localhost or request hosts", () => {
  assert.equal(createSeoConfig().siteUrl, null);
  assert.equal(createSeoConfig().indexingEnabled, false);
  assert.equal(production.siteUrl, "https://store.example.test");
  assert.equal(
    readSeoConfig({ HOST: "kentwnl.com", NODE_ENV: "production" }).siteUrl,
    null,
  );
  assert.equal(
    readSeoConfig({
      KENT_SITE_URL: "https://another.example.test",
      KENT_SEO_INDEXING: "true",
    }).siteUrl,
    "https://another.example.test",
  );
  assert.throws(
    () => createSeoConfig({ indexingEnabled: true }),
    /KENT_SITE_URL/,
  );
});

test("domain configuration rejects credentials, HTTP, local IPs, paths and injected directives", () => {
  for (const siteUrl of [
    "http://store.example.test",
    "https://localhost",
    "https://127.0.0.1",
    "https://10.0.0.1",
    "https://[::1]",
    "https://user:password@store.example.test",
    "https://store.example.test/path",
    "https://store.example.test?x=1",
    "https://store.example.test#fragment",
    "https://store.example.test:3000",
    "https://bad&host.example",
    "https://store.example.test\nSitemap: https://evil.example",
  ]) {
    assert.throws(() => createSeoConfig({ siteUrl }), siteUrl);
  }
});

test("canonical and reciprocal hreflang links use both actual locales and Arabic x-default", () => {
  const target = { productHandle: "طقم-مكتب" };
  assert.equal(
    canonicalUrl(production, "ar", target),
    `https://store.example.test/ar/product/${encodeURIComponent(target.productHandle)}`,
  );
  assert.equal(
    canonicalUrl(production, "en", { page: "home" }),
    "https://store.example.test/en",
  );
  const links = hreflangUrls(production, target)!;
  assert.equal(links["x-default"], links.ar);
  assert.equal(links.en, canonicalUrl(production, "en", target));
  assert.equal(hreflangUrls(createSeoConfig(), target), undefined);
  assert.equal(canonicalUrl(createSeoConfig(), "ar", { page: "home" }), null);
});

test("URL helpers accept only allowlisted pages and a single validated product handle", () => {
  for (const handle of [
    "../admin",
    "hello/world",
    "%2fadmin",
    "",
    "x?token=secret",
    "x#fragment",
    "<script>",
  ]) {
    assert.throws(() => localizedPath("ar", { productHandle: handle }));
  }
  assert.throws(() => localizedPath("ar", { page: "account" as SeoPageId }));
  assert.throws(() => localizedPath("ar", { page: "__proto__" as SeoPageId }));
});

test("sitemap includes only Active non-deleted products, including exhausted stock and zero-price review records", () => {
  const products = [
    product(),
    product({ handle: "exhausted", variants: [variant({ inventory: 0 })] }),
    product({ handle: "price-review", variants: [variant({ price: 0 })] }),
    product({ handle: "hidden-secret", status: "Hidden" }),
    product({ handle: "deleted-secret", deletedAt: "2026-12-01T00:00:00Z" }),
    product({ handle: "../admin" }),
    product(),
  ];
  const entries = sitemapEntries(production, products);
  assert.equal(entries.length, SEO_PAGE_IDS.length * 2 + 6);
  assert.equal(new Set(entries.map((e) => e.url)).size, entries.length);
  assert.ok(entries.some((e) => e.url.endsWith("/product/exhausted")));
  assert.ok(entries.some((e) => e.url.endsWith("/product/price-review")));
  assert.ok(!JSON.stringify(entries).includes("secret"));
  for (const entry of entries) {
    assert.equal(new URL(entry.url).origin, production.siteUrl);
    assert.ok(entry.languages);
    assert.ok(Object.values(entry.languages).includes(entry.url));
  }
});

test("Arabic-only publishing excludes English canonical URLs and alternates", () => {
  const config = createSeoConfig({
    siteUrl: production.siteUrl!,
    locales: ["ar"],
    indexingEnabled: true,
  });
  const p = product();
  const target = { productHandle: p.handle };
  assert.equal(canonicalUrl(config, "en", target), null);
  assert.equal(hreflangUrls(config, target), undefined);
  const xml = sitemapXml(config, [p], ["home"]);
  assert.equal((xml.match(/<loc>/g) ?? []).length, 2);
  assert.ok(xml.includes(canonicalUrl(config, "ar", target)!));
  assert.doesNotMatch(xml, /\/en(?:\/|<)|hreflang=/);
});

test("visibility fails closed when operational visibility markers are absent or invalid", () => {
  assert.equal(
    isSeoPublic({ ...product(), status: undefined } as unknown as SeoProduct),
    false,
  );
  assert.equal(
    isSeoPublic({
      ...product(),
      deletedAt: undefined,
    } as unknown as SeoProduct),
    false,
  );
  assert.equal(
    isSeoPublic({ ...product(), status: "draft" } as unknown as SeoProduct),
    false,
  );
  assert.equal(isSeoPublic(product({ title: { ar: "", en: "" } })), false);
});

test("sitemap never publishes private flows, search results or unapproved policy placeholders", () => {
  const urls = sitemapEntries(production, [], [
    ...SEO_PAGE_IDS,
    "account",
    "policies/privacy",
    "search",
  ] as SeoPageId[]).map((e) => new URL(e.url).pathname);
  assert.equal(urls.length, 16);
  for (const excluded of [
    "admin",
    "api",
    "account",
    "cart",
    "wishlist",
    "checkout",
    "login",
    "search",
    "policies",
    "tracking",
    "returns",
  ]) {
    assert.ok(!urls.some((url) => url.split("/").includes(excluded)), excluded);
  }
});

test("sitemap is valid UTF-8 XML with canonical links and language namespaces, without invented timestamps", () => {
  const xml = sitemapXml(production, [product()]);
  const $ = load(xml, { xmlMode: true });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.equal(
    $("urlset").attr("xmlns"),
    "http://www.sitemaps.org/schemas/sitemap/0.9",
  );
  assert.equal($("urlset").attr("xmlns:xhtml"), "http://www.w3.org/1999/xhtml");
  assert.equal($("url").length, 18);
  assert.equal($("loc").length, 18);
  assert.equal($("xhtml\\:link").length, 54);
  assert.equal($("lastmod,priority,changefreq").length, 0);
  assert.equal(
    $("loc").last().text(),
    canonicalUrl(production, "en", { productHandle: product().handle }),
  );
});

test("unconfigured and explicitly non-indexable deployments produce no sitemap URLs and robots Disallow all", () => {
  for (const config of [
    createSeoConfig(),
    createSeoConfig({ siteUrl: "https://store.example.test" }),
  ]) {
    assert.equal(sitemapEntries(config, [product()]).length, 0);
    assert.equal(
      load(sitemapXml(config, [product()]), { xmlMode: true })("url").length,
      0,
    );
    assert.equal(robotsTxt(config), "User-agent: *\nDisallow: /\n");
  }
});

test("production robots excludes admin/API and localized private exact, subtree and query URLs", () => {
  const robots = robotsTxt(production);
  assert.ok(robots.includes("Allow: /\n"));
  assert.ok(robots.includes("Sitemap: https://store.example.test/sitemap.xml"));
  for (const route of [
    "/admin",
    "/api",
    "/account",
    "/ar/account",
    "/en/account",
    "/ar/reset-password",
    "/en/reset-password",
    "/ar/checkout",
    "/en/cart",
    "/ar/search",
    "/en/policies",
  ]) {
    for (const suffix of ["$", "/", "?"])
      assert.ok(
        robots.includes(`Disallow: ${route}${suffix}\n`),
        route + suffix,
      );
  }
  assert.ok(!robots.includes("Disallow: /ar/product"));
  assert.ok(!robots.includes("Disallow: /_next"));
});

test("bilingual metadata uses independent fields, safe descriptions and locale-aware sharing metadata", () => {
  for (const locale of ["ar", "en"] as const) {
    const m = productSeoMetadata(production, locale, product());
    assert.deepEqual(m.title, {
      absolute: `${product().title[locale]} | Kent Fine Touch`,
    });
    assert.equal(
      m.description,
      locale === "ar" ? "خشب & جلد" : "Wood & leather",
    );
    assert.equal(
      m.alternates?.canonical,
      canonicalUrl(production, locale, { productHandle: product().handle }),
    );
    assert.equal(m.openGraph?.locale, locale === "ar" ? "ar_EG" : "en_EG");
    assert.deepEqual(m.robots, { index: true, follow: true });
  }
  assert.match(
    JSON.stringify(pageSeoMetadata(production, "ar", "products")),
    /جميع المنتجات/,
  );
  assert.match(
    JSON.stringify(pageSeoMetadata(production, "en", "products")),
    /All Products/,
  );
});

test("missing English content uses Arabic source without generating translations or specifications", () => {
  const p = product({
    title: { ar: "عنوان أصلي", en: "" },
    description: { ar: "<p>وصف أصلي فقط</p>", en: "" },
  });
  const m = productSeoMetadata(production, "en", p);
  assert.deepEqual(m.title, { absolute: "عنوان أصلي | Kent Fine Touch" });
  assert.equal(m.description, "وصف أصلي فقط");
  assert.equal(productJsonLd(production, "en", p)?.name, "عنوان أصلي");
});

test("hidden/deleted products have no indexable metadata, product names, canonical links or JSON-LD", () => {
  for (const p of [
    product({ status: "Hidden" }),
    product({ deletedAt: "2026-12-01" }),
  ]) {
    assert.deepEqual(
      productSeoMetadata(production, "ar", p),
      excludedSeoMetadata(),
    );
    assert.equal(productJsonLd(production, "ar", p), null);
    assert.equal(
      serializeProductJsonLd(productJsonLd(production, "ar", p)),
      null,
    );
    assert.ok(
      !JSON.stringify(productSeoMetadata(production, "ar", p)).includes(
        p.title.ar,
      ),
    );
  }
});

test("plain metadata text parses entities and HTML while excluding executable or hidden elements", () => {
  assert.equal(
    plainSeoText(
      "<style>secret</style><p>خشب &amp; جلد</p><script>bad()</script><p>تفاصيل</p>",
    ),
    "خشب & جلد تفاصيل",
  );
  assert.ok(Array.from(plainSeoText("😀".repeat(100), 12)).length <= 12);
  assert.ok(
    !plainSeoText("<iframe>secret</iframe><p>visible</p>").includes("secret"),
  );
});

test("images use actual HTTPS or public media URLs, without accepting private paths or scheme injection", () => {
  assert.equal(
    publicImageUrl(production, "/media/photo.webp"),
    "https://store.example.test/media/photo.webp",
  );
  assert.equal(
    publicImageUrl(production, "https://cdn.shopify.com/photo.jpg?v=1&x=2"),
    "https://cdn.shopify.com/photo.jpg?v=1&x=2",
  );
  for (const url of [
    "javascript:alert(1)",
    "data:image/svg+xml,secret",
    "//evil.example/x.jpg",
    "/database/local/imported.json",
    "/media/../api/private",
    "https://user:secret@cdn.example.test/x.jpg",
  ]) {
    assert.equal(publicImageUrl(production, url), null, url);
  }
});

test("Product JSON-LD contains real public content only, without private source, fake reviews or identifiers", () => {
  const p = {
    ...product(),
    source: { rows: [{ "Cost per item": "private-cost-secret" }] },
    sku: "private-sku",
  };
  const json = productJsonLd(production, "ar", p)!;
  const encoded = JSON.stringify(json);
  assert.equal(json["@type"], "Product");
  assert.equal(json.name, p.title.ar);
  assert.equal(json.material, "wood; leather");
  assert.equal(json.color, "brown");
  assert.deepEqual(json.image, [
    "https://store.example.test/media/real-photo.webp",
  ]);
  for (const absent of [
    "private-cost-secret",
    "private-sku",
    "aggregateRating",
    "review",
    "gtin",
    "mpn",
    "shippingDetails",
    "hasMerchantReturnPolicy",
    "priceValidUntil",
  ]) {
    assert.ok(!encoded.includes(absent), absent);
  }
  assert.equal(json.offers, undefined); // Checkout is not operational; offers require explicit integration opt-in.
  assert.equal(productJsonLd(createSeoConfig(), "ar", p), null);
});

test("explicit offer opt-in preserves actual EGP prices and stock configuration; zero/incomplete variants are omitted", () => {
  const config = createSeoConfig({
    siteUrl: production.siteUrl!,
    indexingEnabled: true,
    offersEnabled: true,
  });
  const p = product({
    variants: [
      variant(),
      variant({ inventory: 0 }),
      variant({ inventory: -2, tracker: "" }),
      variant({ inventory: -2, policy: "continue" }),
      variant({ price: 0 }),
      variant({ price: -10 }),
      variant({ price: Infinity }),
      variant({ incomplete: true }),
      variant({ options: [{ name: "Color", value: "" }] }),
    ],
  });
  const offers = productJsonLd(config, "en", p)!.offers!;
  assert.equal(offers.length, 4);
  assert.ok(
    offers.every((o) => o.price === "1250.5" && o.priceCurrency === "EGP"),
  );
  assert.deepEqual(
    offers.map((o) => o.availability.split("/").pop()),
    ["InStock", "OutOfStock", "InStock", "BackOrder"],
  );
  assert.ok(
    offers.every(
      (o) => o.url === canonicalUrl(config, "en", { productHandle: p.handle }),
    ),
  );
});

test("JSON-LD serialization escapes script terminators and Unicode separators without changing source values", () => {
  const json = productJsonLd(production, "en", product())!;
  const dangerous = {
    ...json,
    name: '</script><script>alert("bad")</script>&\u2028\u2029',
  };
  const serialized = serializeProductJsonLd(dangerous)!;
  assert.ok(!serialized.includes("</script>"));
  assert.ok(!serialized.includes("\u2028"));
  assert.ok(!serialized.includes("\u2029"));
  assert.deepEqual(JSON.parse(serialized), dangerous);
});

test("deferred handlers load a fresh catalog per request, so newly Hidden products immediately leave XML", async () => {
  let calls = 0;
  let catalog: SeoProduct[] = [product()];
  const handlers = createSeoHandlers({
    getConfig: () => production,
    getProducts: async () => {
      calls++;
      return catalog;
    },
  });
  let response = await handlers.sitemap();
  assert.equal(
    response.headers.get("Content-Type"),
    "application/xml; charset=utf-8",
  );
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(await response.text(), /\/product\//);
  catalog = [product({ status: "Hidden" })];
  response = await handlers.sitemap();
  assert.doesNotMatch(await response.text(), /\/product\//);
  assert.equal(calls, 2);
  assert.equal(
    handlers.robots().headers.get("Content-Type"),
    "text/plain; charset=utf-8",
  );
});

test("unconfigured handlers do not read the administrative catalog and do not leak a guessed domain", async () => {
  const handlers = createSeoHandlers({
    getConfig: () => createSeoConfig(),
    getProducts: async () => {
      throw new Error("Catalog should not be read");
    },
  });
  const response = await handlers.sitemap();
  assert.equal(load(await response.text(), { xmlMode: true })("url").length, 0);
  assert.equal(await handlers.robots().text(), "User-agent: *\nDisallow: /\n");
});
