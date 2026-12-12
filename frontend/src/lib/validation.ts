import { z } from "zod";
import { uploadPattern } from "./media/images";
const bilingual = z.object({
  ar: z.string().max(60000),
  en: z.string().max(60000),
});
const imageUrl = z
  .string()
  .max(2000)
  .refine(
    (s) =>
      /^https:\/\//.test(s) ||
      /^\/media\/[a-f0-9]+\.(jpg|png|webp|gif|avif)$/.test(s) ||
      uploadPattern.test(s),
  );
export const productInput = z.object({
  title: bilingual.refine((v) => v.ar.trim().length > 0),
  description: bilingual,
  officeSetCopy: z
    .object({
      descriptionAr: z.string().trim().max(6000).optional(),
      contentsAr: z
        .array(z.string().trim().min(1).max(200))
        .max(100)
        .optional(),
    })
    .optional(),
  handle: z
    .string()
    .min(1)
    .max(300)
    .regex(/^[\p{L}\p{N}_-]+$/u),
  // No schema default: the handler applies Active only when creating, and keeps
  // the stored status when an update omits it.
  status: z.enum(["Active", "Hidden"]).optional(),
  category: z.enum(["office-sets", "accessories", "crystal", "review"]),
  images: z
    .array(
      z.object({
        url: imageUrl,
        alt: z.string().max(400),
        position: z.number().int().min(0),
        kind: z.enum(["product", "dimensions"]).optional(),
      }),
    )
    .max(100),
  attributes: z.record(z.string().max(100), z.string().max(3000)),
  variants: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        sku: z.string().max(100),
        options: z
          .array(
            z.object({
              name: z.string().min(1).max(100),
              value: z.string().min(1).max(300),
            }),
          )
          .max(3),
        price: z.number().finite().min(0),
        inventory: z.number().int(),
        tracker: z.string().max(100),
        policy: z.enum(["deny", "continue"]),
        image: z.string().max(2000),
        incomplete: z.boolean(),
      }),
    )
    .min(1)
    .max(200),
  customization: z.object({
    enabled: z.boolean(),
    name: z.boolean(),
    text: z.boolean(),
    logo: z.boolean(),
    instructions: z.boolean(),
    limit: z.number().int().min(1).max(500),
    charge: z.number().min(0).max(100000),
    preparation: bilingual,
  }),
});
export const deleteInput = z
  .object({ id: z.string().min(1).max(200), action: z.literal("delete") })
  .strict();
// New products default to Active. An update that omits status keeps the
// stored value, so a Hidden product is never published unintentionally.
export function resolveStatus(
  requested: "Active" | "Hidden" | undefined,
  existing: { status: "Active" | "Hidden" } | undefined,
): "Active" | "Hidden" {
  return requested ?? existing?.status ?? "Active";
}
