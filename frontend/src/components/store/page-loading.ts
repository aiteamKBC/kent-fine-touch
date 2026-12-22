// Which loading placeholder a storefront address gets, and when to show it
// (components/store/page-skeleton.tsx draws them).
import { useEffect, useState } from "react";

export type Kind = "catalog" | "product" | "home" | "page";

// Which placeholder fits the address being opened.
export function skeletonKind(pathname: string, base: string): Kind {
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  if (rest === "" || rest === "/") return "home";
  if (/^\/(products|search|category\/[^/]+)\/?$/.test(rest)) return "catalog";
  if (/^\/product\/[^/]+\/?$/.test(rest)) return "product";
  return "page";
}

// Addresses that are one page with tabs or filters: the listings (all
// products, a category, search) and a page with its sections (account and its
// tabs, a help page and its parts). Moving inside one keeps it on screen.
export function samePage(a: string, b: string, base: string): boolean {
  const group = (p: string) => {
    if (skeletonKind(p, base) === "catalog") return "catalog";
    const rest = p.startsWith(base) ? p.slice(base.length) : p;
    const first = rest.split("/").filter(Boolean)[0] ?? "";
    return first === "product" ? p : first;
  };
  return group(a) === group(b);
}

// True only once `on` has lasted `ms`: a quick page change shows no flash.
export function useDelayed(on: boolean, ms = 150) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setShown(true), ms);
    return () => {
      window.clearTimeout(timer);
      setShown(false);
    };
  }, [on, ms]);
  return on && shown;
}
