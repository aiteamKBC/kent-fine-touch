import type { Bilingual } from "../model";

export const officeDescription: Bilingual = {
  ar: "طقم مكتب خشبي لتنظيم أدوات المكتب والأوراق الشخصية.",
  en: "A wooden desk set for organizing office essentials and personal papers.",
};

export type ImageClassification = "product" | "dimensions" | "unclassified";
export type OfficeImage = { url: string; alt: string };
export type OfficeGallery = {
  product: OfficeImage[];
  dimensions: OfficeImage[];
};
