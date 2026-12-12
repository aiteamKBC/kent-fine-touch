import { privatePageMetadata } from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import SupportingPage from "@/components/store/supporting-page";
import { isLocale, isSupportingSection } from "@/components/store/routing";
import { AccountPage } from "@/components/store/account-page";

// Only account tabs and policy pages have a second segment.
export default async function SectionPage({
  params,
}: {
  params: Promise<{ locale: string; page: string; section: string }>;
}) {
  const { locale, page, section } = await params;
  if (!isLocale(locale) || !isSupportingSection(page, section)) notFound();
  if (page === "account")
    return (
      <AccountPage
        locale={locale}
        tab={section as "profile" | "addresses" | "orders"}
      />
    );
  return <SupportingPage locale={locale} path={[page, section]} />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; page: string; section: string }>;
}) {
  const { locale, page, section } = await params;
  if (!isLocale(locale)) notFound();
  if (!isSupportingSection(page, section)) notFound();
  return privatePageMetadata(locale, page);
}
