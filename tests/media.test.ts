import test from "node:test";
import assert from "node:assert/strict";
import {
  arrangeImages,
  mainImage,
  thumbnailUrl,
  uploadPattern,
  type ProductImage,
} from "../frontend/src/lib/media/images";
import { isHeic, sniff } from "../frontend/src/lib/media/sniff";

const img = (url: string, kind?: ProductImage["kind"]): ProductImage => ({
  url,
  alt: "",
  position: 0,
  kind,
});

test("a dimension image never becomes the main image while product photos exist", () => {
  assert.equal(
    mainImage([img("d1", "dimensions"), img("p1"), img("p2", "product")])?.url,
    "p1",
  );
  // Only when there are no product photos at all.
  assert.equal(mainImage([img("d1", "dimensions")])?.url, "d1");
  assert.equal(mainImage([]), undefined);
});

test("images are stored product photos first, then dimension images, numbered from 1", () => {
  const arranged = arrangeImages(
    [img("p2"), img("p1")],
    [img("d1", "dimensions")],
  );
  assert.deepEqual(
    arranged.map((i) => [i.url, i.kind, i.position]),
    [
      ["p2", "product", 1],
      ["p1", "product", 2],
      ["d1", "dimensions", 3],
    ],
  );
});

test("only server-generated upload names are valid upload URLs", () => {
  const hash = "a".repeat(64);
  assert.ok(uploadPattern.test(`/uploads/${hash}.webp`));
  assert.ok(uploadPattern.test(`/uploads/${hash}.jpg`));
  for (const bad of [
    `/uploads/${hash}.gif`,
    `/uploads/${hash}.svg`,
    `/uploads/../${hash}.png`,
    `/uploads/${"a".repeat(63)}.png`,
    `/uploads/${hash.toUpperCase()}.png`,
  ])
    assert.ok(!uploadPattern.test(bad), bad);
});

test("file type comes from the content, not the name", () => {
  assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "jpg");
  assert.equal(
    sniff(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    "png",
  );
  assert.equal(sniff(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1")), "webp");
  assert.equal(
    sniff(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")),
    null,
  );
  assert.equal(sniff(Buffer.from("GIF89a")), null);
  assert.equal(sniff(Buffer.alloc(0)), null);
});

test("iPhone HEIC photos are recognised by content; AVIF is not", () => {
  const box = (brand: string) =>
    Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from(`ftyp${brand}`, "latin1"),
    ]);
  for (const brand of ["heic", "heix", "mif1", "msf1", "hevc"])
    assert.ok(isHeic(box(brand)), brand);
  assert.ok(!isHeic(box("avif")));
  assert.ok(!isHeic(Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
  assert.ok(!isHeic(Buffer.alloc(4)));
});

test("staff thumbnails prefer local copies and resize CDN originals", () => {
  const cdn = "https://cdn.shopify.com/s/files/a.jpg?v=1";
  assert.equal(thumbnailUrl(cdn, { [cdn]: "/media/x.jpg" }), "/media/x.jpg");
  assert.equal(
    thumbnailUrl(cdn),
    "https://cdn.shopify.com/s/files/a.jpg?v=1&width=480",
  );
  assert.equal(thumbnailUrl("/uploads/x.png"), "/uploads/x.png");
});
