import "server-only";
import { createHash } from "node:crypto";
import path from "node:path";
import sharp, { type OutputInfo } from "sharp";
import { sniff } from "./sniff";
import { contentTypes, LocalMediaStorage, type MediaStorage } from "./storage";

// Files customers attach to an order (a company logo for personalization).
// Kept apart from product media: never public, never swept by the product
// upload cleanup, readable by staff only (app/order-files/[name]).
let instance: MediaStorage | undefined;
export function orderFiles(): MediaStorage {
  if (instance) return instance;
  const dataRoot = process.env.KENT_DATA_DIR
    ? path.resolve(process.env.KENT_DATA_DIR)
    : path.join(process.cwd(), "../database/local");
  instance = new LocalMediaStorage(path.join(dataRoot, "order-files"));
  return instance;
}
export const maxLogoBytes = 1024 * 1024;

export class OrderFileError extends Error {}

// A logo sent as a data URL from the cart: checked by content, decoded,
// re-encoded (metadata removed) and stored by the hash of its bytes.
export async function storeLogo(dataUrl: string) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl,
  );
  if (!match) throw new OrderFileError("Invalid logo");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > maxLogoBytes)
    throw new OrderFileError("The logo must be under 1 MB");
  const format = sniff(bytes);
  if (!format) throw new OrderFileError("The logo must be PNG, JPG or WebP");
  let output: { data: Buffer; info: OutputInfo };
  try {
    const image = sharp(bytes, {
      limitInputPixels: 25_000_000,
      failOn: "error",
    })
      .rotate()
      .resize(2048, 2048, { fit: "inside", withoutEnlargement: true });
    output = await (
      format === "jpg"
        ? image.jpeg({ quality: 92 })
        : format === "png"
          ? image.png()
          : image.webp({ quality: 92 })
    ).toBuffer({ resolveWithObject: true });
  } catch {
    throw new OrderFileError("The logo could not be read");
  }
  const name = `${createHash("sha256").update(output.data).digest("hex")}.${format}`;
  const storage = orderFiles();
  if (!(await storage.exists(name)))
    await storage.put(name, output.data, contentTypes[format]);
  return `/order-files/${name}`;
}
