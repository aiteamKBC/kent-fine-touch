// The site's addresses and what each page loads. Each loader fetches the
// page's data from Django (what the Next.js server components did) and
// redirects or answers 404 the same way. Django also makes these redirects
// when a page is opened directly (backend/web/pages.py); the loaders repeat
// them for moves inside the app. The pages themselves load with their part
// of the site (pages/store.tsx, pages/admin.tsx).
import {
  Outlet,
  ScrollRestoration,
  isRouteErrorResponse,
  redirect,
  useRouteError,
  type LoaderFunctionArgs,
  type RouteObject,
} from "react-router";
import type Admin from "@/components/admin";
import type { InviteState } from "@/components/staff-invite";
import type { AccessoryProductDetails } from "@/components/store/accessory-product-details";
import type { OrderConfirmation } from "@/components/store/account";
import type { AccountData } from "@/components/store/account-page";
import type { HomeData } from "@/components/store/home";
import type { OfficeSetDetails } from "@/components/store/office-set-details";
import type { ProductDetails } from "@/components/store/product-details";
import {
  isStoreCategory,
  isSupportingPage,
  isSupportingSection,
  type StoreCategory,
} from "@/components/store/routing";
import { api, ApiError, maybe } from "@/lib/api";
import type { CustomerServiceContact } from "@/lib/customer-service";
import type { CardProduct, Locale } from "@/lib/model";
import Link from "@/lib/navigation";
import type { SocialLinks } from "@/lib/social-links";
import { validInviteToken } from "@/lib/staff-invite";
import type { WhatsAppContact } from "@/lib/whatsapp";
import { Title } from "@/pages/title";

const locale: Locale = "ar";
const base = `/${locale}`;
const notFound = () => new Response(null, { status: 404, statusText: "Not Found" });
const store = () => import("@/pages/store");
const admin = () => import("@/pages/admin");

// Only known on-site destinations are accepted after signing in.
const safeNext = (value: unknown) =>
  value === "checkout" || value === "account" || value === "account/orders"
    ? value
    : "";

// ---------- Shared loaders ----------
export type Contacts = {
  customerService: CustomerServiceContact | null;
  whatsapp: WhatsAppContact | null;
  social: SocialLinks | null;
};
async function contacts(): Promise<Contacts> {
  const [customerService, whatsapp, social] = await Promise.all([
    maybe<CustomerServiceContact>("storefront/customer-service"),
    maybe<WhatsAppContact>("storefront/whatsapp"),
    maybe<SocialLinks>("storefront/social-links"),
  ]);
  return { customerService, whatsapp, social };
}

export type CatalogData = {
  products: CardProduct[];
  collections: Partial<Record<StoreCategory, string[]>>;
};
const catalog = () => api<CatalogData>("storefront/catalog");

async function signedIn() {
  return (await api<{ signedIn: boolean }>("/api/account/session")).signedIn;
}

// The signed-in customer's details, addresses and orders; null when signed out.
async function accountData(): Promise<AccountData | null> {
  if (!(await signedIn())) return null;
  const [me, addresses, orders] = await Promise.all([
    api<{ customer: AccountData["customer"] }>("/api/account/me"),
    api<{ addresses: AccountData["addresses"] }>("/api/account/addresses"),
    api<{ orders: AccountData["orders"] }>("/api/account/orders"),
  ]);
  return { customer: me.customer, addresses: addresses.addresses, orders: orders.orders };
}

export type ProductPage = {
  product: Parameters<typeof ProductDetails>[0]["product"] & {
    id: string;
    category: string;
    title: { ar: string; en: string };
    variants: Parameters<typeof OfficeSetDetails>[0]["product"]["variants"];
    customization: Parameters<typeof OfficeSetDetails>[0]["product"]["customization"];
  };
  office?: {
    title: { ar: string; en: string };
    description: { ar: string; en: string };
    gallery: Parameters<typeof OfficeSetDetails>[0]["gallery"];
    contents: Parameters<typeof OfficeSetDetails>[0]["contents"];
    woodConfirmed: boolean;
  };
  detail?: {
    gallery: Parameters<typeof AccessoryProductDetails>[0]["gallery"];
    content: Parameters<typeof AccessoryProductDetails>[0]["content"];
  };
  related: CardProduct[];
};

