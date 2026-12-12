import "server-only";
import { createHash } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { sniff } from "./sniff";
import { contentTypes, LocalMediaStorage, type MediaStorage } from "./storage";

// Screenshots of genuine customer reviews, uploaded by staff and shown on the
// storefront (app/review-images/[name]). Kept apart from product media and
// customer order files.
let instance: MediaStorage | undefined;
export function reviewFiles(): MediaStorage {
  if (instance) return instance;
  const dataRoot = process.env.KENT_DATA_DIR
    ? path.resolve(process.env.KENT_DATA_DIR)
    : path.join(process.cwd(), "../database/local");
  instance = new LocalMediaStorage(path.join(dataRoot, "review-files"));
  return instance;
}
export const maxReviewBytes = 5 * 1024 * 1024;
export const reviewImageName = /^[a-f0-9]{64}\.webp$/;

export class ReviewFileError extends Error {}

// Checked by content, decoded, re-encoded as WebP without metadata (no
// location or device data) and stored by the hash of its bytes.
export async function storeReviewImage(bytes: Buffer) {
  if (!bytes.length || bytes.length > maxReviewBytes)
    throw new ReviewFileError("size");
  if (!sniff(bytes)) throw new ReviewFileError("type");
  let output: Buffer;
  try {
    output = await sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "error",
    })
      .rotate()
      .resize(1400, 2400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    throw new ReviewFileError("read");
  }
  const name = `${createHash("sha256").update(output).digest("hex")}.webp`;
  const storage = reviewFiles();
  if (!(await storage.exists(name)))
    await storage.put(name, output, contentTypes.webp);
  return name;
}
