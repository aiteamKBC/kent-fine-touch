import {
  publicPageMetadata,
  privatePageMetadata,
} from "@/lib/seo/route-metadata";
import { notFound } from "next/navigation";
import SupportingPage from "@/components/store/supporting-page";
import { redirect } from "next/navigation";
import { isLocale, isSupportingPage } from "@/components/store/routing";
import {
  AuthForm,
  Checkout,
  OrderConfirmation,
} from "@/components/store/account";
import { AccountPage, AccountShell } from "@/components/store/account-page";
import { ForgotPassword } from "@/components/store/email-code";
import {
  accountData,
  customerOrder,
  paymentMethods,
  safeNext,
} from "@/lib/account-data";
import { currentCustomerId } from "@/lib/customer-session";
import { storefrontContacts } from "@/lib/storefront-contacts";
import { backend } from "@/lib/backend";
// Information, account and checkout pages. No catalog data is loaded here.
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; page: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, page } = await params;
  if (!isLocale(locale) || !isSupportingPage(page)) notFound();
  const query = await searchParams;
  const customer = await currentCustomerId();
  if (page === "login" || page === "register") {
    const next = safeNext(query.next);
    if (customer) redirect(`/${locale}/${next || "account"}`);
    return (
      <AccountShell locale={locale} page={page}>
        <AuthForm locale={locale} mode={page} next={next} />
      </AccountShell>
    );
  }
  // One page for the whole reset: email, then the emailed code and a new
  // password. The old reset-password address leads to it.
  if (page === "forgot-password" || page === "reset-password") {
    if (customer) redirect(`/${locale}/account`);
    if (page === "reset-password") redirect(`/${locale}/forgot-password`);
    // Without an email account the store cannot send the code: customers
    // are pointed to WhatsApp instead.
    const [codes, { whatsapp }] = await Promise.all([
      backend<{ enabled: boolean }>("customers/codes").catch(() => null),
      storefrontContacts(),
    ]);
    return (
      <AccountShell locale={locale} page={page}>
        <ForgotPassword
          locale={locale}
          available={!!codes?.data?.enabled}
          whatsappLink={whatsapp?.links?.[locale]}
        />
      </AccountShell>
    );
  }
  if (page === "account") return <AccountPage locale={locale} tab="profile" />;
  if (page === "checkout") {
    // Browsing is open to everyone; buying needs an account.
    if (!customer) redirect(`/${locale}/login?next=checkout`);
    const [data, methods] = await Promise.all([
      accountData(),
      paymentMethods(),
    ]);
    if (!data) redirect(`/${locale}/login?next=checkout`);
    return (
      <AccountShell locale={locale} page={page}>
        <Checkout
          locale={locale}
          customer={data.customer}
          addresses={data.addresses}
          paymentMethods={methods}
        />
      </AccountShell>
    );
  }
  if (page === "order-confirmation") {
    if (!customer) redirect(`/${locale}/login?next=account`);
    const number = typeof query.number === "string" ? query.number : "";
    return (
      <AccountShell locale={locale} page={page}>
        <OrderConfirmation
          locale={locale}
          order={await customerOrder(number)}
          returnedFromPaymob={query.paymob === "return"}
        />
      </AccountShell>
    );
  }
  // "My orders" and "Track an order" are the account's orders, on any device.
  if (page === "tracking")
    redirect(
      customer
        ? `/${locale}/account/orders`
        : `/${locale}/login?next=account/orders`,
    );
  if (page === "contact" || page === "returns") {
    const { customerService, whatsapp, social } = await storefrontContacts();
    return (
      <SupportingPage
        locale={locale}
        path={[page]}
        customerService={customerService}
        whatsappLink={whatsapp?.links?.[locale]}
        social={social}
      />
    );
  }
  return <SupportingPage locale={locale} path={[page]} />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; page: string }>;
}) {
  const { locale, page } = await params;
  if (!isLocale(locale)) notFound();
  if (!isSupportingPage(page)) notFound();
  return page === "about" || page === "contact" || page === "faq"
    ? publicPageMetadata(locale, page)
    : privatePageMetadata(locale, page);
}
