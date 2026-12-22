import { useEffect, useState, type ReactNode } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Package,
  ShoppingBag,
  ShoppingCart,
  Star,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { localized, money, type AdminProduct, type Locale } from "@/lib/model";
import { mainImage, thumbnailUrl } from "@/lib/media/images";
import { Status, useLiveRefresh } from "./admin-orders";
import styles from "./admin-home.module.css";
import { arabicCount } from "@/lib/localization/counts";

// Admin › Home: the store at a glance. Every figure comes from recorded orders
// (cancelled and returned orders are not counted, as in Sales history) and
// from the catalog; nothing is estimated.
type Summary = { orders: number; revenue: number };
type SoldRow = {
  productId: string;
  title: { ar: string; en: string };
  units: number;
  orders: number;
};
type RecentOrder = {
  number: number;
  status: string;
  cancelledBy?: string | null;
  total: number;
  placedAt: string;
  contact: { name?: string };
};
type Data = {
  pending: number;
  recent: RecentOrder[];
  today: Summary;
  month: Summary;
  best: SoldRow[];
};

export const lowStockLimit = 5;
const day = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// A stack of coins, drawn like the other line icons (24px, 2px stroke).
function CoinStack({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="9" cy="5" rx="5.5" ry="2.2" />
      <path d="M3.5 5v3c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2V5" />
      <path d="M3.5 8v3c0 1.2 2.5 2.2 5.5 2.2" />
      <path d="M3.5 11v3c0 1.2 2.5 2.2 5.5 2.2" />
      <ellipse cx="15.5" cy="12.6" rx="5.5" ry="2.2" />
      <path d="M10 12.6v3c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2v-3" />
      <path d="M10 15.6v3c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2v-3" />
    </svg>
  );
}

// One figure card: label and icon on top, the figure, then a short detail
// and the card's arrow. Counts use the display serif; amounts stay in Tajawal.
function Metric({
  icon,
  label,
  value,
  detail,
  chevron: Chevron,
  count = false,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  detail: ReactNode;
  chevron: LucideIcon;
  count?: boolean;
}) {
  return (
    <>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricIcon}>{icon}</span>
      <strong
        className={`${styles.metricValue} ${count ? styles.metricCount : ""}`}
      >
        {value}
      </strong>
      <small className={styles.metricDetail}>{detail}</small>
      <span className={styles.metricArrow}>
        <Chevron size={15} aria-hidden="true" />
      </span>
    </>
  );
}

function PanelHeading({
  icon: Icon,
  children,
  action,
}: {
  icon: LucideIcon;
  children: string;
  action?: ReactNode;
}) {
  return (
    <header className={styles.panelHead}>
      <h2>
        <Icon size={24} aria-hidden="true" />
        {children}
      </h2>
      {action}
    </header>
  );
}

function ProductThumbnail({ product }: { product?: AdminProduct }) {
  const image = product && mainImage(product.images);
  return (
    <span className={styles.thumbnail}>
      {image ? (
        <img
          src={thumbnailUrl(image.url, product.previews)}
          alt=""
          loading="lazy"
        />
      ) : (
        <Package size={18} aria-hidden="true" />
      )}
    </span>
  );
}

export function lowStockProducts(products: AdminProduct[]) {
  return products
    .filter((p) => p.status === "Active" && !p.deletedAt)
    .map((p) => {
      const tracked = p.variants.filter((v) => v.tracker);
      return {
        product: p,
        tracked: tracked.length > 0,
        stock: tracked.reduce((n, v) => n + v.inventory, 0),
      };
    })
    .filter((row) => row.tracked && row.stock < lowStockLimit)
    .sort((a, b) => a.stock - b.stock);
}

