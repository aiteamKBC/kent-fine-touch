import Link from "@/lib/navigation";
import {
  Facebook,
  Instagram,
  Mail,
  MessageCircle,
  PackageSearch,
  Phone,
  RefreshCcw,
} from "lucide-react";
import { categoryLabels, type Locale } from "@/lib/model";
import type { CustomerServiceContact } from "@/lib/customer-service";
import type { SocialLinks } from "@/lib/social-links";
import { FooterContact } from "./footer-client";
import { storeCategories } from "./routing";

const copy = {
  ar: {
    tagline: "أطقم مكتبية وإكسسوارات وكريستال، بلمسة تعكس ذوقك في كل تفصيلة.",
    shop: "تسوق",
    all: "جميع المنتجات",
    info: "معلومات",
    about: "عن كنت",
    privacy: "سياسة الخصوصية",
    terms: "الشروط والأحكام",
    faq: "الأسئلة الشائعة",
    service: "خدمة العملاء",
    returns: "الاستبدال والاسترجاع",
    tracking: "تتبع الطلب",
    whatsapp: "واتساب",
    instagram: "إنستجرام",
    facebook: "فيسبوك",
    rights: "جميع الحقوق محفوظة",
  },
  en: {
    tagline:
      "Desk sets, office accessories and crystal, with a touch that reflects your taste in every detail.",
    shop: "Shop",
    all: "All products",
    info: "Information",
    about: "About Kent",
    privacy: "Privacy policy",
    terms: "Terms & conditions",
    faq: "FAQ",
    service: "Customer service",
    returns: "Returns & exchanges",
    tracking: "Track an order",
    whatsapp: "WhatsApp",
    instagram: "Instagram",
    facebook: "Facebook",
    rights: "All rights reserved",
  },
} as const;

// Server-rendered footer.
export function StoreFooter({
  locale,
  customerService,
  whatsappLink,
  social,
}: {
  locale: Locale;
  customerService: CustomerServiceContact | null;
  whatsappLink?: string;
  social?: SocialLinks | null;
}) {
  const c = copy[locale];
  const base = `/${locale}`;
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand-block">
          <Link href={base} className="brand footer-brand">
            <img src="/brand/logo-light.png" alt="Kent Fine Touch" />
          </Link>
          <p>{c.tagline}</p>
        </div>
        <div>
          <h3>{c.shop}</h3>
          <Link href={`${base}/products`}>{c.all}</Link>
          {storeCategories.map((key) => (
            <Link key={key} href={`${base}/category/${key}`}>
              {categoryLabels[key][locale]}
            </Link>
          ))}
        </div>
        <div>
          <h3>{c.info}</h3>
          <Link href={`${base}/about`}>{c.about}</Link>
          <Link href={`${base}/policies/privacy`}>{c.privacy}</Link>
          <Link href={`${base}/policies/terms`}>{c.terms}</Link>
          <Link href={`${base}/faq`}>{c.faq}</Link>
        </div>
        <div className="footer-service">
          <h3>{c.service}</h3>
          {customerService && (
            <>
              <a href={customerService.phoneHref}>
                <Phone size={16} aria-hidden="true" />
                <bdi dir="ltr">{customerService.phone}</bdi>
              </a>
              <a href={customerService.emailHref}>
                <Mail size={16} aria-hidden="true" />
                <bdi dir="ltr">{customerService.email}</bdi>
              </a>
            </>
          )}
          <Link href={`${base}/returns`}>
            <RefreshCcw size={16} aria-hidden="true" />
            {c.returns}
          </Link>
          <Link href={`${base}/tracking`}>
            <PackageSearch size={16} aria-hidden="true" />
            {c.tracking}
          </Link>
        </div>
        <FooterContact locale={locale}>
          {whatsappLink && (
            <a
              className="footer-social whatsapp"
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={c.whatsapp}
            >
              <MessageCircle size={18} aria-hidden="true" />
            </a>
          )}
          {social?.instagram && (
            <a
              className="footer-social instagram"
              href={social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={c.instagram}
            >
              <Instagram size={18} aria-hidden="true" />
            </a>
          )}
          {social?.facebook && (
            <a
              className="footer-social facebook"
              href={social.facebook}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={c.facebook}
            >
              <Facebook size={18} aria-hidden="true" />
            </a>
          )}
        </FooterContact>
      </div>
      <div className="container footer-bottom">
        <span>
          © {new Date().getFullYear()} Kent Fine Touch. {c.rights}
        </span>
      </div>
    </footer>
  );
}
