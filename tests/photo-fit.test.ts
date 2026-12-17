import assert from "node:assert/strict";
import test from "node:test";
import {
  photoFit,
  photoShape,
  whitenCurve,
  type PhotoShape,
} from "../frontend/src/lib/photo-fit";

const frame = 1.55;

/** A 100x100 plain photo with a dark product in the given box. */
function photo(left: number, top: number, right: number, bottom: number) {
  const pixels = new Uint8ClampedArray(100 * 100 * 4).fill(249);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  for (let y = top; y < bottom; y++)
    pixels.fill(20, (y * 100 + left) * 4, (y * 100 + right) * 4);
  return photoShape(pixels, 100, 100);
}

/** The product's box on the card, in percent. */
function onCard(shape: PhotoShape) {
  const fit = photoFit(shape, frame);
  return {
    left: fit.left + shape.left * fit.width,
    right: fit.left + shape.right * fit.width,
    top: fit.top + shape.top * fit.height,
    bottom: fit.top + shape.bottom * fit.height,
  };
}

test("the product is found on its plain background", () => {
  assert.deepEqual(photo(19, 27, 84, 78), {
    ratio: 1,
    left: 0.19,
    top: 0.27,
    right: 0.84,
    bottom: 0.78,
    background: "rgb(249 249 249)",
    edge: "rgb(249 249 249)",
  });
});

test("a tinted backdrop is matched by the colour along the photo's edge", () => {
  const pixels = new Uint8ClampedArray(4 * 4 * 4).fill(255);
  for (let i = 0; i < 16; i++) {
    const shade = i % 4 === 0 || i % 4 === 3 || i < 4 || i > 11 ? 220 : 240;
    pixels.fill(shade, i * 4, i * 4 + 3);
  }
  assert.equal(photoShape(pixels, 4, 4).edge, "rgb(220 220 220)");
});

test("every product fills the card in one direction and is never trimmed", () => {
  for (const box of [
    [5, 32, 93, 70], // wide
    [19, 27, 84, 78], // blank on every side
    [13, 19, 87, 81], // tall
    [40, 2, 60, 98], // no blank space above or below
    [2, 60, 50, 95], // in a corner
  ] as [number, number, number, number][]) {
    const at = onCard(photo(...box));
    for (const edge of Object.values(at))
      assert.ok(edge >= -0.01 && edge <= 100.01, `${box}: ${edge}`);
    const filled = Math.max(at.right - at.left, at.bottom - at.top);
    assert.ok(Math.abs(filled - 93) < 0.01, `${box}: ${filled}`);
  }
});

test("a photo stays undistorted", () => {
  const fit = photoFit(photo(19, 27, 84, 78), frame);
  assert.ok(Math.abs((fit.width * frame) / fit.height - 1) < 1e-9);
});

test("a product stays clear of the gallery arrows", () => {
  const shape = photo(5, 32, 93, 70);
  const fit = photoFit(shape, frame, { across: 0.8 });
  assert.ok(Math.abs((shape.right - shape.left) * fit.width - 80) < 0.01);
});

test("a tiny product is not enlarged until it blurs", () => {
  assert.equal(photoFit(photo(48, 48, 52, 52), frame).width, 200);
});

test("a real scene fills the card", () => {
  const corner = new Uint8ClampedArray(10 * 10 * 4).fill(255);
  corner.fill(30, 99 * 4, 99 * 4 + 3);
  const shape = photoShape(corner, 10, 10);
  assert.equal(shape.background, null);
  const fit = photoFit(shape, frame);
  assert.equal(fit.width, 100);
  assert.ok(fit.height > 100 && fit.top < 0);
  // The product page shows the whole scene instead.
  const whole = photoFit(shape, frame, { whole: true });
  assert.equal(Math.round(whole.height), 100);
  assert.ok(whole.width < 100 && whole.left > 0);
});

test("a scene reaching every edge counts as one even with matching corners", () => {
  const pixels = new Uint8ClampedArray(20 * 20 * 4).fill(255);
  for (let i = 1; i < 19; i++)
    for (const [x, y] of [
      [i, 0],
      [i, 19],
      [0, i],
      [19, i],
    ])
      pixels.fill(120, (y * 20 + x) * 4, (y * 20 + x) * 4 + 3);
  assert.equal(photoShape(pixels, 20, 20).background, null);
});

test("a grey backdrop turns white while darker tones stay", () => {
  const values = whitenCurve(0.88, 100).split(" ").map(Number);
  const at = (x: number) => values[Math.round(x * 100)];
  assert.equal(at(0), 0);
  assert.equal(at(0.4), 0.4);
  assert.equal(at(0.88), 1);
  assert.equal(at(1), 1);
  for (let i = 1; i < values.length; i++) assert.ok(values[i] >= values[i - 1]);
});
