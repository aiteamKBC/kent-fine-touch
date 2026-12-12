import type { SeoText } from "./contracts";

/** Existing substantive public routes only; no auth, search, cart or policy placeholders. */
export const SEO_PUBLIC_PAGES = {
  home: {
    path: "",
    title: {
      ar: "أطقم مكتب وإكسسوارات وكريستال",
      en: "Desk Sets, Accessories & Crystal",
    },
    description: {
      ar: "تصفح أطقم المكتب والإكسسوارات وستاندات الكريستال من كِنت فاين تاتش.",
      en: "Explore office desk sets, accessories and crystal stands from Kent Fine Touch.",
    },
  },
  products: {
    path: "products",
    title: { ar: "جميع المنتجات", en: "All Products" },
    description: {
      ar: "تصفح كتالوج كِنت فاين تاتش وصور المنتجات وخياراتها وأسعارها المتاحة.",
      en: "Browse the Kent Fine Touch catalog, product photos, options and listed prices.",
    },
  },
  officeSets: {
    path: "category/office-sets",
    title: { ar: "أطقم المكتب", en: "Office Sets" },
    description: {
      ar: "تصفح أطقم المكتب واطلع على الصور والخامات والمكونات المذكورة لكل منتج.",
      en: "Explore office desk sets and view the photos, materials and components provided for each product.",
    },
  },
  accessories: {
    path: "category/accessories",
    title: { ar: "إكسسوارات المكتب", en: "Office Accessories" },
    description: {
      ar: "تصفح قطع وإكسسوارات المكتب وتعرّف على تفاصيل كل منتج.",
      en: "Browse individual office accessories and explore each product's details.",
    },
  },
  crystal: {
    path: "category/crystal",
    title: { ar: "ستاندات الكريستال", en: "Crystal Stands" },
    description: {
      ar: "تصفح ستاندات وساعات الكريستال وصورها وخياراتها المتاحة.",
      en: "Browse crystal stands and clocks, their photos and available options.",
    },
  },
  about: {
    path: "about",
    title: { ar: "حكاية كِنت", en: "Our Story" },
    description: {
      ar: "تعرّف على كِنت فاين تاتش لأطقم المكتب والإكسسوارات وستاندات وساعات الكريستال.",
      en: "Learn about Kent Fine Touch and its office desk sets, accessories, crystal stands and clocks.",
    },
  },
  contact: {
    path: "contact",
    title: { ar: "تواصل معنا", en: "Contact Us" },
    description: {
      ar: "اعثر على معلومات التواصل مع كِنت فاين تاتش للاستفسار عن المنتجات.",
      en: "Find Kent Fine Touch contact information for product enquiries.",
    },
  },
  faq: {
    path: "faq",
    title: { ar: "الأسئلة الشائعة", en: "Frequently Asked Questions" },
    description: {
      ar: "اقرأ الإجابات عن اختيار منتجات كِنت فاين تاتش وخيارات التخصيص المعروضة.",
      en: "Read answers about choosing Kent Fine Touch products and the customization options shown.",
    },
  },
} as const satisfies Record<
  string,
  { path: string; title: SeoText; description: SeoText }
>;
export type SeoPageId = keyof typeof SEO_PUBLIC_PAGES;
export const SEO_PAGE_IDS = Object.keys(SEO_PUBLIC_PAGES) as SeoPageId[];
