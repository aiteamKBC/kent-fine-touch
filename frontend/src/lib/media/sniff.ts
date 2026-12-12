import type { uploadTypes } from "./images";

type Format = (typeof uploadTypes)[keyof typeof uploadTypes];

// The real file type from its first bytes. The browser-declared type and the
// file name are never trusted.
export function sniff(bytes: Buffer): Format | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "jpg";
  if (
    bytes.length >= 8 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "png";
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return "webp";
  return null;
}

// iPhone photos (HEIC/HEIF). They are decoded and stored as JPG, since
// browsers other than Safari cannot show HEIC. AVIF is not included.
const heicBrands = new Set(["heic", "heix", "hevc", "hevx", "mif1", "msf1"]);
export function isHeic(bytes: Buffer) {
  return (
    bytes.length >= 12 &&
    bytes.subarray(4, 8).toString("latin1") === "ftyp" &&
    heicBrands.has(bytes.subarray(8, 12).toString("latin1"))
  );
}
