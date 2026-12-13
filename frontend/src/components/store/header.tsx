"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  Menu,
  Package,
  Search,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import { useStore } from "./store-context";
import { text } from "./text";

const copy = {
  ar: {
    home: "الرئيسية",
    about: "عن كنت",
    contact: "تواصل معنا",
    search: "ابحث عن منتج...",
    account: "حسابي",
    orders: "طلباتي",
    cart: "السلة",
    menu: "القائمة",
  },
  en: {
    home: "Home",
    about: "About Kent",
    contact: "Contact us",
    search: "Search for a product…",
    account: "Account",
    orders: "My orders",
    cart: "Bag",
    menu: "Menu",
  },
} as const;

export function StoreHeader({ locale }: { locale: Locale }) {
  const t = text[locale];
  const c = copy[locale];
  const base = `/${locale}`;
  const { ready, cart } = useStore();
  const [menu, setMenu] = useState(false);
  // The side menu closes with Escape; the page behind it does not scroll.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [menu]);
  const pathname = usePathname();
  const section = pathname.split("/")[2] || "";
  const browsingProducts = ["products", "category", "search"].includes(section);
  // The header icons show where the customer is: My orders, the rest of the
  // account, or the bag.
  const inOrders = section === "account" && pathname.split("/")[3] === "orders";
  const inAccount = section === "account" && !inOrders;
  const current = (match: boolean) => (match ? "page" : undefined);
  const cartCount = cart.reduce((s, l) => s + l.quantity, 0);
  const searchForm = (className: string) => (
    <form className={className} action={`${base}/search`} role="search">
      <Search size={17} aria-hidden="true" />
      <input
        type="search"
        name="q"
        placeholder={c.search}
        aria-label={t.search}
        autoComplete="off"
      />
    </form>
  );
  return (
    <header className="site-header">
      <div className="header-main container">
        <button
          className="icon-button mobile-menu"
          onClick={() => setMenu(!menu)}
          aria-label={c.menu}
          aria-expanded={menu}
        >
          <Menu />
        </button>
        <Link href={base} className="brand" aria-label="Kent Fine Touch">
          <img src="/brand/logo-light.png" alt="Kent Fine Touch" />
        </Link>
        <nav className="desktop-nav" aria-label={t.home}>
          <Link href={base} aria-current={current(!section)}>
            {c.home}
          </Link>
          <Link
            href={`${base}/products`}
            aria-current={current(browsingProducts)}
          >
            {t.products}
          </Link>
          <Link
            href={`${base}/about`}
            aria-current={current(section === "about")}
          >
            {c.about}
          </Link>
          <Link
            href={`${base}/contact`}
            aria-current={current(section === "contact")}
          >
            {c.contact}
          </Link>
        </nav>
        {searchForm("header-search")}
        <div className="header-actions">
          {/* The account's orders (sign-in first when signed out). */}
          <Link
            href={`${base}/account/orders`}
            className="header-account account-link"
            aria-label={c.orders}
            aria-current={current(inOrders)}
          >
            <Package size={21} aria-hidden="true" />
            <span>{c.orders}</span>
          </Link>
          <Link
            href={`${base}/account`}
            className="header-account account-link"
            aria-label={t.account}
            aria-current={current(inAccount)}
          >
            <UserRound size={21} aria-hidden="true" />
            <span>{c.account}</span>
          </Link>
          <Link
            href={`${base}/cart`}
            className="header-account header-cart"
            aria-label={t.cart}
            aria-current={current(section === "cart")}
          >
            <ShoppingCart size={21} aria-hidden="true" />
            <span className="header-cart-label">{c.cart}</span>
            {ready && cart.length > 0 && (
              <span className="counter">{cartCount}</span>
            )}
          </Link>
        </div>
      </div>
      {menu && (
        <div
          className="mobile-backdrop"
          aria-hidden="true"
          onClick={() => setMenu(false)}
        />
      )}
      {/* Side menu: slides in from the menu button's side. The header
          persists across navigation, so following a link closes it. */}
      <nav
        className={`mobile-nav${menu ? " open" : ""}`}
        aria-label={c.menu}
        aria-hidden={!menu}
        inert={!menu}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setMenu(false);
        }}
      >
        <div className="mobile-nav-head">
          <Link href={base} className="brand" aria-label="Kent Fine Touch">
            <img src="/brand/logo-light.png" alt="" />
          </Link>
          <button
            type="button"
            className="icon-button"
            onClick={() => setMenu(false)}
            aria-label={locale === "ar" ? "إغلاق القائمة" : "Close menu"}
          >
            <X />
          </button>
        </div>
        {/* Rendered only while open, so the page has a single search box. */}
        {menu && searchForm("header-search mobile")}
        <Link href={base} aria-current={current(!section)}>
          {c.home}
        </Link>
        <Link
          href={`${base}/products`}
          aria-current={current(browsingProducts)}
        >
          {t.products}
        </Link>
        <Link
          href={`${base}/about`}
          aria-current={current(section === "about")}
        >
          {c.about}
        </Link>
        <Link
          href={`${base}/contact`}
          aria-current={current(section === "contact")}
        >
          {c.contact}
        </Link>
        <Link href={`${base}/account/orders`}>{c.orders}</Link>
        <Link href={`${base}/account`}>{c.account}</Link>
      </nav>
    </header>
  );
}

export function StoreToast() {
  const { toast } = useStore();
  return toast ? (
    <div className="toast" role="status">
      <Check size={18} />
      {toast}
    </div>
  ) : null;
}
