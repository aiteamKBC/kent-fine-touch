// The store's pages (shown inside the store frame). Their data comes from
// the loaders in routes.tsx.
import { useEffect } from "react";
import {
  Outlet,
  useLoaderData,
  useLocation,
  useNavigation,
  useParams,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";
import "@/styles/storefront.css";
import { AccessoryProductDetails } from "@/components/store/accessory-product-details";
import { AuthForm, Checkout, OrderConfirmation } from "@/components/store/account";
import { AccountPage, AccountShell } from "@/components/store/account-page";
import { CartPage } from "@/components/store/cart-page";
import { Catalog } from "@/components/store/catalog";
import { CatalogListing } from "@/components/store/catalog-listing";
import { ForgotPassword } from "@/components/store/email-code";
import { StoreFooter } from "@/components/store/footer";
import { StoreHeader, StoreToast } from "@/components/store/header";
import { Home, type HomeData } from "@/components/store/home";
import { OfficeSetDetails } from "@/components/store/office-set-details";
import { samePage, skeletonKind, useDelayed } from "@/components/store/page-loading";
import { PageSkeleton } from "@/components/store/page-skeleton";
import { PageTransition } from "@/components/store/page-transition";
import { ProductCard } from "@/components/store/product-card";
import { ProductDetails } from "@/components/store/product-details";
import type { StoreCategory } from "@/components/store/routing";
import { StoreProvider } from "@/components/store/store-context";
import SupportingPage from "@/components/store/supporting-page";
import { text } from "@/components/store/text";
import { FloatingWhatsApp } from "@/components/store/whatsapp-contact";
import { translate } from "@/lib/localization/dictionaries";
import { localized, type Locale } from "@/lib/model";
import { pageTitle } from "@/lib/titles";
import { Title } from "./title";
import type { CatalogData, Contacts, ProductPage, SectionData, SupportingData } from "@/routes";

const locale: Locale = "ar";



// ---------- Store frame ----------
export function StoreLayout() {
  const { customerService, whatsapp, social } = useLoaderData() as Contacts;
  const whatsappLink = whatsapp?.links?.[locale];
  const loading = usePageLoading();
  return (
    <StoreProvider locale={locale}>
      <div className="storefront" dir="rtl" lang={locale}>
        <a href="#main" className="skip-link">
          {translate(locale, "navigation.skipContent")}
        </a>
        <StoreHeader locale={locale} />
        <main id="main" data-brand-watermarks="store-page">
          <PageTransition>
            {loading ? <PageSkeleton kind={loading} /> : <Outlet />}
          </PageTransition>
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

// While another store page's data loads, the placeholder for that page
// (after a short delay, so quick moves show none). Moving between listings,
// or between the tabs or parts of one page, keeps that page on screen
// instead. Into or out of
// a product page the wait is longer, so on a normal connection the product
// photo still grows from its card (the card must stay on screen for that).
function usePageLoading() {
  const navigation = useNavigation();
  const { pathname } = useLocation();
  const base = `/${locale}`;
  const next = navigation.state === "loading" ? navigation.location.pathname : "";
  const inStore = next === base || next.startsWith(`${base}/`);
  const kind = inStore && next !== pathname ? skeletonKind(next, base) : null;
  const here = skeletonKind(pathname, base);
  const between = samePage(next, pathname, base);
  const photo = kind === "product" || here === "product";
  const shown = useDelayed(Boolean(kind) && !between, photo ? 450 : 150);
  useEffect(() => {
    if (shown) window.scrollTo({ top: 0, behavior: "instant" });
  }, [shown]);
  return shown ? kind : null;
}

export function HomeRoute() {
  const data = useLoaderData() as HomeData;
  return (
    <>
      <Title value={pageTitle("home")} />
      <Home locale={locale} {...data} />
    </>
  );
}

export function ProductsRoute() {
  const data = useLoaderData() as CatalogData;
  const { category } = useParams();
  return (
    <>
      <Title value={pageTitle(category ? (category as StoreCategory) : "products")} />
      <CatalogListing
        locale={locale}
        category={category as StoreCategory | undefined}
        {...data}
      />
    </>
  );
}

export function SearchRoute() {
  const { products } = useLoaderData() as CatalogData;
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").slice(0, 100);
  return (
    <>
      <Title value={pageTitle("search")} />
      <Catalog
        key={query}
        locale={locale}
        page="search"
        products={products}
        initialQuery={query}
      />
    </>
  );
}

export function CartRoute() {
  return (
    <>
      <Title value={pageTitle("cart")} />
      <CartPage locale={locale} />
    </>
  );
}

export function ProductRoute() {
  const { product, office, detail, related } = useLoaderData() as ProductPage;
  return (
    <>
      <Title value={pageTitle("product", localized(office?.title ?? product.title, locale))} />
      {office ? (
        <OfficeSetDetails
          key={product.id}
          locale={locale}
          product={{
            id: product.id,
            title: office.title,
            variants: product.variants,
            customization: product.customization,
          }}
          description={localized(office.description, locale)}
          gallery={office.gallery}
          contents={office.contents}
          woodConfirmed={office.woodConfirmed}
        />
      ) : detail ? (
        <AccessoryProductDetails
          key={product.id}
          locale={locale}
          product={{
            id: product.id,
            category: product.category as "accessories" | "crystal",
            title: product.title,
            variants: product.variants,
            customization: product.customization,
          }}
          gallery={detail.gallery}
          content={detail.content}
        />
      ) : (
        <ProductDetails key={product.id} product={product} locale={locale} />
      )}
      {product.category !== "review" && (
        <div data-brand-watermarks="related-products">
          <section
            className={`container section related-products${product.category === "office-sets" ? " related-office" : ""}`}
          >
            <div className="section-heading">
              <h2>{text[locale].related}</h2>
            </div>
            <div className="product-grid related-grid">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} locale={locale} />
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function SupportingRoute() {
  const data = useLoaderData() as SupportingData;
  const { customerService, whatsapp, social } = useStoreContacts();
  const whatsappLink = whatsapp?.links?.[locale];
  if (data.kind === "auth")
    return (
      <>
        <Title value={pageTitle(data.page)} />
        <AccountShell locale={locale} page={data.page}>
          {/* key: login and register keep no state (typed fields, errors) between them. */}
          <AuthForm key={data.page} locale={locale} mode={data.page} next={data.next} />
        </AccountShell>
      </>
    );
  if (data.kind === "forgot")
    return (
      <>
        <Title value={pageTitle("forgot-password")} />
        <AccountShell locale={locale} page="forgot-password">
          <ForgotPassword locale={locale} available={data.available} whatsappLink={whatsappLink} />
        </AccountShell>
      </>
    );
  if (data.kind === "account")
    return (
      <>
        <Title value={pageTitle("account")} />
        <AccountPage locale={locale} tab="profile" data={data.data} />
      </>
    );
  if (data.kind === "checkout")
    return (
      <>
        <Title value={pageTitle("checkout")} />
        <AccountShell locale={locale} page="checkout">
          <Checkout
            locale={locale}
            customer={data.data?.customer ?? null}
            addresses={data.data?.addresses ?? []}
            paymentMethods={data.paymentMethods}
            emailOn={data.emailOn}
          />
        </AccountShell>
      </>
    );
  if (data.kind === "confirmation")
    return (
      <>
        <Title value={pageTitle("order-confirmation")} />
        <AccountShell locale={locale} page="order-confirmation">
          <OrderConfirmation locale={locale} order={data.order} returnedFromPaymob={data.returned}
            guest={data.guest}
            emailOn={data.emailOn}
          />
        </AccountShell>
      </>
    );
  const contactsPage = data.page === "contact" || data.page === "returns";
  return (
    <>
      <Title value={pageTitle(data.page)} />
      <SupportingPage
        key={data.page}
        locale={locale}
        path={[data.page]}
        {...(contactsPage ? { customerService, whatsappLink, social } : {})}
      />
    </>
  );
}

export function SectionRoute() {
  const data = useLoaderData() as SectionData;
  if (data.kind === "account")
    return (
      <>
        <Title value={pageTitle("account")} />
        <AccountPage key={data.tab} locale={locale} tab={data.tab} data={data.data} />
      </>
    );
  return (
    <>
      <Title value={pageTitle(data.page)} />
      <SupportingPage key={data.section} locale={locale} path={[data.page, data.section]} />
    </>
  );
}

// The store frame's contacts, for the pages that show them.
function useStoreContacts() {
  return (useRouteLoaderData("store") as Contacts | undefined) ?? {
    customerService: null,
    whatsapp: null,
    social: null,
  };
}

