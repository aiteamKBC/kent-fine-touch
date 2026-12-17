import { useEffect, useMemo, useState } from "react";
import {
  Download,
  History,
  Package,
  Receipt,
  Search,
  Users,
} from "lucide-react";
import { categoryLabels, localized, money, type Locale } from "@/lib/model";
import { statusLabels } from "./store/account";
import styles from "./admin-history.module.css";

type Tab = "transactions" | "customers" | "products";
type Summary = {
  orders: number;
  units: number;
  revenue: number;
  customers: number;
  averageOrder: number;
  excludedOrders: number;
};
type Bilingual = { ar: string; en: string };
type Transaction = {
  placedAt: string;
  order: number;
  status: string;
  counted: boolean;
  customer: string;
  phone: string;
  title: Bilingual;
  options: string[];
  quantity: number;
  unitPrice: number;
  customizationCharge: number;
  lineTotal: number;
  personalized: boolean;
};
type CustomerRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  orders: number;
  units: number;
  spent: number;
  firstOrderAt: string;
  lastOrderAt: string;
  active: boolean;
  repeat: boolean;
  products: { productId: string | null; title: Bilingual; units: number }[];
};
type ProductRow = {
  productId: string;
  title: Bilingual;
  category: keyof typeof categoryLabels;
  status: string;
  units: number;
  orders: number;
  customers: number;
  revenue: number;
  lastSoldAt: string | null;
  stock: number | null;
  stockCoverDays: number | null;
};
type Result<T> = {
  summary: Summary;
  total: number;
  rows: T[];
  periodDays?: number | null;
};

const presets = [
  ["7", "آخر 7 أيام", "Last 7 days"],
  ["30", "آخر 30 يومًا", "Last 30 days"],
  ["90", "آخر 3 أشهر", "Last 3 months"],
  ["365", "آخر سنة", "Last year"],
  ["all", "كل الوقت", "All time"],
  ["custom", "فترة محددة", "Custom range"],
] as const;
const day = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const date = (value: string | null, locale: Locale) =>
  value
    ? new Date(value).toLocaleDateString(
        locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB",
      )
    : "—";
const count = (n: number, locale: Locale) =>
  n.toLocaleString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB");

