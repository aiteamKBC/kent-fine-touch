import assert from "node:assert/strict";
import test from "node:test";
import { samePage, skeletonKind } from "../frontend/src/components/store/page-loading";

// Which loading placeholder each storefront address gets, and which moves
// keep the current page on screen instead.
const base = "/ar";

test("each address gets the placeholder of its own page", () => {
  assert.equal(skeletonKind("/ar", base), "home");
  assert.equal(skeletonKind("/ar/", base), "home");
  assert.equal(skeletonKind("/ar/products", base), "catalog");
  assert.equal(skeletonKind("/ar/category/office-sets", base), "catalog");
  assert.equal(skeletonKind("/ar/search", base), "catalog");
  assert.equal(skeletonKind("/ar/product/desk-set", base), "product");
  assert.equal(skeletonKind("/ar/about", base), "page");
  assert.equal(skeletonKind("/ar/account/orders", base), "page");
});

test("tabs, filters and parts of one page keep it on screen", () => {
  assert.equal(samePage("/ar/products", "/ar/category/office-sets", base), true);
  assert.equal(samePage("/ar/search", "/ar/products", base), true);
  assert.equal(samePage("/ar/account", "/ar/account/orders", base), true);
  assert.equal(samePage("/ar/account/profile", "/ar/account/addresses", base), true);
});

test("a different page gets its placeholder", () => {
  assert.equal(samePage("/ar/products", "/ar/product/desk-set", base), false);
  assert.equal(samePage("/ar/product/a", "/ar/product/b", base), false);
  assert.equal(samePage("/ar/about", "/ar/contact", base), false);
  assert.equal(samePage("/ar", "/ar/products", base), false);
  assert.equal(samePage("/ar/login", "/ar/account", base), false);
});
