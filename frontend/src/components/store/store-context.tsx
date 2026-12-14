"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  available,
  maxQuantity,
  type CardVariant,
  type Locale,
} from "@/lib/model";
import { text } from "./text";

// Device bag + account bag: every line from both (same line: the larger
// quantity), account lines first; wishlists are united.
export function mergeBags(
  local: { cart: CartLine[]; wishlist: string[] },
  saved: { cart: CartLine[]; wishlist: string[] },
) {
  const cart = saved.cart.map((line) => {
    const mine = local.cart.find((l) => l.key === line.key);
    return mine
      ? { ...line, quantity: Math.max(line.quantity, mine.quantity) }
      : line;
  });
  for (const line of local.cart)
    if (!cart.some((l) => l.key === line.key)) cart.push(line);
  return {
    cart: cart.slice(0, 50),
    wishlist: [...new Set([...saved.wishlist, ...local.wishlist])].slice(
      0,
      200,
    ),
  };
}

// Browser cart line. The storage format ("kent-cart") is unchanged, so carts
// saved before this refactor keep working.
export type CartLine = {
  key: string;
  productId: string;
  variantId: string;
  quantity: number;
  personalization: Record<string, string>;
};
type StockVariant = Pick<
  CardVariant,
  "id" | "price" | "inventory" | "tracker" | "policy" | "incomplete"
>;
type StoreState = {
  locale: Locale;
  ready: boolean;
  accountReady: boolean;
  cart: CartLine[];
  setCart: (lines: CartLine[]) => void;
  wishlist: string[];
  toggleWish: (productId: string) => void;
  add: (
    productId: string,
    variant: StockVariant,
    quantity: number,
    personalization?: Record<string, string>,
  ) => void;
  toast: string;
  notify: (message: string) => void;
  // Signed-in customers: the bag and wishlist are saved to the account.
  syncAccount: () => Promise<void>;
  signOut: () => void;
};
const StoreContext = createContext<StoreState | null>(null);

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}

// Cart, wishlist and toast state shared by every storefront page. It lives in
// the locale layout, so it persists across client-side navigation.
export function StoreProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const t = text[locale];
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState("");
  // "account": changes are saved to the signed-in customer's account.
  const [mode, setMode] = useState<"unknown" | "guest" | "account">("unknown");
  const bag = useRef({ cart, wishlist });
  useEffect(() => {
    bag.current = { cart, wishlist };
  }, [cart, wishlist]);
  const syncAccount = useCallback(async () => {
    const r = await fetch("/api/account/bag", {
      cache: "no-store",
      headers: { "X-Kent-Guest-Ok": "1" },
    }).catch(() => null);
    if (!r?.ok || r.status === 204) {
      setMode("guest");
      return;
    }
    const merged = mergeBags(bag.current, await r.json());
    setCart(merged.cart);
    setWishlist(merged.wishlist);
    setMode("account");
  }, []);
  const signOut = useCallback(() => {
    // The bag stays in the account, not on a possibly shared device.
    setMode("guest");
    setCart([]);
    setWishlist([]);
  }, []);
  useEffect(() => {
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        setCart(JSON.parse(localStorage.getItem("kent-cart") || "[]"));
        setWishlist(JSON.parse(localStorage.getItem("kent-wishlist") || "[]"));
      } catch {}
      setReady(true);
    });
  }, []);
  // Once the device bag is loaded, join it with the account (if signed in).
  useEffect(() => {
    if (ready && mode === "unknown") queueMicrotask(() => void syncAccount());
  }, [ready, mode, syncAccount]);
  // Every change of a signed-in customer's bag is saved (debounced).
  useEffect(() => {
    if (mode !== "account") return;
    const id = setTimeout(async () => {
      const r = await fetch("/api/account/bag", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart, wishlist }),
      }).catch(() => null);
      if (r?.status === 401) setMode("guest");
      else if (r && !r.ok)
        setToast(
          locale === "ar"
            ? "تعذر حفظ الحقيبة في حسابك."
            : "The bag could not be saved to your account.",
        );
    }, 600);
    return () => clearTimeout(id);
  }, [cart, wishlist, mode, locale]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("kent-cart", JSON.stringify(cart));
        localStorage.setItem("kent-wishlist", JSON.stringify(wishlist));
      } catch {
        queueMicrotask(() =>
          setToast(
            locale === "ar"
              ? "تعذر الحفظ في المتصفح. قد تكون مساحة التخزين ممتلئة."
              : "Browser storage could not be updated. Storage may be full.",
          ),
        );
      }
    }
  }, [cart, wishlist, ready, locale]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  const toggleWish = useCallback(
    (id: string) => {
      setWishlist((w) =>
        w.includes(id) ? w.filter((x) => x !== id) : [...w, id],
      );
      setToast(t.saved);
    },
    [t],
  );
  const add = useCallback(
    (
      productId: string,
      v: StockVariant,
      quantity: number,
      personalization: Record<string, string> = {},
    ) => {
      if (!available(v)) return;
      const key = JSON.stringify([
        productId,
        v.id,
        Object.entries(personalization).sort(),
      ]);
      setCart((lines) => {
        const old = lines.find((l) => l.key === key);
        const next = Math.min(maxQuantity(v), (old?.quantity || 0) + quantity);
        return old
          ? lines.map((l) => (l.key === key ? { ...l, quantity: next } : l))
          : [
              ...lines,
              {
                key,
                productId,
                variantId: v.id,
                quantity: next,
                personalization,
              },
            ];
      });
      setToast(t.added);
    },
    [t],
  );
  const value = useMemo(
    () => ({
      locale,
      ready,
      accountReady: mode === "account",
      cart,
      setCart,
      wishlist,
      toggleWish,
      add,
      toast,
      notify: setToast,
      syncAccount,
      signOut,
    }),
    [
      locale,
      ready,
      mode,
      cart,
      wishlist,
      toggleWish,
      add,
      toast,
      syncAccount,
      signOut,
    ],
  );
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}