// Information, account and checkout pages.
export type SupportingData =
  | { kind: "auth"; page: "login" | "register"; next: string }
  | { kind: "forgot"; available: boolean }
  | { kind: "account"; data: AccountData }
  | { kind: "checkout"; data: AccountData | null; paymentMethods: string[]; emailOn: boolean }
  | {
      kind: "confirmation";
      order: Parameters<typeof OrderConfirmation>[0]["order"];
      returned: boolean;
      guest: boolean;
      emailOn: boolean;
    }
  | { kind: "page"; page: string };

async function supportingLoader({ params, request }: LoaderFunctionArgs): Promise<SupportingData | Response> {
  const page = params.page ?? "";
  if (!isSupportingPage(page)) throw notFound();
  const query = new URL(request.url).searchParams;
  if (page === "login" || page === "register") {
    const next = safeNext(query.get("next"));
    if (await signedIn()) return redirect(`${base}/${next || "account"}`);
    return { kind: "auth", page, next };
  }
  if (page === "forgot-password" || page === "reset-password") {
    if (await signedIn()) return redirect(`${base}/account`);
    if (page === "reset-password") return redirect(`${base}/forgot-password`);
    const codes = await maybe<{ enabled: boolean }>("account/codes");
    return { kind: "forgot", available: !!codes?.enabled };
  }
  if (page === "account") {
    const data = await accountData();
    if (!data) return redirect(`${base}/login?next=account`);
    return { kind: "account", data };
  }
  if (page === "checkout") {
    const data = await accountData();
    // Signed out: sign in, or buy as a guest (chosen on the sign-in page).
    if (!data && query.get("guest") !== "1") return redirect(`${base}/login?next=checkout`);
    const options = await api<{ paymentMethods: string[]; emailOn?: boolean }>("checkout/options");
    return { kind: "checkout", data, paymentMethods: options.paymentMethods, emailOn: Boolean(options.emailOn) };
  }
  if (page === "order-confirmation") {
    const number = query.get("number") ?? "";
    const key = query.get("key");
    if (key) {
      // A guest's order, opened with the private key from its link.
      const reply = /^\d{1,9}$/.test(number)
        ? await maybe<{ order: NonNullable<Parameters<typeof OrderConfirmation>[0]["order"]>; emailOn?: boolean }>(
            `orders/guest/${number}?key=${encodeURIComponent(key)}`,
          )
        : null;
      return {
        kind: "confirmation",
        order: reply?.order ?? null,
        returned: false,
        guest: true,
        emailOn: Boolean(reply?.emailOn),
      };
    }
    if (!(await signedIn())) return redirect(`${base}/login?next=account`);
    const reply = /^\d{1,9}$/.test(number)
      ? await maybe<{ order: NonNullable<Parameters<typeof OrderConfirmation>[0]["order"]> }>(
          `/api/account/orders/${number}`,
        )
      : null;
    return {
      kind: "confirmation",
      order: reply?.order ?? null,
      returned: query.get("paymob") === "return",
      guest: false,
      emailOn: false,
    };
  }
  if (page === "tracking")
    return redirect((await signedIn()) ? `${base}/account/orders` : `${base}/login?next=account/orders`);
  return { kind: "page", page };
}

// Only account tabs and policy pages have a second segment.
export type SectionData =
  | { kind: "account"; tab: "profile" | "addresses" | "orders"; data: AccountData }
  | { kind: "page"; page: string; section: string };

async function sectionLoader({ params }: LoaderFunctionArgs): Promise<SectionData | Response> {
  const page = params.page ?? "";
  const section = params.section ?? "";
  if (!isSupportingSection(page, section)) throw notFound();
  if (page === "account") {
    const data = await accountData();
    if (!data) return redirect(`${base}/login?next=${section === "orders" ? "account/orders" : "account"}`);
    return { kind: "account", tab: section as "profile" | "addresses" | "orders", data };
  }
  return { kind: "page", page, section };
}

type StaffMe = {
  staff: { name: string; firstName?: string; lastName?: string; username: string; email: string; role: "SUPER_ADMIN" | "ADMIN"; permissions: string[] } | null;
  preview?: { role: "SUPER_ADMIN" | "ADMIN"; permissions: string[] };
};
export type AdminProps = Parameters<typeof Admin>[0];

