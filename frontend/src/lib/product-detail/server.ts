import "server-only";
import { createHash } from "node:crypto";
import { accessoryDetails } from "../localization/accessory-details";
import type { Locale, PublicProduct } from "../model";
import type { DetailCopy, DetailGallery, PhotoFrame } from "./types";
import curated from "./content-review.json";
import reviewedMedia from "./media-review.json";

type Review = {
  fingerprint: string;
  subject: string;
  material?: string;
  features?: string[];
};
const contents: Readonly<Record<string, Review | undefined>> = curated;
const media: Readonly<
  Record<string, { kind: string; frame?: PhotoFrame } | undefined>
> = reviewedMedia;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const subjects = [
  "sweets",
  "tissue",
  "nameplate",
  "business",
  "stand",
  "diamond",
  "organizer",
] as const;
const features = ["clock", "pen", "cards", "name", "cup"] as const;

// Every image on the product in the administration is approved and shown in
// the staff's order; staff decide which are dimension images. The reviewed
// frame is kept only as a presentation hint.
export function detailGallery(product: PublicProduct): DetailGallery {
  const gallery: DetailGallery = { product: [], dimensions: [] };
  for (const { url, alt, kind } of product.images) {
    if (kind === "dimensions") gallery.dimensions.push({ url, alt });
    else
      gallery.product.push({
        url,
        alt,
        frame: media[mediaKey(url)]?.frame,
      });
  }
  return gallery;
}

const mediaKey = (url: string) =>
  /^\/media\/([a-f0-9]{64})\.[a-z0-9]+$/.exec(url)?.[1] ?? digest(url);

export function detailCopy(product: PublicProduct, locale: Locale): DetailCopy {
  const labels = accessoryDetails[locale];
  const review = contents[product.id];
  // A staff edit can change the evidence. Published claims then require a fresh review.
  if (
    !review ||
    review.fingerprint !==
      digest(JSON.stringify([product.title.ar, product.description.ar]))
  ) {
    return { summary: "", description: labels.pending, specifications: [] };
  }
  const subject = subjects.find((value) => value === review.subject);
  if (!subject)
    return { summary: "", description: labels.pending, specifications: [] };
  const [name, description] = labels[subject];
  const specifications: DetailCopy["specifications"] = [
    { label: labels.type, value: name },
  ];
  if (review.material === "wood" || review.material === "crystal")
    specifications.push({
      label: labels.material,
      value: labels[review.material],
    });
  const confirmed = features
    .filter((feature) => review.features?.includes(feature))
    .map((feature) => labels[feature]);
  if (confirmed.length)
    specifications.push({
      label: labels.components,
      value: confirmed.join(locale === "ar" ? "، " : ", "),
    });
  return { summary: name, description, specifications };
}
