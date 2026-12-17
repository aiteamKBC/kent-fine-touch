import { FittedPhoto } from "./card-photo";
import Link from "@/lib/navigation";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import {
  available,
  localized,
  maxQuantity,
  money,
  type CardProduct,
  type Locale,
} from "@/lib/model";
import { Empty } from "./empty";
import { useStore } from "./store-context";
import { text } from "./text";
import { useCatalogItems } from "./use-catalog-items";

// Shopping bag. Product data is requested only for the products in the bag.
export function CartPage({ locale }: { locale: Locale }) {
  const t = text[locale];
  const base = `/${locale}`;
  const { cart, setCart, ready } = useStore();
  const { loaded, products } = useCatalogItems(
    cart.map((l) => l.productId),
    ready,
  );
  const byId = new Map(products.map((p) => [p.id, p]));
  const name = (p: CardProduct) => localized(p.title, locale);
  const total = cart.reduce((sum, l) => {
    const p = byId.get(l.productId);
    const v = p?.variants.find((v) => v.id === l.variantId);
    return (
      sum +
      (p && v
        ? (v.price +
            (Object.values(l.personalization).some(Boolean)
              ? p.customizationCharge
              : 0)) *
          l.quantity
        : 0)
    );
  }, 0);
  const validCart =
    cart.length > 0 &&
    cart.every((l) => {
      const v = byId
        .get(l.productId)
        ?.variants.find((v) => v.id === l.variantId);
      return !!v && available(v) && l.quantity <= maxQuantity(v);
    });
  return (
    <section className="container cart-page">
      <h1>{t.cart}</h1>
      {ready && loaded && cart.length ? (
        <div className="cart-layout">
          <div className="cart-items">
            {cart.map((line) => {
              const p = byId.get(line.productId);
              const v = p?.variants.find((v) => v.id === line.variantId);
              return (
                <article className="cart-line" key={line.key}>
                  {p?.image && <FittedPhoto src={p.image.url} alt={name(p)} />}
                  <div>
                    <h3>
                      {p ? (
                        <Link href={`${base}/product/${p.handle}`}>
                          {name(p)}
                        </Link>
                      ) : locale === "ar" ? (
                        "المنتج لم يعد متاحًا"
                      ) : (
                        "Product no longer available"
                      )}
                    </h3>
                    <p>
                      {v?.options
                        .filter((o) => o.value !== "Default Title")
                        .map((o) => `${o.name}: ${o.value}`)
                        .join(" · ")}
                    </p>
                    {Object.entries(line.personalization)
                      .filter(([, v]) => v)
                      .map(([k, value]) => (
                        <p className="personalization-value" key={k}>
                          {k === "logo" ? t.logo : value}
                        </p>
                      ))}
                    {v && (
                      <p>
                        {money(
                          v.price +
                            (Object.values(line.personalization).some(Boolean)
                              ? p!.customizationCharge
                              : 0),
                          locale,
                        )}
                      </p>
                    )}
                    {(!v ||
                      !available(v) ||
                      line.quantity > maxQuantity(v)) && (
                      <p className="error">{t.review}</p>
                    )}
                    <div className="cart-line-actions">
                      <div className="quantity-control">
                        <button
                          aria-label={`${locale === "ar" ? "تقليل الكمية" : "Decrease quantity"}: ${p ? name(p) : ""}`}
                          onClick={() =>
                            setCart(
                              cart.map((l) =>
                                l.key === line.key
                                  ? {
                                      ...l,
                                      quantity: Math.max(1, l.quantity - 1),
                                    }
                                  : l,
                              ),
                            )
                          }
                        >
                          <Minus size={15} />
                        </button>
                        <span>{line.quantity}</span>
                        <button
                          aria-label={`${locale === "ar" ? "زيادة الكمية" : "Increase quantity"}: ${p ? name(p) : ""}`}
                          disabled={!v || line.quantity >= maxQuantity(v)}
                          onClick={() =>
                            setCart(
                              cart.map((l) =>
                                l.key === line.key
                                  ? { ...l, quantity: l.quantity + 1 }
                                  : l,
                              ),
                            )
                          }
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                      <button
                        className="icon-button"
                        aria-label={t.remove}
                        onClick={() =>
                          setCart(cart.filter((l) => l.key !== line.key))
                        }
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <aside className="summary">
            <h2>{locale === "ar" ? "ملخص الحقيبة" : "Bag summary"}</h2>
            <div>
              <span>{t.total}</span>
              <strong>{money(total, locale)}</strong>
            </div>
            {validCart ? (
              <Link className="button" href={`${base}/checkout`}>
                {t.checkout}
              </Link>
            ) : (
              // Not a link while the bag cannot be checked out, so neither a
              // click nor the keyboard jumps anywhere.
              <span className="button disabled" aria-disabled="true">
                {t.checkout}
              </span>
            )}
          </aside>
        </div>
      ) : ready && loaded ? (
        <Empty
          icon={<ShoppingBag size={44} />}
          title={t.empty}
          href={`${base}/products`}
          label={t.continue}
        />
      ) : null}
    </section>
  );
}