async function adminLoader({ request }: LoaderFunctionArgs): Promise<AdminProps> {
  const me = await api<StaffMe>("staff/me", { headers: { "X-Kent-Guest-Ok": "1" } }).catch(() => null);
  const access = me?.staff ?? me?.preview ?? null;
  const canRead = !!access?.permissions.includes("products:read");
  const [products, collections] = canRead
    ? await Promise.all([
        api<{ products: AdminProps["products"] }>("/api/admin/products"),
        api<{ collections: NonNullable<AdminProps["collections"]> }>("/api/admin/collections"),
      ])
    : [{ products: [] }, { collections: [] }];
  const section = new URL(request.url).searchParams.get("section");
  return {
    role: access?.role ?? null,
    permissions: access ? [...access.permissions] : [],
    staff: me?.staff
      ? {
          name: me.staff.name,
          firstName: me.staff.firstName || me.staff.name,
          lastName: me.staff.lastName ?? "",
          username: me.staff.username,
          email: me.staff.email,
        }
      : null,
    products: products.products,
    collections: collections.collections,
    initialSection: section ?? undefined,
  };
}

async function inviteLoader({ params }: LoaderFunctionArgs): Promise<{ token: string; state: InviteState }> {
  const token = params.token ?? "";
  if (!validInviteToken(token)) return { token, state: { kind: "invalid" } };
  try {
    const { invitation } = await api<{
      invitation: { email: string; role: "ADMIN" | "SUPER_ADMIN"; invitedBy: string };
    }>(`/api/staff/invite/${token}`);
    return { token, state: { kind: "open", ...invitation } };
  } catch (e) {
    const code = e instanceof ApiError ? e.code : undefined;
    const state: InviteState =
      code === "used" || code === "revoked"
        ? { kind: code }
        : e instanceof ApiError && e.status === 404
          ? { kind: "invalid" }
          : { kind: "unavailable" };
    return { token, state };
  }
}

// ---------- Not found and errors ----------
export function NotFound() {
  return (
    <main className="empty-state">
      <Title value="Kent Fine Touch | لمسة تليق بمكتبك" />
      <h1>الصفحة غير متاحة</h1>
      <Link className="button" href="/ar">
        العودة للمتجر
      </Link>
    </main>
  );
}

function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  return (
    <main className="empty-state">
      <Title value="Kent Fine Touch" />
      <h1>تعذّر تحميل الصفحة</h1>
      <p>حدثت مشكلة في الاتصال. حاول مرة أخرى بعد قليل.</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>
        إعادة المحاولة
      </button>
    </main>
  );
}

function Root() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

export const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { path: "/", loader: () => redirect(base) },
      // English was retired: old links keep working in Arabic.
      { path: "/en/*", loader: ({ request }) => {
        const url = new URL(request.url);
        return redirect(`${base}${url.pathname.slice(3)}${url.search}`);
      } },
      {
        id: "store",
        path: base,
        loader: contacts,
        lazy: async () => ({ Component: (await store()).StoreLayout }),
        errorElement: <RouteError />,
        children: [
          {
            errorElement: <RouteError />,
            children: [
              {
                index: true,
                loader: () => api<HomeData>("storefront/home"),
                lazy: async () => ({ Component: (await store()).HomeRoute }),
              },
              { path: "products", loader: catalog, lazy: async () => ({ Component: (await store()).ProductsRoute }) },
              {
                path: "category/:category",
                loader: ({ params }) => {
                  if (!isStoreCategory(params.category ?? "")) throw notFound();
                  return catalog();
                },
                lazy: async () => ({ Component: (await store()).ProductsRoute }),
              },
              {
                path: "product/:handle",
                loader: async ({ params }) => {
                  try {
                    return await api<ProductPage>(
                      `storefront/products/${encodeURIComponent(params.handle ?? "")}?locale=${locale}`,
                    );
                  } catch (e) {
                    if (e instanceof ApiError && e.status === 404) throw notFound();
                    throw e;
                  }
                },
                lazy: async () => ({ Component: (await store()).ProductRoute }),
              },
              { path: "search", loader: catalog, lazy: async () => ({ Component: (await store()).SearchRoute }) },
              { path: "cart", lazy: async () => ({ Component: (await store()).CartRoute }) },
              // The wishlist was removed (owner decision); old links open the products.
              { path: "wishlist", loader: () => redirect(`${base}/products`) },
              { path: ":page", loader: supportingLoader, lazy: async () => ({ Component: (await store()).SupportingRoute }) },
              { path: ":page/:section", loader: sectionLoader, lazy: async () => ({ Component: (await store()).SectionRoute }) },
              { path: "*", loader: () => { throw notFound(); } },
            ],
          },
        ],
      },
      { path: "/kent_admin", loader: adminLoader, lazy: async () => ({ Component: (await admin()).AdminRoute }) },
      { path: "/kent_admin/invite/:token", loader: inviteLoader, lazy: async () => ({ Component: (await admin()).InviteRoute }) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
