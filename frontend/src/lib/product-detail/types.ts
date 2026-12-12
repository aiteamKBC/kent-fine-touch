import type { OfficeImage } from "../office-sets/presentation";
import type { CardVariant } from "../model";

export type PhotoFrame = {
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type DetailImage = OfficeImage & { frame?: PhotoFrame };

export type DetailGallery = {
  product: DetailImage[];
  dimensions: DetailImage[];
};

export type DetailCopy = {
  summary: string;
  description: string;
  specifications: { label: string; value: string }[];
};

export type OrderProductPreview = {
  title: string;
  gallery: DetailGallery;
  description: string;
  contents: string[] | null;
  specifications: DetailCopy["specifications"];
  variants: CardVariant[];
};
