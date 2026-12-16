import { test, expect } from "@playwright/test";
import { load } from "cheerio";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Product, PublicProduct } from "../frontend/src/lib/model";
import { plainSeoText } from "./support/seo-text";
import { officeDescription } from "../frontend/src/lib/office-sets/presentation";
import { base, dataDir } from "./support/isolated";

const origin = "https://seo.example.test";
const bot = { "User-Agent": "Googlebot" };

test("pre-launch robots and XML remain disabled even with environment opt-ins", async ({
  request,
}) => {
  const robots = await request.get(`${base}/robots.txt`);
  expect(robots.status()).toBe(200);
  expect(robots.headers()["cache-control"]).toContain("no-store");
  expect(await robots.text()).toMatch(/User-agent: \*\s+Disallow: \/\s*$/);
  const sitemap = await request.get(`${base}/sitemap.xml`);
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["content-type"]).toContain("application/xml");
  expect(sitemap.headers()["cache-control"]).toContain("no-store");
  const $ = load(await sitemap.text(), { xml: true });
  expect($("urlset").length).toBe(1);
  expect($("url").length).toBe(0);
});

test("public routes publish Arabic metadata and canonicals without query parameters or language alternates", async ({
  request,
}) => {
  for (const route of [
    "",
    "/products",
    "/category/office-sets",
    "/category/accessories",
    "/category/crystal",
    "/about",
    "/contact",
    "/faq",
  ]) {
    const response = await request.get(`${base}/ar${route}?utm_source=qa`, {
      headers: bot,
    });
    expect(response.status()).toBe(200);
    const $ = load(await response.text());
    expect($("html").attr("lang")).toBe("ar");
    expect($("html").attr("dir")).toBe("rtl");
    expect($("title").text()).toContain("Kent Fine Touch");
    expect($('meta[name="description"]').attr("content")).toBeTruthy();
    expect($('meta[name="robots"]').attr("content")).toMatch(
      /noindex.*nofollow/,
    );
    expect($('link[rel="canonical"]').attr("href")).toBe(
      `${origin}/ar${route}`,
    );
    expect($('meta[property="og:locale"]').attr("content")).toBe("ar_EG");
    expect(
      $('link[hreflang], meta[property="og:locale:alternate"]').length,
    ).toBe(0);
  }
});

test("old English paths redirect to the matching Arabic paths with their search parameters", async ({
  request,
}) => {
  const { products } = (await (
    await request.get(`${base}/api/catalog`)
  ).json()) as { products: PublicProduct[] };
  const product = products.find((p) => /[\u0600-\u06ff]/.test(p.handle))!;
  expect(product).toBeTruthy();
  for (const path of [
    "",
    "/category/office-sets",
    `/product/${encodeURIComponent(product.handle)}`,
    "/search?q=%D8%B7%D9%82%D9%85&sort=high",
    "/login?next=checkout",
  ]) {
    const response = await request.get(`${base}/en${path}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(308);
    const location = new URL(response.headers().location!, base);
    expect(location.href).toBe(`${base}/ar${path}`);
  }
});

test("public Product JSON-LD uses actual content, preserves source values and omits unresolved specifications/offers", async ({
  request,
}) => {
  const { products } = (await (
    await request.get(`${base}/api/catalog`)
  ).json()) as { products: PublicProduct[] };
  const product = products.find((p) => p.category === "office-sets")!;
  expect(product).toBeTruthy();
  {
    const route = `/ar/product/${encodeURIComponent(product.handle)}`;
    const response = await request.get(`${base}${route}`, { headers: bot });
    expect(response.status()).toBe(200);
    const $ = load(await response.text());
    const scripts = $('script[type="application/ld+json"]');
    expect(scripts.length).toBe(1);
    const data = JSON.parse(scripts.text());
    expect(data["@type"]).toBe("Product");
    expect(data.name).toBe(plainSeoText(product.title.ar, 300));
    expect(data.description).toBe(officeDescription.ar);
    expect(data.url).toBe(origin + route);
    expect(data.brand).toEqual({ "@type": "Brand", name: "Kent Fine Touch" });
    // The same photos as the product page's gallery (React renders it from
    // this reply).
    const page = (await (
      await request.get(
        `${base}/api/storefront/products/${encodeURIComponent(product.handle)}`,
      )
    ).json()) as { office: { gallery: { product: { url: string }[] } } };
    expect(data.image).toEqual(
      page.office.gallery.product.map((photo) => new URL(photo.url, origin).href),
    );
    expect(data.image.length).toBeLessThan(product.images.length);
    for (const key of [
      "offers",
      "material",
      "color",
      "weight",
      "sku",
      "gtin",
      "aggregateRating",
      "review",
      "source",
      "dimensions",
    ])
      expect(data).not.toHaveProperty(key);
    expect($('link[rel="canonical"]').attr("href")).toBe(origin + route);
    expect($('meta[name="robots"]').attr("content")).toMatch(/noindex/);
  }
  const snapshot = JSON.parse(
    await readFile(path.join(dataDir, "imported.json"), "utf8"),
  ) as { products: Product[] };
  const hidden = snapshot.products.find((p) => p.status === "Hidden")!;
  const response = await request.get(
    `${base}/en/product/${encodeURIComponent(hidden.handle)}`,
    { headers: bot },
  );
  expect(response.status()).toBe(404);
  const $ = load(await response.text());
  expect($('script[type="application/ld+json"]').length).toBe(0);
  expect($('link[rel="canonical"]').length).toBe(0);
  expect($("title").text()).not.toContain(hidden.title.ar);
});

test("private and placeholder routes remain noindex with no canonical/hreflang or Product JSON-LD", async ({
  request,
}) => {
  for (const route of [
    "/ar/cart",
    "/ar/search",
    "/ar/account/orders",
    "/ar/login",
    "/ar/checkout",
    "/ar/policies/privacy",
    "/kent_admin",
  ]) {
    const response = await request.get(base + route, { headers: bot });
    expect(response.status()).toBe(200);
    const $ = load(await response.text());
    expect($('meta[name="robots"]').attr("content"), route).toMatch(/noindex/);
    expect($('link[rel="canonical"], link[hreflang]').length, route).toBe(0);
    expect($('script[type="application/ld+json"]').length, route).toBe(0);
  }
});
