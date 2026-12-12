// Future bilingual CMS contract. The reviews section renders only when staff
// have uploaded genuine customer reviews (design → customer reviews).
export const homepageSections = [
  { type: "hero", enabled: true },
  { type: "categories", enabled: true },
  { type: "products", enabled: true },
  { type: "video", enabled: true },
  { type: "story", enabled: true },
  { type: "reviews", enabled: true },
  { type: "why", enabled: true },
] as const;
export type CmsSection = {
  id: string;
  type: (typeof homepageSections)[number]["type"];
  enabled: boolean;
  position: number;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  image?: string;
};
export type CmsNavigationItem = {
  id: string;
  label: { ar: string; en: string };
  href: string;
  position: number;
  enabled: boolean;
};
export type SiteContent = {
  hero: {
    image: string;
    alt: { ar: string; en: string };
    title: { ar: string; en: string };
    body: { ar: string; en: string };
    action: CmsNavigationItem;
  };
  sections: CmsSection[];
  navigation: CmsNavigationItem[];
  footer: {
    body: { ar: string; en: string };
    groups: { title: { ar: string; en: string }; links: CmsNavigationItem[] }[];
  };
};
