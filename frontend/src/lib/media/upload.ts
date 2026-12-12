import "server-only";
import { createHash } from "node:crypto";
import sharp, { type OutputInfo } from "sharp";
import { maxUploadBytes } from "./images";
import { isHeic, sniff } from "./sniff";
import { contentTypes, mediaStorage } from "./storage";

export class UploadError extends Error {
  constructor(
    readonly code: "size" | "type" | "corrupt" | "dimensions",
    message: string,
  ) {
    super(message);
  }
}

const maxPixels = 40_000_000;
const maxSide = 4096;

// Validates an uploaded image and stores a clean copy:
// - JPG, PNG or WebP by content, at most 10 MB;
// - fully decoded (rejects truncated or disguised files);
// - re-encoded, which applies the EXIF orientation and drops all metadata
//   (camera details, GPS location) from photos taken on phones;
// - very large photos are scaled down to 4096 px on the longest side.
// The stored name is the SHA-256 of the clean bytes, so re-uploading the same
// image reuses the existing file instead of duplicating it.
export async function storeUpload(bytes: Buffer) {
  if (bytes.length === 0 || bytes.length > maxUploadBytes)
    throw new UploadError("size", "File is empty or larger than 10 MB");
  const heic = isHeic(bytes);
  const format = heic ? "jpg" : sniff(bytes);
  if (!format)
    throw new UploadError(
      "type",
      "Only JPG, PNG, WebP and HEIC images are accepted",
    );
  let output: { data: Buffer; info: OutputInfo };
  try {
    const image = (
      heic
        ? await decodeHeic(bytes)
        : sharp(bytes, { limitInputPixels: maxPixels, failOn: "error" })
    )
      .rotate()
      .resize(maxSide, maxSide, { fit: "inside", withoutEnlargement: true });
    const encoded =
      format === "jpg"
        ? image.jpeg({ quality: 90, mozjpeg: true })
        : format === "png"
          ? image.png({ compressionLevel: 9 })
          : image.webp({ quality: 90 });
    output = await encoded.toBuffer({ resolveWithObject: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (/pixel limit/i.test(message))
      throw new UploadError("dimensions", "Image dimensions are too large");
    throw new UploadError("corrupt", "The image could not be read");
  }
  if (output.info.width < 1 || output.info.height < 1)
    throw new UploadError("corrupt", "The image could not be read");
  const name = `${createHash("sha256").update(output.data).digest("hex")}.${format}`;
  const storage = mediaStorage();
  const existed = await storage.exists(name);
  if (!existed) await storage.put(name, output.data, contentTypes[format]);
  return {
    url: `/uploads/${name}`,
    width: output.info.width,
    height: output.info.height,
    bytes: output.data.length,
    deduplicated: existed,
  };
}

// iPhone HEIC photos: decoded (rotation applied, metadata dropped) and
// handed to sharp as raw pixels, then stored as JPG like any other photo.
async function decodeHeic(bytes: Buffer) {
  const { default: decode } = await import("heic-decode");
  const { width, height, data } = await decode({ buffer: bytes });
  if (width * height > maxPixels) throw new Error("pixel limit exceeded");
  return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width, height, channels: 4 },
  });
}
