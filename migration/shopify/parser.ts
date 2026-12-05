import { parse } from "csv-parse/sync";
import { createHash } from "node:crypto";
import { load } from "cheerio";
import sanitizeHtml from "sanitize-html";
import {
  defaultCustomization,
  type Category,
  type Product,
} from "../../frontend/src/lib/model";
type Row = Record<string, string>;
const id = (s: string) =>
  createHash("sha256").update(s).digest("hex").slice(0, 20);
export const cleanHtml = (s: string) =>
  sanitizeHtml(s, {
    allowedTags: [
      "p",
      "br",
      "strong",
      "em",
      "b",
      "i",
      "ul",
      "ol",
      "li",
      "h2",
      "h3",
      "h4",
      "table",
      "tbody",
      "tr",
      "td",
      "th",
    ],
    allowedAttributes: {},
    disallowedTagsMode: "discard",
  });
export function normalizeType(type: string): Category {
  const t = type
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  if (
    [
      "deskset",
      "desksets",
      "officeset",
      "officesets",
      "أطقممكتب",
      "طقممكتب",
    ].includes(t)
  )
    return "office-sets";
  if (
    [
      "accessories",
      "accessory",
      "officeaccessories",
      "deskaccessories",
      "قطعمتنوعة",
      "tissueorganizer",
      "sweetsbox",
      "nametag",
      "calendar",
    ].includes(t)
  )
    return "accessories";
  if (
    [
      "crystal",
      "crystalstand",
      "crystalstands",
      "ستاندكريستال",
      "ستاندكريستالساعة",
      "diamondcrystalclockset",
      "diamondcrystalclock",
    ].includes(t)
  )
    return "crystal";
  return "review";
}
export function parseCatalog(csv: string) {
  const rows = parse(csv, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
  }) as Row[];
  const groups = new Map<string, Row[]>();
  const orphanRows: number[] = [];
  rows.forEach((r, i) => {
    if (!r.Handle) {
      orphanRows.push(i + 2);
      return;
    }
    groups.set(r.Handle, [...(groups.get(r.Handle) || []), r]);
  });
  const sourceStatuses: Record<string, number> = {};
  const types: Record<string, number> = {};
  const duplicateSkus: Record<string, string[]> = {};
  const zeroPrices: string[] = [];
  const inventoryAnomalies: unknown[] = [];
  const missingFields: unknown[] = [];
  const ambiguousMappings: unknown[] = [];
  const imageSrc = new Set<string>();
  const products: Product[] = [];
  let variantRows = 0;
  let imageOnlyRows = 0;
  for (const [handle, items] of groups) {
    const first = items.find((r) => r.Title) || items[0];
    const get = (key: string) => items.find((r) => r[key]?.trim())?.[key] || "";
    const status = get("Status").toLowerCase();
    sourceStatuses[status] = (sourceStatuses[status] || 0) + 1;
    const type = get("Type");
    types[type] = (types[type] || 0) + 1;
    const category = normalizeType(type);
    if (category === "review")
      ambiguousMappings.push({
        handle,
        type,
        reason: "Type requires classification; tags are not collections.",
      });
    const images = new Map<
      string,
      { url: string; alt: string; position: number }
    >();
    const addImage = (
      url: string,
      alt = "",
      position = Math.max(0, ...[...images.values()].map((i) => i.position)) +
        1,
    ) => {
      if (/^https?:\/\//.test(url) && !images.has(url))
        images.set(url, { url, alt, position });
    };
    const variants: Product["variants"] = [];
    const variantKeys = new Set<string>();
    // Preserve the exported gallery order before appending supplemental images.
    for (const row of items) {
      if (row["Image Src"]) {
        imageSrc.add(row["Image Src"]);
        addImage(
          row["Image Src"],
          row["Image Alt Text"],
          Number(row["Image Position"]) || undefined,
        );
      }
    }
    for (const row of items) {
      addImage(row["Variant Image"]);
      if (row["Body (HTML)"]) {
        const $ = load(row["Body (HTML)"]);
        $("img").each((_, el) => {
          addImage($(el).attr("src") || "", $(el).attr("alt") || "");
        });
      }
      const isVariant = [
        "Variant Price",
        "Variant SKU",
        "Variant Inventory Tracker",
        "Variant Inventory Qty",
        "Option1 Value",
        "Option2 Value",
        "Option3 Value",
      ].some((k) => row[k]?.trim());
      if (!isVariant) {
        imageOnlyRows++;
        continue;
      }
      variantRows++;
      const options = [1, 2, 3]
        .filter((n) => row[`Option${n} Value`])
        .map((n) => ({
          name: get(`Option${n} Name`) || `Option ${n}`,
          value: row[`Option${n} Value`],
        }));
      const key = JSON.stringify(options);
      if (variantKeys.has(key))
        ambiguousMappings.push({
          handle,
          reason: "Duplicate option combination; preserved as separate variant",
          options,
        });
      const occurrence = variants.filter(
        (v) => JSON.stringify(v.options) === key,
      ).length;
      variantKeys.add(key);
      const variantId = `var_${id(`${handle}:${key}:${occurrence}`)}`;
      const price = Number(row["Variant Price"]);
      const inventory = Number(row["Variant Inventory Qty"]);
      if (!Number.isFinite(price) || price <= 0) zeroPrices.push(variantId);
      if (
        inventory < 0 ||
        !Number.isFinite(inventory) ||
        (!row["Variant Inventory Tracker"] &&
          row["Variant Inventory Qty"] !== "0" &&
          row["Variant Inventory Qty"] !== "")
      )
        inventoryAnomalies.push({
          handle,
          variantId,
          quantity: row["Variant Inventory Qty"],
          tracker: row["Variant Inventory Tracker"],
          policy: row["Variant Inventory Policy"],
        });
      const incomplete =
        !row["Variant Price"] ||
        !Number.isFinite(price) ||
        options.some((o) => !o.value);
      variants.push({
        id: variantId,
        options,
        sku: row["Variant SKU"] || "",
        price: Number.isFinite(price) ? price : 0,
        inventory: Number.isFinite(inventory) ? inventory : 0,
        tracker: row["Variant Inventory Tracker"] || "",
        policy: row["Variant Inventory Policy"] || "deny",
        image: row["Variant Image"] || "",
        incomplete,
      });
      if (row["Variant SKU"])
        (duplicateSkus[row["Variant SKU"]] ??= []).push(variantId);
      if (!row["Variant SKU"])
        missingFields.push({ handle, variantId, field: "SKU" });
    }
    if (!get("Title")) missingFields.push({ handle, field: "title" });
    if (!images.size) missingFields.push({ handle, field: "images" });
    if (!variants.length) missingFields.push({ handle, field: "variants" });
    const attributes: Record<string, string> = {};
    for (const key of Object.keys(first).filter((k) =>
      /^(Color|Material|Desk organizer features) \(/.test(k),
    ))
      if (get(key)) attributes[key.split(" (")[0]] = get(key);
    products.push({
      id: `prd_${id(handle)}`,
      handle,
      title: { ar: get("Title"), en: "" },
      description: { ar: cleanHtml(get("Body (HTML)")), en: "" },
      status: status === "active" ? "Active" : "Hidden",
      category,
      type,
      images: [...images.values()].sort((a, b) => a.position - b.position),
      variants,
      attributes,
      tags: get("Tags")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      translation: "missing",
      deletedAt: null,
      customization: defaultCustomization(),
      source: { status, rows: items, importedAt: new Date().toISOString() },
    });
  }
  return {
    products,
    report: {
      rows: rows.length,
      products: products.length,
      variants: products.reduce((n, p) => n + p.variants.length, 0),
      variantRows,
      imageOnlyRows,
      sourceStatuses,
      active: products.filter((p) => p.status === "Active").length,
      hidden: products.filter((p) => p.status === "Hidden").length,
      distinctImageSrc: imageSrc.size,
      extractedImages: new Set(
        products.flatMap((p) => p.images.map((i) => i.url)),
      ).size,
      types,
      missingFields,
      ambiguousMappings,
      zeroPrices,
      inventoryAnomalies,
      duplicateSkus: Object.fromEntries(
        Object.entries(duplicateSkus).filter(([, v]) => v.length > 1),
      ),
      orphanRows,
    },
  };
}