export function AdminHome({
  locale,
  name,
  products,
  go,
  edit,
  openLowStock,
}: {
  locale: Locale;
  name: string | null;
  products: AdminProduct[];
  go: (section: string, options?: { status?: string; open?: number }) => void;
  edit: (product: AdminProduct) => void;
  openLowStock?: () => void;
}) {
  const ar = locale === "ar";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  // Bumped by the live refresh so the figures reload on their own.
  const [tick, setTick] = useState(0);
  useLiveRefresh(() => setTick((t) => t + 1), 10000);
  useEffect(() => {
    let cancelled = false;
    const now = new Date();
    const today = day(now);
    const first = day(new Date(now.getFullYear(), now.getMonth(), 1));
    const get = (url: string) =>
      fetch(url, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      });
    Promise.all([
      get("/api/admin/orders"),
      get(`/api/admin/history/products?from=${today}&to=${today}&sold=1`),
      get(`/api/admin/history/products?from=${first}&to=${today}&sold=1`),
    ])
      .then(([orders, todayData, monthData]) => {
        if (cancelled) return;
        setError(false);
        setData({
          pending: orders.statusCounts?.pending ?? 0,
          recent: orders.orders.slice(0, 5),
          today: todayData.summary,
          month: monthData.summary,
          best: monthData.rows.slice(0, 5),
        });
      })
      // A failed background reload keeps the figures already shown.
      .catch(() => !cancelled && tick === 0 && setError(true));
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const low = lowStockProducts(products);
  const productById = new Map(products.map((product) => [product.id, product]));
  // Panel links point forward like the approved design; the "open orders"
  // detail follows the reading direction.
  const Forward = ar ? ArrowLeft : ArrowRight;
  const Chevron = ar ? ChevronLeft : ChevronRight;
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Africa/Cairo",
    }).format(now),
  );
  const greeting = ar
    ? hour < 12
      ? "صباح الخير"
      : "مساء الخير"
    : hour < 12
      ? "Good morning"
      : hour < 18
        ? "Good afternoon"
        : "Good evening";
  const today = now.toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Cairo",
  });
  const orderCount = (n: number) =>
    ar
      ? arabicCount(n, "order")
      : `${n} order${n === 1 ? "" : "s"}`;
  const when = (value: string) =>
    new Date(value).toLocaleString(ar ? "ar-EG-u-nu-latn" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });

  return (
    <div className={styles.dashboard} data-brand-watermarks="admin-dashboard">
      <div aria-hidden="true" className={styles.ribbon} />
      <header className={styles.head}>
        <p className={styles.welcome}>
          {ar ? "مرحبًا بك في لوحة التحكم" : "Welcome to your dashboard"}
        </p>
        <h1>
          {greeting}
          {name && (
            <>
              {ar ? " " : ", "}
              <bdi className={styles.name}>{name}</bdi>
            </>
          )}
        </h1>
        <p className={styles.date}>{today}</p>
      </header>
      {error && (
        <div className="notice">
          {ar
            ? "تعذر تحميل بيانات الطلبات والمبيعات."
            : "Orders and sales could not be loaded."}
        </div>
      )}

      <div className={styles.cards} data-testid="admin-home-metrics">
        <button
          type="button"
          className={`${styles.card} ${data?.pending ? styles.alert : ""}`}
          onClick={() => go("orders", { status: "pending" })}
        >
          <Metric
            icon={<ShoppingCart size={25} aria-hidden="true" />}
            label={ar ? "طلبات بانتظار المراجعة" : "Orders awaiting review"}
            value={data ? data.pending : "—"}
            count
            detail={
              <span className={styles.metricAction}>
                {ar ? "افتح الطلبات" : "Open orders"}
                <Forward size={15} aria-hidden="true" />
              </span>
            }
            chevron={Chevron}
          />
        </button>
        <button
          type="button"
          className={styles.card}
          onClick={() => go("history")}
        >
          <Metric
            icon={<CoinStack size={25} />}
            label={ar ? "مبيعات اليوم" : "Sales today"}
            value={data ? money(data.today.revenue, locale) : "—"}
            detail={data ? orderCount(data.today.orders) : ""}
            chevron={Chevron}
          />
        </button>
        <button
          type="button"
          className={styles.card}
          onClick={() => go("history")}
        >
          <Metric
            icon={<CalendarDays size={25} aria-hidden="true" />}
            label={ar ? "مبيعات هذا الشهر" : "Sales this month"}
            value={data ? money(data.month.revenue, locale) : "—"}
            detail={data ? orderCount(data.month.orders) : ""}
            chevron={Chevron}
          />
        </button>
        <button
          type="button"
          onClick={openLowStock}
          disabled={!openLowStock}
          className={`${styles.card} ${low.length ? styles.warn : ""}`}
        >
          <Metric
            icon={<Package size={25} aria-hidden="true" />}
            label={ar ? "منتجات تحتاج اهتمامًا" : "Products needing attention"}
            value={low.length}
            count
            detail={
              ar
                ? `أقل من ${lowStockLimit} قطع`
                : `Fewer than ${lowStockLimit} left`
            }
            chevron={Chevron}
          />
        </button>
      </div>

      <section className={styles.panel}>
        <PanelHeading
          icon={ShoppingBag}
          action={
            <button
              type="button"
              className={styles.panelLink}
              onClick={() => go("orders")}
            >
              {ar ? "عرض الكل" : "View all"}{" "}
              <Forward size={19} aria-hidden="true" />
            </button>
          }
        >
          {ar ? "آخر الطلبات" : "Latest orders"}
        </PanelHeading>
        {!data ? (
          !error && (
            <AdminSkeleton kind="rows" label={ar ? "جارٍ التحميل…" : "Loading…"} />
          )
        ) : data.recent.length === 0 ? (
          <p className={styles.empty}>
            {ar ? "لا توجد طلبات بعد." : "No orders yet."}
          </p>
        ) : (
          <ul className={styles.orders}>
            {data.recent.map((o) => (
              <li key={o.number}>
                <button
                  type="button"
                  onClick={() => go("orders", { open: o.number })}
                >
                  <b className={styles.orderNumber}>
                    <bdi>#{o.number}</bdi>
                  </b>
                  <span className={styles.customer}>
                    {o.contact?.name || "—"}
                  </span>
                  <span className={styles.amount}>
                    {money(o.total, locale)}
                  </span>
                  <span className={styles.orderStatus} data-status={o.status}>
                    <Status
                      status={o.status}
                      cancelledBy={o.cancelledBy}
                      locale={locale}
                    />
                  </span>
                  <time className={styles.orderTime} dateTime={o.placedAt}>
                    <Clock size={14} aria-hidden="true" />
                    {when(o.placedAt)}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={styles.split}>
        <div aria-hidden="true" className={styles.gift} />
        <section className={styles.panel}>
          <PanelHeading icon={Star}>
            {ar ? "الأكثر مبيعًا هذا الشهر" : "Best sellers this month"}
          </PanelHeading>
          {!data ? (
            !error && (
              <AdminSkeleton kind="rows" label={ar ? "جارٍ التحميل…" : "Loading…"} />
            )
          ) : data.best.length === 0 ? (
            <p className={styles.empty}>
              {ar
                ? "لا توجد مبيعات هذا الشهر بعد."
                : "No sales this month yet."}
            </p>
          ) : (
            <ol className={styles.list}>
              {data.best.map((row, index) => (
                <li className={styles.bestRow} key={row.productId}>
                  <span className={styles.rank} aria-hidden="true">
                    {index + 1}
                  </span>
                  <ProductThumbnail product={productById.get(row.productId)} />
                  <span className={styles.title}>
                    {localized(row.title, locale)}
                  </span>
                  <span className={styles.units}>{orderCount(row.orders)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={styles.panel} id="low-stock">
          <PanelHeading
            icon={Package}
            action={
              <button
                type="button"
                className={styles.panelLink}
                onClick={() => go("products")}
              >
                {ar ? "عرض سجل المنتجات" : "View products"}{" "}
                <Forward size={19} aria-hidden="true" />
              </button>
            }
          >
            {ar ? "مخزون منخفض أو نافد" : "Low or out of stock"}
          </PanelHeading>
          {low.length === 0 ? (
            <p className={styles.empty}>
              {ar
                ? "كل المنتجات النشطة مخزونها كافٍ."
                : "Every active product has enough stock."}
            </p>
          ) : (
            <ul className={styles.list}>
              {low.slice(0, 8).map(({ product, stock }) => {
                const out = stock <= 0;
                const Icon = out ? Ban : TriangleAlert;
                return (
                  <li key={product.id}>
                    <button
                      className={styles.stockRow}
                      type="button"
                      onClick={() => edit(product)}
                    >
                      <ProductThumbnail product={product} />
                      <span className={styles.title}>
                        {localized(product.title, locale)}
                      </span>
                      <span className={styles.units}>
                        {ar ? arabicCount(stock, "piece") : `${stock} in stock`}
                      </span>
                      <span
                        className={`${styles.stock} ${out ? styles.out : ""}`}
                      >
                        <Icon size={15} aria-hidden="true" />
                        {out
                          ? ar
                            ? "نفد المخزون"
                            : "Out of stock"
                          : ar
                            ? "مخزون منخفض"
                            : "Low stock"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {low.length > 8 && (
            <p className="muted small">
              {ar
                ? `منتجات أخرى: ${low.length - 8}`
                : `And ${low.length - 8} more.`}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