export function AdminHistory({
  locale,
  canSeeCustomers,
}: {
  locale: Locale;
  canSeeCustomers: boolean;
}) {
  const ar = locale === "ar";
  const [tab, setTab] = useState<Tab>("products");
  const [preset, setPreset] = useState<string>("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [onlySold, setOnlySold] = useState(true);
  const [sort, setSort] = useState("");
  const [data, setData] = useState<Result<unknown> | null>(null);
  const [error, setError] = useState("");

  const range = useMemo(() => {
    if (preset === "all") return {};
    if (preset === "custom") return { from: custom.from, to: custom.to };
    const from = new Date();
    from.setDate(from.getDate() - Number(preset) + 1);
    return { from: day(from), to: day(new Date()) };
  }, [preset, custom]);
  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (range.from) p.set("from", range.from);
    if (range.to) p.set("to", range.to);
    if (tab === "transactions" && query.trim()) p.set("q", query.trim());
    if (tab === "products" && category) p.set("category", category);
    if (tab === "products" && onlySold) p.set("sold", "1");
    if (sort) p.set("sort", sort);
    return p.toString();
  }, [range, tab, query, category, onlySold, sort]);

  useEffect(() => {
    let cancelled = false;
    const id = setTimeout(
      async () => {
        const failed = ar ? "تعذر تحميل السجل." : "History could not be loaded.";
        try {
          const r = await fetch(`/api/admin/history/${tab}?${params}`, {
            cache: "no-store",
          });
          if (cancelled) return;
          if (!r.ok) {
            setError(failed);
            return;
          }
          const data = await r.json();
          if (cancelled) return;
          setError("");
          setData(data);
        } catch {
          // Offline or not JSON: say so instead of loading forever.
          if (!cancelled) setError(failed);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [tab, params, query, ar]);

  const tabs: [Tab, string, React.ReactNode][] = [
    [
      "products",
      ar ? "الأطقم والمنتجات" : "Products sold",
      <Package key="p" size={17} />,
    ],
    ...(canSeeCustomers
      ? [
          [
            "customers",
            ar ? "العملاء" : "Customers",
            <Users key="c" size={17} />,
          ] as [Tab, string, React.ReactNode],
        ]
      : []),
    [
      "transactions",
      ar ? "المعاملات" : "Transactions",
      <Receipt key="t" size={17} />,
    ],
  ];
  const s = data?.summary;
  return (
    <div className="admin-content">
      <div className={styles.head}>
        <div>
          <h1>
            <History size={26} aria-hidden="true" />
            {ar ? "سجل المبيعات" : "Sales history"}
          </h1>
          <p className="muted small">
            {ar
              ? "كل الأرقام محسوبة من الطلبات المسجلة فعلًا. الطلبات الملغاة والمرتجعة تظهر في المعاملات ولا تُحتسب."
              : "Every figure comes from recorded orders. Cancelled and returned orders appear in transactions but are not counted."}
          </p>
        </div>
        <a
          className="button secondary"
          href={`/api/admin/history/${tab}?${params}&format=csv`}
          download
        >
          <Download size={16} aria-hidden="true" />
          {ar ? "تصدير Excel" : "Export to Excel"}
        </a>
      </div>

      <div
        className={styles.period}
        role="group"
        aria-label={ar ? "الفترة" : "Period"}
      >
        {presets.map(([key, a, e]) => (
          <button
            key={key}
            aria-pressed={preset === key}
            className={preset === key ? styles.on : ""}
            onClick={() => setPreset(key)}
          >
            {ar ? a : e}
          </button>
        ))}
        {preset === "custom" && (
          <span className={styles.custom}>
            <label>
              {ar ? "من" : "From"}
              <input
                type="date"
                value={custom.from}
                onChange={(e) => setCustom({ ...custom, from: e.target.value })}
              />
            </label>
            <label>
              {ar ? "إلى" : "To"}
              <input
                type="date"
                value={custom.to}
                onChange={(e) => setCustom({ ...custom, to: e.target.value })}
              />
            </label>
          </span>
        )}
      </div>

      <dl className={styles.cards}>
        <div>
          <dt>{ar ? "الطلبات" : "Orders"}</dt>
          <dd>{s ? count(s.orders, locale) : "—"}</dd>
        </div>
        <div>
          <dt>{ar ? "القطع المباعة" : "Items sold"}</dt>
          <dd>{s ? count(s.units, locale) : "—"}</dd>
        </div>
        <div>
          <dt>{ar ? "إجمالي المبيعات" : "Sales"}</dt>
          <dd>{s ? money(s.revenue, locale) : "—"}</dd>
        </div>
        <div>
          <dt>{ar ? "العملاء المشترون" : "Buying customers"}</dt>
          <dd>{s ? count(s.customers, locale) : "—"}</dd>
        </div>
        <div>
          <dt>{ar ? "متوسط الطلب" : "Average order"}</dt>
          <dd>{s ? money(s.averageOrder, locale) : "—"}</dd>
        </div>
      </dl>
      {s && s.excludedOrders > 0 && (
        <p className="muted small">
          {ar
            ? `الطلبات الملغاة أو المرتجعة في هذه الفترة (غير محتسبة): ${s.excludedOrders}`
            : `${s.excludedOrders} cancelled or returned orders in this period are not counted.`}
        </p>
      )}

      <div className={styles.tabs} role="tablist">
        {tabs.map(([key, name, icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? styles.tabOn : ""}
            onClick={() => {
              setTab(key);
              setSort("");
              setData(null);
            }}
          >
            {icon}
            {name}
          </button>
        ))}
      </div>

      <div className={styles.tools}>
        {tab === "transactions" && (
          <div className={`search-field ${styles.search}`}>
            <Search size={18} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                ar
                  ? "ابحث باسم العميل أو المنتج أو رقم الطلب"
                  : "Search customer, product or order number"
              }
              aria-label={ar ? "بحث في المعاملات" : "Search transactions"}
            />
          </div>
        )}
        {tab === "products" && (
          <>
            <label>
              {ar ? "الفئة" : "Category"}
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">{ar ? "كل الفئات" : "All categories"}</option>
                {(["office-sets", "accessories", "crystal"] as const).map(
                  (c) => (
                    <option key={c} value={c}>
                      {categoryLabels[c][locale]}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={onlySold}
                onChange={(e) => setOnlySold(e.target.checked)}
              />
              {ar ? "المباع فقط" : "Sold only"}
            </label>
          </>
        )}
        {tab !== "transactions" && (
          <label>
            {ar ? "الترتيب" : "Sort by"}
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {tab === "products" ? (
                <>
                  <option value="">{ar ? "الأكثر قطعًا" : "Most items"}</option>
                  <option value="revenue">
                    {ar ? "الأعلى مبيعات" : "Highest sales"}
                  </option>
                  <option value="orders">
                    {ar ? "الأكثر طلبات" : "Most orders"}
                  </option>
                  <option value="customers">
                    {ar ? "الأكثر عملاء" : "Most customers"}
                  </option>
                </>
              ) : (
                <>
                  <option value="">
                    {ar ? "الأعلى مشتريات" : "Highest spend"}
                  </option>
                  <option value="orders">
                    {ar ? "الأكثر طلبات" : "Most orders"}
                  </option>
                  <option value="units">
                    {ar ? "الأكثر قطعًا" : "Most items"}
                  </option>
                  <option value="recent">
                    {ar ? "الأحدث شراءً" : "Most recent"}
                  </option>
                </>
              )}
            </select>
          </label>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {data && data.rows.length === 0 ? (
        <div className={styles.empty}>
          <History size={38} aria-hidden="true" />
          <p>
            {ar
              ? "لا توجد مبيعات مسجلة في هذه الفترة."
              : "No recorded sales in this period."}
          </p>
        </div>
      ) : data && tab === "products" ? (
        <ProductsTable
          locale={locale}
          rows={data.rows as ProductRow[]}
          days={data.periodDays ?? null}
        />
      ) : data && tab === "customers" ? (
        <CustomersTable locale={locale} rows={data.rows as CustomerRow[]} />
      ) : data && tab === "transactions" ? (
        <TransactionsTable
          locale={locale}
          rows={data.rows as Transaction[]}
          total={data.total}
        />
      ) : null}
    </div>
  );
}

function ProductsTable({
  locale,
  rows,
  days,
}: {
  locale: Locale;
  rows: ProductRow[];
  days: number | null;
}) {
  const ar = locale === "ar";
  const top = Math.max(1, ...rows.map((r) => r.units));
  return (
    <div className="table-container">
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{ar ? "المنتج" : "Product"}</th>
            <th>{ar ? "القطع المباعة" : "Items sold"}</th>
            <th>{ar ? "الطلبات" : "Orders"}</th>
            <th>{ar ? "العملاء" : "Customers"}</th>
            <th>{ar ? "المبيعات" : "Sales"}</th>
            <th>{ar ? "آخر بيع" : "Last sold"}</th>
            <th>{ar ? "المخزون" : "Stock"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.productId} className={r.units ? "" : styles.quiet}>
              <td>
                <strong>{localized(r.title, locale)}</strong>
                <span className="muted small">
                  {categoryLabels[r.category]?.[locale]}
                  {r.status !== "Active" &&
                    ` · ${r.status === "Hidden" ? (ar ? "مخفي" : "Hidden") : ar ? "محذوف" : "Deleted"}`}
                </span>
              </td>
              <td>
                <span className={styles.bar} aria-hidden="true">
                  <span style={{ width: `${(r.units / top) * 100}%` }} />
                </span>
                <strong>{count(r.units, locale)}</strong>
              </td>
              <td>{count(r.orders, locale)}</td>
              <td>{count(r.customers, locale)}</td>
              <td>{money(r.revenue, locale)}</td>
              <td>{date(r.lastSoldAt, locale)}</td>
              <td>
                {r.stock === null ? (
                  <span className="muted small">
                    {ar ? "غير متتبع" : "Not tracked"}
                  </span>
                ) : (
                  <>
                    <strong className={r.stock <= 0 ? styles.out : ""}>
                      {count(r.stock, locale)}
                    </strong>
                    {r.stockCoverDays !== null && (
                      <span
                        className={`small ${r.stockCoverDays <= 14 ? styles.low : "muted"}`}
                        title={
                          ar
                            ? `بمعدل البيع الفعلي في آخر ${Math.round(days ?? 0)} يوم`
                            : `At the actual selling rate of the last ${Math.round(days ?? 0)} days`
                        }
                      >
                        {ar
                          ? `يكفي ~${r.stockCoverDays} يوم`
                          : `~${r.stockCoverDays} days left`}
                      </span>
                    )}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CustomersTable({
  locale,
  rows,
}: {
  locale: Locale;
  rows: CustomerRow[];
}) {
  const ar = locale === "ar";
  return (
    <div className="table-container">
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{ar ? "العميل" : "Customer"}</th>
            <th>{ar ? "الطلبات" : "Orders"}</th>
            <th>{ar ? "القطع" : "Items"}</th>
            <th>{ar ? "المشتريات" : "Spent"}</th>
            <th>{ar ? "ما اشتراه" : "What they bought"}</th>
            <th>{ar ? "آخر طلب" : "Last order"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <strong>{r.name || r.email}</strong>
                <span className="muted small" dir="ltr">
                  {r.phone || r.email}
                </span>
                <span className={styles.badges}>
                  {r.active && (
                    <span className={styles.active}>
                      {ar ? "نشط" : "Active"}
                    </span>
                  )}
                  {r.repeat && (
                    <span className={styles.repeat}>
                      {ar ? "عميل متكرر" : "Repeat"}
                    </span>
                  )}
                </span>
              </td>
              <td>{count(r.orders, locale)}</td>
              <td>{count(r.units, locale)}</td>
              <td>{money(r.spent, locale)}</td>
              <td>
                <span className={styles.chips}>
                  {r.products.map((p, i) => (
                    <span key={i}>
                      {localized(p.title, locale)} × {p.units}
                    </span>
                  ))}
                </span>
              </td>
              <td>{date(r.lastOrderAt, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TransactionsTable({
  locale,
  rows,
  total,
}: {
  locale: Locale;
  rows: Transaction[];
  total: number;
}) {
  const ar = locale === "ar";
  return (
    <>
      <div className="table-container">
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{ar ? "التاريخ" : "Date"}</th>
              <th>{ar ? "الطلب" : "Order"}</th>
              <th>{ar ? "العميل" : "Customer"}</th>
              <th>{ar ? "المنتج" : "Product"}</th>
              <th>{ar ? "الكمية" : "Qty"}</th>
              <th>{ar ? "الإجمالي" : "Total"}</th>
              <th>{ar ? "الحالة" : "Status"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={r.counted ? "" : styles.void}>
                <td>{date(r.placedAt, locale)}</td>
                <td>#{r.order}</td>
                <td>
                  <strong>{r.customer || "—"}</strong>
                  <span className="muted small" dir="ltr">
                    {r.phone}
                  </span>
                </td>
                <td>
                  <strong>{localized(r.title, locale)}</strong>
                  {(r.options.length > 0 || r.personalized) && (
                    <span className="muted small">
                      {[
                        ...r.options,
                        ...(r.personalized
                          ? [ar ? "مخصص" : "Personalized"]
                          : []),
                      ].join(" · ")}
                    </span>
                  )}
                </td>
                <td>{count(r.quantity, locale)}</td>
                <td>{money(r.lineTotal, locale)}</td>
                <td>
                  <span className={styles.status}>
                    {statusLabels[r.status]?.[ar ? 0 : 1] ?? r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > rows.length && (
        <p className="muted small">
          {ar
            ? `يظهر أحدث ${rows.length} من ${total} سطرًا. استخدم «تصدير Excel» للحصول على الكل.`
            : `Showing the latest ${rows.length} of ${total} lines. Use “Export to Excel” for all of them.`}
        </p>
      )}
    </>
  );
}
