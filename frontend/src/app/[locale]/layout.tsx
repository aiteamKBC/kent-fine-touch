import { notFound } from "next/navigation";
import "@/styles/storefront.css";
import { StoreFooter } from "@/components/store/footer";
import { StoreHeader, StoreToast } from "@/components/store/header";
import { StoreProvider } from "@/components/store/store-context";
import { FloatingWhatsApp } from "@/components/store/whatsapp-contact";
import { isLocale } from "@/components/store/routing";
import { PageTransition } from "@/components/store/page-transition";
import { translate } from "@/lib/localization/dictionaries";
import { privatePageMetadata } from "@/lib/seo/route-metadata";
import { storefrontContacts } from "@/lib/storefront-contacts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return privatePageMetadata(locale, "");
}

// Storefront shell shared by every /ar page. Cart and wishlist state
// live here, so they persist across client-side navigation between pages.
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { customerService, whatsapp, social } = await storefrontContacts();
  const whatsappLink = whatsapp?.links?.[locale];
  return (
    <StoreProvider locale={locale}>
      <div
        className="storefront"
        dir={locale === "ar" ? "rtl" : "ltr"}
        lang={locale}
      >
        <a href="#main" className="skip-link">
          {translate(locale, "navigation.skipContent")}
        </a>
        <StoreHeader locale={locale} />
        <main id="main" data-brand-watermarks="store-page">
          <PageTransition>{children}</PageTransition>
          {whatsapp?.enabled && whatsappLink && (
            <FloatingWhatsApp locale={locale} href={whatsappLink} />
          )}
        </main>
        <StoreFooter
          locale={locale}
          customerService={customerService}
          whatsappLink={whatsappLink}
          social={social}
        />
        <StoreToast />
      </div>
    </StoreProvider>
  );
}
