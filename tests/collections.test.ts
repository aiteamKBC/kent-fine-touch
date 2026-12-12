import test from "node:test";
import assert from "node:assert/strict";
import {
  applyOrder,
  byCollectionOrder,
  isCollectionKey,
  savedOrderIds,
} from "../frontend/src/lib/collections";
import type { CardProduct } from "../frontend/src/lib/model";

const card = (id: string, price: number): CardProduct =>
  ({
    id,
    handle: id,
    title: { ar: id, en: id },
    category: "office-sets",
    image: null,
    variants: [{ id: `${id}-v`, price }],
  }) as unknown as CardProduct;

const a = card("a", 100);
const b = card("b", 300);
const c = card("c", 200);
const d = card("d", 0); // no price yet

test("without a saved order products fall back to highest price first", () => {
  assert.deepEqual(
    applyOrder([a, b, c, d], undefined).map((p) => p.id),
    ["b", "c", "a", "d"],
  );
});

test("a saved order is applied and new products follow by price", () => {
  // "c" and "d" were added after the order was saved.
  assert.deepEqual(
    applyOrder([a, b, c, d], ["a", "b"]).map((p) => p.id),
    ["a", "b", "c", "d"],
  );
});

test("saved IDs that are not in the list (hidden or deleted) are skipped", () => {
  assert.deepEqual(
    applyOrder([a, c], ["hidden", "c", "deleted", "a"]).map((p) => p.id),
    ["c", "a"],
  );
});

test("comparator form matches applyOrder", () => {
  const sorted = [a, b, c, d].sort(byCollectionOrder(["c", "a"]));
  assert.deepEqual(
    sorted.map((p) => p.id),
    ["c", "a", "b", "d"],
  );
});

test("only the three existing categories are collections", () => {
  assert.ok(isCollectionKey("office-sets"));
  assert.ok(isCollectionKey("accessories"));
  assert.ok(isCollectionKey("crystal"));
  assert.ok(!isCollectionKey("review"));
  assert.ok(!isCollectionKey("__proto__"));
});

test("only product IDs reach the browser", () => {
  assert.deepEqual(
    savedOrderIds({
      crystal: { ids: ["x", "y"], updatedAt: "t", updatedBy: "ADMIN" },
    }),
    { crystal: ["x", "y"] },
  );
});
