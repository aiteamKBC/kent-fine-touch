import { useCallback, useEffect, useRef, useState } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  ArrowLeft,
  Banknote,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  History,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  PenLine,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  KeyRound,
  Truck,
  Repeat2,
  Undo2,
  User,
  UserCheck,
  Users,
  UserRound,
  X,
  UserRoundX,
} from "lucide-react";
import { localized, money, type Locale } from "@/lib/model";
import { paymentLabels, statusLabels, type Order } from "./store/account";
import styles from "./admin-orders.module.css";
import { arabicCount } from "@/lib/localization/counts";
import { useModalFocus } from "@/lib/modal-focus";

type StaffOrder = Omit<Order, "selfService"> & {
  // Hidden from the active list (delivered or returned orders only).
  archived?: boolean;
  contact: { name?: string; email?: string; phone?: string; guest?: boolean };
  customerId: string | null;
  source: string;
  events: {
    kind: string;
    before: string;
    after: string;
    note: string;
    actor: string;
    role: string;
    at: string;
  }[];
  payments: {
    kind: string;
    status: string;
    method: string;
    amount: number;
    reference: string;
    at: string;
  }[];
};
type CustomerRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  orders: number;
  units: number;
  spent: number;
  lastOrderAt: string | null;
  createdAt: string;
  hasAccount: boolean;
  source: string;
  location?: { city: string; governorate: string } | null;
};

const next: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
};
// The list's quick action moves an order forward only; cancelling and
// returns stay in the order window.
const forward: Record<string, string> = {
  pending: "confirmed",
  confirmed: "preparing",
  preparing: "shipped",
  shipped: "delivered",
};
const actionLabels: Record<string, [string, string]> = {
  confirmed: ["تأكيد الطلب", "Confirm order"],
  preparing: ["بدء التجهيز", "Start preparing"],
  shipped: ["تم الشحن", "Mark shipped"],
  delivered: ["تم التسليم", "Mark delivered"],
  cancelled: ["إلغاء الطلب", "Cancel order"],
  returned: ["تسجيل مرتجع", "Record return"],
};
const eventLabels: Record<string, [string, string]> = {
  placed: ["تم استلام الطلب", "Order placed"],
  payment: ["تم تسجيل الدفع", "Payment recorded"],
  paymob_paid: ["تم تأكيد الدفع عبر Paymob", "Payment confirmed by Paymob"],
  delivery_edited: ["العميل عدّل بيانات التوصيل", "Customer edited delivery"],
  items_edited: ["العميل عدّل المنتجات", "Customer edited products"],
  staff_deleted: ["حُذف من قائمة الطلبات", "Deleted from the order list"],
  staff_archived: ["نُقل إلى المؤرشفة", "Moved to the archive"],
  staff_restored: ["أُعيد إلى قائمة الطلبات", "Back in the orders list"],
};
const L = (
  map: Record<string, [string, string]>,
  key: string,
  locale: Locale,
) => map[key]?.[locale === "ar" ? 0 : 1] ?? key;
const date = (value: string | null, locale: Locale, time = false) =>
  value
    ? new Date(value)[time ? "toLocaleString" : "toLocaleDateString"](
        locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB",
      )
    : "—";
// "Today · 11:42 AM", otherwise "10 December · 2:52 PM".
const when = (value: string | null, locale: Locale, withYear = false) => {
  if (!value) return "—";
  const at = new Date(value);
  const tag = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const time = at.toLocaleTimeString(tag, {
    hour: "numeric",
    minute: "2-digit",
  });
  const today = new Date().toDateString() === at.toDateString();
  const day = today
    ? locale === "ar"
      ? "اليوم"
      : "Today"
    : at.toLocaleDateString(tag, {
        day: "numeric",
        month: "long",
        ...(withYear || at.getFullYear() !== new Date().getFullYear()
          ? { year: "numeric" as const }
          : {}),
      });
  return `${day} · ${time}`;
};
const fullName = (c: { firstName: string; lastName: string }) =>
  `${c.firstName} ${c.lastName}`.trim();

// A cancelled order says who cancelled it: the customer or the store.
const cancelledLabels: Record<string, [string, string]> = {
  customer: ["ملغي بواسطة العميل", "Cancelled by customer"],
  store: ["ملغي بواسطة المتجر", "Cancelled by store"],
};

export function Status({
  status,
  cancelledBy,
  locale,
}: {
  status: string;
  cancelledBy?: string | null;
  locale: Locale;
}) {
  const label =
    status === "cancelled" && cancelledBy && cancelledLabels[cancelledBy]
      ? L(cancelledLabels, cancelledBy, locale)
      : L(statusLabels, status, locale);
  return (
    <span className={`${styles.status} ${styles[`s_${status}`] || ""}`}>
      {label}
    </span>
  );
}

// ---------- Live data ----------
// Reloads every few seconds while the page is visible, and right away when
// the staff member comes back to the tab, so changes appear without a reload.
export function useLiveRefresh(reload: () => void, every = 5000) {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") latest.current();
    };
    const timer = setInterval(tick, every);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [every]);
}

// ---------- New-order alerts ----------
// Checks the pending-order count every 10 seconds, also while the tab is in
// the background (browsers may slow that down), and at once when the tab
// becomes visible again. A higher latest order number than last seen means a
// new order arrived: `onNew` is called with `lead` true in only one of the
// staff member's open tabs, so the sound and the system notification come
// once. The browser tab title shows the count.
const ALERTED_KEY = "kft-order-alerted";
function leadAlert(number: number) {
  try {
    if (Number(localStorage.getItem(ALERTED_KEY) || 0) >= number) return false;
    localStorage.setItem(ALERTED_KEY, String(number));
  } catch {}
  return true;
}
export function useOrderAlerts(
  enabled: boolean,
  onNew: (number: number, lead: boolean) => void,
) {
  const [state, setState] = useState({ pending: 0, latest: 0 });
  const seen = useRef<number | null>(null);
  const notify = useRef(onNew);
  useEffect(() => {
    notify.current = onNew;
  });
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const check = async () => {
      const r = await fetch("/api/admin/orders/summary", {
        cache: "no-store",
      }).catch(() => null);
      if (!r?.ok || stopped) return;
      const data: { pending: number; latestNumber: number | null } =
        await r.json();
      const latest = data.latestNumber ?? 0;
      if (seen.current !== null && latest > seen.current)
        notify.current(latest, leadAlert(latest));
      else if (seen.current === null) leadAlert(latest);
      seen.current = latest;
      setState({ pending: data.pending, latest });
    };
    const visible = () => {
      if (document.visibilityState === "visible") check();
    };
    check();
    const timer = setInterval(check, 10000);
    document.addEventListener("visibilitychange", visible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [enabled]);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = state.pending ? `(${state.pending}) ${base}` : base;
  }, [state.pending]);
  return state;
}

// ---------- Orders ----------
export function AdminOrders({
  locale,
  canWrite,
  canPay,
  canDelete = false,
  canReadCustomers = false,
  refreshKey = "",
  initialStatus = "",
  openNumber,
  openProduct,
  productPhoto,
}: {
  locale: Locale;
  canWrite: boolean;
  canPay: boolean;
  // Super Admin only: deleting cancels the order before it ships.
  canDelete?: boolean;
  // The Customers section: without it, no customer totals or customer window.
  canReadCustomers?: boolean;
  // Changes when a new order arrives, so the list reloads by itself.
  refreshKey?: string;
  // From the dashboard home: a status filter to start with, or an order to open.
  initialStatus?: string;
  openNumber?: number;
  // Opens the product editor; returns false when the product no longer exists.
  openProduct?: (productId: string) => boolean;
  // The product's main photo, for the list's thumbnails.
  productPhoto?: (productId: string) => string | null;
}) {
  const ar = locale === "ar";
  const [status, setStatus] = useState(initialStatus);
  // The order moving to its next step from the list.
  const [advancing, setAdvancing] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{
    orders: StaffOrder[];
    total: number;
    statusCounts: Record<string, number>;
    archivedCount?: number;
  } | null>(null);
  // Archive or restore: the number in progress, then a short confirmation.
  const [archiving, setArchiving] = useState<number | null>(null);
  const [archiveNote, setArchiveNote] = useState<{
    number: number;
    archived: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<StaffOrder | null>(null);
  const [deleteNumber, setDeleteNumber] = useState<number | null>(null);
  const [deletedNumber, setDeletedNumber] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const loadSequence = useRef(0);
  const opened = useRef(false);
  // Customer card shown when a customer's name is clicked in the list.
  const [card, setCard] = useState<{
    order: StaffOrder;
    top: number;
    side: number;
  } | null>(null);
  const closeCard = useCallback(() => setCard(null), []);
  // The customer window opened from the card ("View customer").
  const [customer, setCustomer] = useState<string | null>(null);
  const closeCustomer = useCallback(() => setCustomer(null), []);

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    const params = new URLSearchParams();
    if (status === "archived") params.set("archived", "1");
    else if (status) params.set("status", status);
    if (query.trim()) params.set("q", query.trim());
    const r = await fetch(`/api/admin/orders?${params}`, {
      cache: "no-store",
    }).catch(() => null);
    const loaded = r?.ok ? await r.json().catch(() => null) : null;
    if (sequence !== loadSequence.current) return;
    if (!loaded) {
      setError(ar ? "تعذر تحميل الطلبات." : "Orders could not be loaded.");
      return;
    }
    setError("");
    setData(loaded);
    // An open order follows its newer version (e.g. the customer cancelled it).
    setOpen((current) => {
      if (!current) return current;
      const fresh = (loaded.orders as StaffOrder[]).find(
        (o) => o.number === current.number,
      );
      return fresh && fresh.version > current.version ? fresh : current;
    });
    // Opened from Home: show that order once, after the first load.
    if (openNumber && !opened.current) {
      opened.current = true;
      const order = loaded.orders.find(
        (o: StaffOrder) => o.number === openNumber,
      );
      if (order) setOpen(order);
      else {
        // Payments may open an order that's older than this page of results,
        // or one that's still waiting for a card payment.
        const r = await fetch(`/api/admin/orders/${openNumber}`, { cache: "no-store" }).catch(() => null);
        if (r?.ok && sequence === loadSequence.current) {
          const detail = await r.json().catch(() => null);
          if (detail?.order && sequence === loadSequence.current) setOpen(detail.order);
        }
      }
    }
  }, [status, query, ar, openNumber]);
  useEffect(() => {
    const id = setTimeout(load, query ? 250 : 0);
    return () => clearTimeout(id);
  }, [load, query, refreshKey]);
  useLiveRefresh(load);
  useEffect(() => {
    if (deletedNumber === null) return;
    const timer = window.setTimeout(() => setDeletedNumber(null), 2000);
    return () => window.clearTimeout(timer);
  }, [deletedNumber]);
  useEffect(() => {
    if (archiveNote === null) return;
    const timer = window.setTimeout(() => setArchiveNote(null), 2500);
    return () => window.clearTimeout(timer);
  }, [archiveNote]);

  // Hides a delivered or returned order from the list, or brings it back.
  // Sales, stock and the customer's view do not change.
  async function setArchived(order: StaffOrder, archived: boolean) {
    setArchiving(order.number);
    setArchiveNote(null);
    const response = await fetch(`/api/admin/orders/${order.number}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "archive", archive: archived }),
    }).catch(() => null);
    setArchiving(null);
    if (!response?.ok) {
      setError(
        ar
          ? "تعذر تحديث الطلب. حاول مرة أخرى."
          : "The order could not be updated. Try again.",
      );
      return;
    }
    setError("");
    setArchiveNote({ number: order.number, archived });
    setData((current) =>
      current
        ? {
            ...current,
            orders: current.orders.filter((o) => o.number !== order.number),
            total: current.total - 1,
          }
        : current,
    );
    load();
  }

  // The list's quick action: the order's next step, as in its window.
  async function advance(order: StaffOrder, step: string) {
    setAdvancing(order.number);
    const response = await fetch(`/api/admin/orders/${order.number}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "status",
        status: step,
        version: order.version,
      }),
    }).catch(() => null);
    const body = response ? await response.json().catch(() => ({})) : {};
    setAdvancing(null);
    if (!response?.ok) {
      setError(
        body.code === "order_changed"
          ? ar
            ? `تغيّرت بيانات الطلب #${order.number}. راجعه قبل تغيير حالته.`
            : `Order #${order.number} changed. Review it before changing its status.`
          : body.error || (ar ? "تعذر تنفيذ الإجراء." : "The action failed."),
      );
      load();
      return;
    }
    setError("");
    load();
  }

  const counts = data?.statusCounts ?? {};
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <div className="admin-content">
      <div className={styles.head}>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {ar ? "الطلبات" : "Orders"}
          </h1>
          <p className="muted small">
            {ar
              ? "تابع الطلبات الجديدة وحرّك كل طلب إلى خطوته التالية."
              : "Follow new orders and move each one to its next step."}
          </p>
        </div>
      </div>
      <div className={styles.summaryCards}>
        {[
          {
            key: "pending",
            icon: ShoppingBag,
            label: ar ? "بانتظار المراجعة" : "Awaiting review",
            value: counts.pending ?? 0,
            hint: ar ? "طلبات تحتاج تأكيدك" : "Orders to confirm",
          },
          {
            key: "preparing",
            icon: Package,
            label: ar ? "قيد التجهيز" : "In progress",
            value: (counts.confirmed ?? 0) + (counts.preparing ?? 0),
            hint: ar ? "تم التأكيد · قيد التجهيز" : "Confirmed · preparing",
          },
          {
            key: "shipped",
            icon: Truck,
            label: ar ? "في الطريق" : "On the way",
            value: counts.shipped ?? 0,
            hint: ar ? "تم الشحن" : "Shipped",
          },
          {
            key: "delivered",
            icon: CheckCircle2,
            label: ar ? "تم التسليم" : "Delivered",
            value: counts.delivered ?? 0,
            hint: ar ? "طلبات مكتملة" : "Completed orders",
          },
        ].map(({ key, icon: Icon, label, value, hint }) => (
          <div
            key={key}
            className={`${styles.stat} ${styles[`stat_${key}`]} ${key === "pending" && value > 0 ? styles.statHot : ""}`}
          >
            <span className={styles.statIcon} aria-hidden="true">
              <Icon size={19} />
            </span>
            <div>
              <small>{label}</small>
              <b>{data ? value : "—"}</b>
              <span>{hint}</span>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.board}>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label={ar ? "حالة الطلب" : "Order status"}
        >
          {[
            "",
            "pending",
            "confirmed",
            "preparing",
            "shipped",
            "delivered",
            "cancelled",
            "returned",
            "archived",
          ].map((key) => (
            <button
              key={key || "all"}
              role="tab"
              aria-selected={status === key}
              className={`${status === key ? styles.active : ""} ${key === "archived" ? styles.archiveTab : ""}`}
              onClick={() => setStatus(key)}
            >
              {key === "archived" && <Archive size={15} aria-hidden="true" />}
              {key === "archived"
                ? ar
                  ? "المؤرشفة"
                  : "Archived"
                : key
                  ? L(statusLabels, key, locale)
                  : ar
                    ? "الكل"
                    : "All"}
              <span>
                {key === "archived"
                  ? (data?.archivedCount ?? 0)
                  : key
                    ? (counts[key] ?? 0)
                    : all}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.tools}>
          <div className={`search-field ${styles.search}`}>
            <Search size={17} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                ar
                  ? "ابحث برقم الطلب أو اسم العميل أو الموبايل"
                  : "Search by order number, customer or mobile"
              }
              aria-label={ar ? "بحث في الطلبات" : "Search orders"}
            />
          </div>
        </div>
        {error && <p className={`error ${styles.boardError}`}>{error}</p>}
        {data && data.orders.length === 0 ? (
          <div className={styles.empty}>
            {status === "archived" ? (
              <Archive size={40} aria-hidden="true" />
            ) : (
              <ShoppingBag size={40} aria-hidden="true" />
            )}
            <p>
              {status === "archived"
                ? ar
                  ? "لا توجد طلبات مؤرشفة."
                  : "No archived orders."
                : query.trim() || status
                  ? ar
                    ? "لا توجد طلبات مطابقة."
                    : "No matching orders."
                  : ar
                    ? "لا توجد طلبات بعد."
                    : "No orders yet."}
            </p>
          </div>
        ) : (
          <div className={`table-container ${styles.tableWrap}`}>
            <table className={`${styles.table} ${styles.orderTable}`}>
              <thead>
                <tr>
                  <th>{ar ? "الطلب" : "Order"}</th>
                  <th>{ar ? "العميل" : "Customer"}</th>
                  <th>{ar ? "المنتجات" : "Products"}</th>
                  <th>{ar ? "الوجهة" : "Destination"}</th>
                  <th>{ar ? "الإجمالي" : "Total"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  <th scope="col" className={styles.rowAction}>
                    {ar ? "الإجراءات" : "Actions"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data?.orders.map((o) => {
                  const first = o.items[0];
                  const photo =
                    first?.productId && productPhoto
                      ? productPhoto(first.productId)
                      : null;
                  const options = first?.options.filter(
                    (x) => x.value && x.value !== "Default Title",
                  );
                  const more = o.items.length - 1;
                  const step =
                    !o.archived && canWrite ? forward[o.status] : undefined;
                  const fresh = o.status === "pending";
                  return (
                    <tr
                      key={o.number}
                      className={fresh ? styles.freshRow : undefined}
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest("button, a"))
                          setOpen(o);
                      }}
                    >
                      <td>
                        <div className={styles.orderCell}>
                          <button
                            className={styles.link}
                            onClick={() => setOpen(o)}
                          >
                            #{o.number}
                          </button>
                          {fresh && (
                            <span className={styles.freshTag}>
                              {ar ? "جديد" : "New"}
                            </span>
                          )}
                        </div>
                        <small className={styles.when}>
                          <Clock size={12} aria-hidden="true" />
                          {when(o.placedAt, locale)}
                        </small>
                      </td>
                      <td>
                        <div className={styles.customerCell}>
                          <span
                            className={styles.customerInitial}
                            aria-hidden="true"
                          >
                            {(o.contact.name || "?")
                              .trim()
                              .charAt(0)
                              .toUpperCase()}
                          </span>
                          <div>
                            <button
                              type="button"
                              className={styles.customerButton}
                              aria-haspopup="dialog"
                              aria-expanded={card?.order.number === o.number}
                              onClick={(e) => {
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                setCard(
                                  card?.order.number === o.number
                                    ? null
                                    : {
                                        order: o,
                                        top: rect.bottom + 6,
                                        side: ar
                                          ? window.innerWidth - rect.right
                                          : rect.left,
                                      },
                                );
                              }}
                            >
                              {o.contact.name || "—"}
                            </button>
                            {o.contact.guest && <GuestTag ar={ar} />}
                            <span className={styles.phone} dir="ltr">
                              {o.contact.phone}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {first && (
                          <div className={styles.productCell}>
                            <span className={styles.thumb} aria-hidden="true">
                              {photo ? (
                                <img src={photo} alt="" loading="lazy" />
                              ) : (
                                <Package size={18} />
                              )}
                            </span>
                            <div>
                              {first.productId && openProduct ? (
                                <button
                                  type="button"
                                  className={styles.productLink}
                                  onClick={() => openProduct(first.productId!)}
                                >
                                  {localized(first.title, locale)}
                                </button>
                              ) : (
                                <span className={styles.productName}>
                                  {localized(first.title, locale)}
                                </span>
                              )}
                              <small className={styles.productMore}>
                                × {first.quantity}
                                {options &&
                                  options.length > 0 &&
                                  ` · ${options.map((x) => x.value).join(" / ")}`}
                                {more > 0 &&
                                  (ar
                                    ? ` · + ${more === 1 ? "منتج آخر" : more === 2 ? "منتجان آخران" : `${more} منتجات أخرى`}`
                                    : ` · + ${more} more`)}
                              </small>
                            </div>
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={styles.destination}>
                          <MapPin size={13} aria-hidden="true" />
                          {[
                            o.shippingAddress.governorate,
                            o.shippingAddress.city,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </span>
                      </td>
                      <td>
                        <b className={styles.total}>{money(o.total, locale)}</b>
                        <small className={styles.payment}>
                          {o.paymentStatus === "unpaid"
                            ? L(paymentLabels, o.paymentMethod, locale)
                            : L(paymentLabels, o.paymentStatus, locale)}
                        </small>
                      </td>
                      <td>
                        <Status
                          status={o.status}
                          cancelledBy={o.cancelledBy}
                          locale={locale}
                        />
                      </td>
                      <td className={styles.rowAction}>
                        <div className={styles.rowButtons}>
                          {step && (
                            <button
                              type="button"
                              className={`${styles.stepButton} ${o.status === "pending" ? styles.stepPrimary : ""}`}
                              disabled={advancing === o.number}
                              aria-label={`${L(actionLabels, step, locale)} #${o.number}`}
                              onClick={() => advance(o, step)}
                            >
                              {L(actionLabels, step, locale)}
                            </button>
                          )}
                          {canDelete && o.archived ? (
                            <button
                              type="button"
                              className={styles.orderArchive}
                              disabled={archiving === o.number}
                              aria-label={
                                ar
                                  ? `إرجاع الطلب #${o.number} إلى القائمة`
                                  : `Restore order #${o.number} to the list`
                              }
                              onClick={() => setArchived(o, false)}
                            >
                              <ArchiveRestore size={15} aria-hidden="true" />
                              {ar ? "إرجاع" : "Restore"}
                            </button>
                          ) : canDelete && archivable(o.status) ? (
                            <button
                              type="button"
                              className={styles.orderArchive}
                              disabled={archiving === o.number}
                              aria-label={
                                ar
                                  ? `أرشفة الطلب #${o.number}`
                                  : `Archive order #${o.number}`
                              }
                              onClick={() => setArchived(o, true)}
                            >
                              <Archive size={15} aria-hidden="true" />
                              {ar ? "أرشفة" : "Archive"}
                            </button>
                          ) : null}
                          {canDelete && !o.archived && deletable(o.status) && (
                            <button
                              type="button"
                              className={styles.orderDelete}
                              aria-label={
                                ar
                                  ? `حذف الطلب #${o.number}`
                                  : `Delete order #${o.number}`
                              }
                              title={ar ? "حذف" : "Delete"}
                              aria-haspopup="dialog"
                              onClick={() => {
                                setDeletedNumber(null);
                                setDeleteNumber(o.number);
                              }}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && data.orders.length > 0 && (
          <div className={styles.boardFoot}>
            <span>
              {ar
                ? arabicCount(data.orders.length, "order")
                : `${data.orders.length} ${data.orders.length === 1 ? "order" : "orders"}`}
            </span>
            <span>
              <Info size={15} aria-hidden="true" />
              {ar
                ? "اضغط على أي طلب لعرض تفاصيله وسجلّه."
                : "Select any order to see its details and timeline."}
            </span>
          </div>
        )}
      </div>
      <div
        className={
          deletedNumber !== null ? `toast ${styles.deleteToast}` : undefined
        }
        role="status"
        aria-atomic="true"
      >
        {deletedNumber !== null && (
          <>
            <CheckCircle2 size={17} aria-hidden="true" />
            <span>{ar ? "تم الحذف بنجاح" : "Deleted successfully"}</span>
            <bdi dir="ltr" className={styles.deleteToastNumber}>
              #{deletedNumber}
            </bdi>
          </>
        )}
      </div>
      <div
        className={archiveNote ? `toast ${styles.deleteToast}` : undefined}
        role="status"
        aria-atomic="true"
      >
        {archiveNote && (
          <>
            <CheckCircle2 size={17} aria-hidden="true" />
            <span>
              {archiveNote.archived
                ? ar
                  ? "نُقل الطلب إلى المؤرشفة"
                  : "Order moved to the archive"
                : ar
                  ? "أُعيد الطلب إلى قائمة الطلبات"
                  : "Order is back in the orders list"}
            </span>
            <bdi dir="ltr" className={styles.deleteToastNumber}>
              #{archiveNote.number}
            </bdi>
          </>
        )}
      </div>
      {card && (
        <CustomerCard
          key={card.order.number}
          locale={locale}
          order={card.order}
          style={{
            top: card.top,
            [ar ? "right" : "left"]: Math.max(12, card.side),
          }}
          close={closeCard}
          openCustomer={
            canReadCustomers
              ? (id) => {
                  setCard(null);
                  setCustomer(id);
                }
              : undefined
          }
        />
      )}
      {customer && (
        <CustomerModal
          locale={locale}
          id={customer}
          backLabel={ar ? "الطلبات" : "Orders"}
          close={closeCustomer}
        />
      )}
      {open && (
        <OrderDrawer
          locale={locale}
          order={open}
          canWrite={canWrite}
          canPay={canPay}
          close={() => setOpen(null)}
          changed={(order) => {
            setOpen(order);
            load();
          }}
          productPhoto={productPhoto}
          openCustomer={canReadCustomers ? (id) => setCustomer(id) : undefined}
          archive={
            canDelete && !open.archived && archivable(open.status)
              ? () => setArchived(open, true)
              : undefined
          }
        />
      )}
      {deleteNumber !== null && (
        <OrderDeleteConfirm
          number={deleteNumber}
          ar={ar}
          close={() => setDeleteNumber(null)}
          done={() => {
            setDeleteNumber(null);
            setDeletedNumber(deleteNumber);
            setData((current) => {
              const deleted = current?.orders.find(
                (order) => order.number === deleteNumber,
              );
              if (!current || !deleted) return current;
              return {
                ...current,
                orders: current.orders.filter(
                  (order) => order.number !== deleteNumber,
                ),
                total: current.total - 1,
                statusCounts: {
                  ...current.statusCounts,
                  [deleted.status]:
                    (current.statusCounts[deleted.status] ?? 1) - 1,
                },
              };
            });
            heading.current?.focus();
            load();
          }}
        />
      )}
    </div>
  );
}

// Shipped, delivered or returned orders stay: they are real sales and stock
// movements. Cancelled ones can still be cleared from the list.
const deletable = (status: string) =>
  !["shipped", "delivered", "returned"].includes(status);
// Finished orders are archived instead: hidden from the list, nothing else.
const archivable = (status: string) =>
  ["delivered", "returned"].includes(status);

function OrderDeleteConfirm({
  number,
  ar,
  close,
  done,
}: {
  number: number;
  ar: boolean;
  close: () => void;
  done: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function dismiss() {
    dialog.current?.close();
    close();
  }

  async function confirm() {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/admin/orders/${number}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", confirm: true }),
    }).catch(() => null);
    if (response?.ok) {
      dialog.current?.close();
      done();
      return;
    }
    setBusy(false);
    const code = response
      ? ((await response.json().catch(() => null)) as { code?: string } | null)
          ?.code
      : undefined;
    setError(
      code === "not_deletable"
        ? ar
          ? "تم شحن هذا الطلب بالفعل، لذا لا يمكن حذفه."
          : "This order has already shipped, so it can't be deleted."
        : ar
          ? "تعذر حذف الطلب. حاول مرة أخرى."
          : "The order could not be deleted. Try again.",
    );
  }

  return (
    <dialog
      ref={dialog}
      className={`${styles.confirmBox} ${styles.orderDeleteDialog}`}
      role="alertdialog"
      aria-labelledby="delete-order-title"
      aria-describedby="delete-order-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) dismiss();
      }}
    >
      <h2 id="delete-order-title">
        {ar ? `حذف الطلب #${number}؟` : `Delete order #${number}?`}
      </h2>
      <p id="delete-order-description" className="muted small">
        {ar
          ? "إذا كان الطلب مفتوحًا فسيُلغى، وتعود كمياته إلى المخزون، ولن يُحتسب في المبيعات. سيظهر للعميل «ملغي من المتجر» ولن يتمكن من تعديله. تبقى المدفوعات وسجل الطلب محفوظة، ويختفي الطلب من قائمة الطلبات."
          : "If the order is still open it is cancelled, its items go back to stock and it no longer counts as a sale. The customer sees it as cancelled by the store and can no longer change it. Payments and the order's history are kept; the order leaves the orders list."}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className={styles.dangerActions}>
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={dismiss}
        >
          {ar ? "رجوع" : "Go back"}
        </button>
        <button
          type="button"
          className={`button ${styles.dangerConfirm}`}
          disabled={busy}
          onClick={confirm}
        >
          {busy
            ? ar
              ? "جارٍ الحذف…"
              : "Deleting…"
            : ar
              ? "تأكيد الحذف"
              : "Confirm deletion"}
        </button>
      </div>
    </dialog>
  );
}

// Who acted on an order, in words staff read. EDITOR only appears in old history.
const roleLabels: Record<string, [string, string]> = {
  SUPER_ADMIN: ["مدير عام", "Super Admin"],
  ADMIN: ["مدير", "Admin"],
  EDITOR: ["محرر", "Editor"],
};
const customizationLabels: Record<string, [string, string]> = {
  name: ["الاسم للنقش", "Engraving name"],
  text: ["النص المخصص", "Custom text"],
  instructions: ["تعليمات خاصة", "Special instructions"],
};
// What the customer asked for on one item: each request on its own line and
// the uploaded logo as a picture staff can open or download.
function PersonalizationBox({
  values,
  locale,
}: {
  values: Record<string, string>;
  locale: Locale;
}) {
  const ar = locale === "ar";
  const logo = values.logo;
  const lines = (["name", "text", "instructions"] as const).filter(
    (k) => values[k],
  );
  return (
    <div className={styles.personalBox}>
      <p className={styles.personalHead}>
        <PenLine size={14} aria-hidden="true" />
        {ar ? "التخصيص المطلوب" : "Requested personalization"}
      </p>
      {lines.length > 0 && (
        <dl className={styles.personalList}>
          {lines.map((k) => (
            <div key={k}>
              <dt>{L(customizationLabels, k, locale)}</dt>
              <dd>
                <bdi>{values[k]}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {logo && (
        <div className={styles.personalLogo}>
          <a href={logo} target="_blank" rel="noreferrer">
            <img src={logo} alt={ar ? "شعار العميل" : "Customer logo"} />
          </a>
          <div>
            <strong>{ar ? "شعار الشركة" : "Company logo"}</strong>
            <span>
              <a href={logo} target="_blank" rel="noreferrer">
                <ExternalLink size={13} aria-hidden="true" />
                {ar ? "فتح بالحجم الكامل" : "Open full size"}
              </a>
              <a href={logo} download>
                <Download size={13} aria-hidden="true" />
                {ar ? "تحميل" : "Download"}
              </a>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
// Egyptian mobile numbers (01…) to the international form WhatsApp expects.
const whatsappNumber = (phone = "") => {
  const digits = phone.replace(/\D/g, "");
  if (/^01\d{9}$/.test(digits)) return `2${digits}`;
  if (/^201\d{9}$/.test(digits)) return digits;
  return "";
};
const TIMELINE_PREVIEW = 3;
const trackSteps = [
  "pending",
  "confirmed",
  "preparing",
  "shipped",
  "delivered",
];
const pieces = (units: number, ar: boolean) =>
  ar
    ? arabicCount(units, "piece")
    : `${units} ${units === 1 ? "item" : "items"}`;

function ContactLinks({ phone, ar }: { phone?: string; ar: boolean }) {
  if (!phone) return null;
  const wa = whatsappNumber(phone);
  return (
    <span className={styles.contactLinks}>
      <a
        href={`tel:${phone}`}
        aria-label={ar ? `اتصال بالرقم ${phone}` : `Call ${phone}`}
        title={ar ? "اتصال" : "Call"}
      >
        <Phone size={15} aria-hidden="true" />
      </a>
      {wa && (
        <a
          href={`https://wa.me/${wa}`}
          target="_blank"
          rel="noreferrer"
          aria-label={ar ? `مراسلة ${phone} عبر واتساب` : `WhatsApp ${phone}`}
          title={ar ? "واتساب" : "WhatsApp"}
        >
          <MessageCircle size={15} aria-hidden="true" />
        </a>
      )}
    </span>
  );
}

function OrderDrawer({
  locale,
  order,
  canWrite,
  canPay,
  close,
  changed,
  productPhoto,
  openCustomer,
  archive,
}: {
  locale: Locale;
  order: StaffOrder;
  canWrite: boolean;
  canPay: boolean;
  close: () => void;
  changed: (order: StaffOrder) => void;
  productPhoto?: (productId: string) => string | null;
  openCustomer?: (id: string) => void;
  // Moves a delivered or returned order to the archive (Super Admin).
  archive?: () => void;
}) {
  const ar = locale === "ar";
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [fullTimeline, setFullTimeline] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    // The browser's top layer keeps the order above the sticky header and
    // the watermark stacking context, and contains keyboard focus.
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  async function act(body: Record<string, string>) {
    if (
      body.status === "cancelled" &&
      !window.confirm(
        ar
          ? `إلغاء الطلب #${order.number}؟ ستعود الكميات إلى المخزون.`
          : `Cancel order #${order.number}? Stock will be returned.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    const r = await fetch(`/api/admin/orders/${order.number}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, version: order.version }),
    });
    const data = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      if (data.code === "order_changed") {
        const latest = await fetch(`/api/admin/orders/${order.number}`, {
          cache: "no-store",
        }).catch(() => null);
        if (latest?.ok) changed((await latest.json()).order);
        setError(
          ar
            ? "تغيّرت بيانات الطلب. راجع التفاصيل قبل تأكيد الإجراء."
            : "The order changed. Review the details before taking action.",
        );
        return;
      }
      setError(
        data.error || (ar ? "تعذر تنفيذ الإجراء." : "The action failed."),
      );
      return;
    }
    setNote("");
    setNoteOpen(false);
    changed(data.order);
  }
  const address = order.shippingAddress;
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const online = order.paymentMethod === "paymob_card";
  const statusActions = canWrite
    ? (next[order.status] ?? []).filter((action) => !online || action !== "cancelled")
    : [];
  const canRecordPayment =
    canPay && !online && order.paymentStatus !== "paid" && order.status !== "cancelled";
  // The next step forward is the main button; cancelling and returns sit
  // apart as quieter links.
  const forwardStep = statusActions.find(
    (s) => s !== "cancelled" && s !== "returned",
  );
  const sideActions = statusActions.filter(
    (s) => s === "cancelled" || s === "returned",
  );
  const hasActions =
    statusActions.length > 0 || canRecordPayment || Boolean(archive);
  const showTrack = trackSteps.includes(order.status);
  const reached = trackSteps.indexOf(order.status);
  // When the order reached a step: placed, or the status change into it.
  const stepTime = (step: string) =>
    step === "pending"
      ? order.placedAt
      : ([...order.events]
          .reverse()
          .find((e) => !(e.kind in eventLabels) && e.after === step)?.at ??
        null);
  const dismiss = () => {
    // Close before unmounting so the browser restores focus to the opener.
    dialog.current?.close();
    close();
  };
  // "customer_hidden" (removed from the customer's own list) is kept in the
  // database but not shown: the order is already cancelled.
  const events = order.events.filter((e) => e.kind !== "customer_hidden");
  // Newest first.
  const shownEvents = [...events]
    .reverse()
    .slice(0, fullTimeline ? undefined : TIMELINE_PREVIEW);
  return (
    <dialog
      ref={dialog}
      className={styles.drawer}
      dir={ar ? "rtl" : "ltr"}
      aria-label={`${ar ? "طلب" : "Order"} #${order.number}`}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < bounds.left ||
          e.clientX > bounds.right ||
          e.clientY < bounds.top ||
          e.clientY > bounds.bottom
        )
          dismiss();
      }}
    >
      <header className={styles.orderHead}>
        <div className={styles.orderHeadMain}>
          <div className={styles.orderTitle}>
            <h2>
              {ar ? "طلب" : "Order"} #{order.number}
            </h2>
            <Status
              status={order.status}
              cancelledBy={order.cancelledBy}
              locale={locale}
            />
          </div>
          <p className={styles.orderMeta}>
            <span>
              <CalendarDays size={14} aria-hidden="true" />
              {when(order.placedAt, locale, true)}
            </span>
            <span>
              <Package size={14} aria-hidden="true" />
              {pieces(units, ar)}
            </span>
            <span>
              <Banknote size={14} aria-hidden="true" />
              {L(paymentLabels, order.paymentMethod, locale)}
              {order.paymentStatus !== "unpaid" && (
                <b
                  className={
                    order.paymentStatus === "paid" ? styles.paid : undefined
                  }
                >
                  {L(paymentLabels, order.paymentStatus, locale)}
                </b>
              )}
            </span>
          </p>
        </div>
        <div className={styles.orderHeadSide}>
          <div className={styles.orderAmount}>
            <small>{ar ? "الإجمالي" : "Total"}</small>
            <strong>{money(order.total, locale)}</strong>
          </div>
          <button
            className={`icon-button ${styles.orderClose}`}
            aria-label={ar ? "إغلاق" : "Close"}
            onClick={dismiss}
            autoFocus
          >
            <X size={19} />
          </button>
        </div>
      </header>
      <div className={styles.drawerBody}>
        {showTrack && (
          <ol
            className={styles.orderTrack}
            aria-label={ar ? "مراحل الطلب" : "Order progress"}
          >
            {trackSteps.map((step, index) => {
              const at = stepTime(step);
              return (
                <li
                  key={step}
                  className={`${index <= reached ? styles.trackDone : ""} ${index === reached ? styles.trackNow : ""}`}
                  aria-current={index === reached ? "step" : undefined}
                >
                  <span className={styles.trackDot} aria-hidden="true">
                    {index <= reached && <Check size={13} strokeWidth={2.6} />}
                  </span>
                  <b>
                    {step === "pending"
                      ? ar
                        ? "تم الاستلام"
                        : "Received"
                      : L(statusLabels, step, locale)}
                  </b>
                  {at && index <= reached && <small>{when(at, locale)}</small>}
                </li>
              );
            })}
          </ol>
        )}
        {error && !hasActions && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className={styles.orderColumns}>
          <div className={styles.orderColumn}>
            <section className={styles.card}>
              <h3>
                <Package size={16} aria-hidden="true" />
                {ar ? "المنتجات" : "Items"}
              </h3>
              <ul className={styles.items}>
                {order.items.map((item, i) => {
                  const options = item.options
                    .filter((o) => o.value && o.value !== "Default Title")
                    .map((o) => `${o.name}: ${o.value}`)
                    .join(" · ");
                  const photo =
                    item.productId && productPhoto
                      ? productPhoto(item.productId)
                      : null;
                  return (
                    <li key={i}>
                      <span className={styles.itemPhoto} aria-hidden="true">
                        {photo ? (
                          <img src={photo} alt="" />
                        ) : (
                          <Package size={20} />
                        )}
                      </span>
                      <div>
                        <strong>{localized(item.title, locale)}</strong>
                        <span className="muted small">
                          {ar ? "الكمية" : "Qty"}: {item.quantity}
                          {options && ` · ${options}`}
                        </span>
                      </div>
                      <strong className={styles.itemTotal}>
                        {money(item.lineTotal, locale)}
                      </strong>
                      {item.customization &&
                        Object.keys(item.customization).length > 0 && (
                          <PersonalizationBox
                            values={item.customization}
                            locale={locale}
                          />
                        )}
                    </li>
                  );
                })}
              </ul>
              <dl className={styles.totals}>
                {order.customizationTotal > 0 && (
                  <>
                    <div>
                      <dt>{ar ? "المنتجات" : "Products"}</dt>
                      <dd>{money(order.subtotal, locale)}</dd>
                    </div>
                    <div>
                      <dt>{ar ? "التخصيص" : "Personalization"}</dt>
                      <dd>{money(order.customizationTotal, locale)}</dd>
                    </div>
                  </>
                )}
                <div className={styles.grand}>
                  <dt>{ar ? "الإجمالي" : "Total"}</dt>
                  <dd>{money(order.total, locale)}</dd>
                </div>
              </dl>
            </section>
            <section className={`${styles.card} ${styles.history}`}>
              <h3>
                <History size={16} aria-hidden="true" />
                {ar ? "سجل الطلب" : "Timeline"}
              </h3>
              <ol className={styles.timeline}>
                {shownEvents.map((e, i) => (
                  <li
                    key={`${e.at}-${i}`}
                    className={
                      e.kind in eventLabels ? undefined : styles.statusEvent
                    }
                  >
                    <strong>
                      {eventLabels[e.kind]?.[ar ? 0 : 1] ??
                        `${L(statusLabels, e.before, locale)} ← ${L(statusLabels, e.after, locale)}`}
                    </strong>
                    {e.kind === "items_edited" && (
                      <span className="muted small">
                        {money(Number(e.before), locale)} ←{" "}
                        {money(Number(e.after), locale)}
                      </span>
                    )}
                    <span className="muted small">
                      {when(e.at, locale)} ·{" "}
                      {e.role
                        ? L(roleLabels, e.role, locale)
                        : e.actor === "guest"
                          ? ar
                            ? "زائر"
                            : "Guest"
                          : ar
                            ? "العميل"
                            : "Customer"}
                    </span>
                    {e.note && (
                      <span className={styles.eventNote}>{e.note}</span>
                    )}
                  </li>
                ))}
              </ol>
              {events.length > TIMELINE_PREVIEW && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => setFullTimeline((v) => !v)}
                  aria-expanded={fullTimeline}
                >
                  {fullTimeline
                    ? ar
                      ? "عرض آخر التحديثات فقط"
                      : "Show latest only"
                    : ar
                      ? `عرض السجل كاملًا (${events.length})`
                      : `Show full timeline (${events.length})`}
                </button>
              )}
            </section>
          </div>
          <div className={styles.orderColumn}>
            <section className={styles.card}>
              <h3>
                <UserRound size={16} aria-hidden="true" />
                {ar ? "العميل" : "Customer"}
              </h3>
              <strong>
                {order.contact.name}
                {order.contact.guest && <GuestTag ar={ar} />}
              </strong>
              {order.contact.phone && (
                <span className={styles.contactLine}>
                  <span dir="ltr">{order.contact.phone}</span>
                  <ContactLinks phone={order.contact.phone} ar={ar} />
                </span>
              )}
              {order.contact.email && (
                <a
                  className={styles.email}
                  href={`mailto:${order.contact.email}`}
                >
                  <Mail size={13} aria-hidden="true" />
                  <bdi dir="ltr">{order.contact.email}</bdi>
                </a>
              )}
              {order.customerId && openCustomer && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => {
                    dismiss();
                    openCustomer(order.customerId!);
                  }}
                >
                  {ar ? "عرض صفحة العميل" : "View customer"}
                  <ExternalLink size={13} aria-hidden="true" />
                </button>
              )}
            </section>
            <section className={styles.card}>
              <h3>
                <MapPin size={16} aria-hidden="true" />
                {ar ? "التوصيل" : "Delivery"}
              </h3>
              <strong>{address.name}</strong>
              <span>
                {[address.line1, address.line2].filter(Boolean).join("، ")}
              </span>
              <span>
                {address.city} · {address.governorate}
              </span>
              {address.phone && address.phone !== order.contact.phone && (
                <span className={styles.contactLine}>
                  <span dir="ltr">{address.phone}</span>
                  <ContactLinks phone={address.phone} ar={ar} />
                </span>
              )}
              {order.notes && (
                <p className={styles.note}>
                  <small>{ar ? "ملاحظات العميل" : "Customer notes"}</small>
                  {order.notes}
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
      {hasActions && (
        <footer className={styles.orderActions}>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {noteOpen && (
            <label className={styles.noteField}>
              {ar ? "ملاحظة داخلية (اختياري)" : "Internal note (optional)"}
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                autoFocus
              />
            </label>
          )}
          <div className={styles.actionRow}>
            <div className={styles.actionLinks}>
              {!noteOpen && (statusActions.length > 0 || canRecordPayment) && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => setNoteOpen(true)}
                >
                  <Plus size={15} aria-hidden="true" />
                  {ar ? "إضافة ملاحظة داخلية" : "Add an internal note"}
                </button>
              )}
              {sideActions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={styles.dangerLink}
                  disabled={busy}
                  onClick={() => act({ action: "status", status: s, note })}
                >
                  {s === "returned" ? (
                    <Undo2 size={15} aria-hidden="true" />
                  ) : (
                    <X size={15} aria-hidden="true" />
                  )}
                  {L(actionLabels, s, locale)}
                </button>
              ))}
            </div>
            <div className={styles.actionButtons}>
              {archive && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => {
                    dismiss();
                    archive();
                  }}
                >
                  <Archive size={16} aria-hidden="true" />
                  {ar ? "أرشفة" : "Archive"}
                </button>
              )}
              {forwardStep && canRecordPayment && (
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => act({ action: "paid", reference: note })}
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {ar ? "تسجيل استلام المبلغ" : "Record payment received"}
                </button>
              )}
              {forwardStep ? (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() =>
                    act({ action: "status", status: forwardStep, note })
                  }
                >
                  {L(actionLabels, forwardStep, locale)}
                </button>
              ) : (
                canRecordPayment && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => act({ action: "paid", reference: note })}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {ar ? "تسجيل استلام المبلغ" : "Record payment received"}
                  </button>
                )
              )}
            </div>
          </div>
        </footer>
      )}
    </dialog>
  );
}

// A small card with the customer behind an order: contact, destination,
// their orders and spend, and a link to their page.
function CustomerCard({
  locale,
  order,
  style,
  close,
  openCustomer,
}: {
  locale: Locale;
  order: StaffOrder;
  style: React.CSSProperties;
  close: () => void;
  openCustomer?: (id: string) => void;
}) {
  const ar = locale === "ar";
  const ref = useRef<HTMLDivElement>(null);
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  // The customer's totals need the Customers section (openCustomer is only
  // given with it); a failed load shows nothing rather than "loading" forever.
  const [failed, setFailed] = useState(false);
  const showTotals = Boolean(order.customerId && openCustomer);
  useEffect(() => {
    if (!order.customerId || !showTotals) return;
    let cancelled = false;
    fetch(`/api/admin/customers/${order.customerId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        if (d?.customer) setCustomer(d.customer);
        else setFailed(true);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [order.customerId, showTotals]);
  useEffect(() => {
    ref.current?.focus();
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        !ref.current?.contains(target) &&
        !target.closest(`.${styles.customerButton}`)
      )
        close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [close]);
  const address = order.shippingAddress;
  return (
    <div
      ref={ref}
      className={styles.customerCard}
      style={style}
      role="dialog"
      aria-label={order.contact.name || (ar ? "العميل" : "Customer")}
      tabIndex={-1}
    >
      <strong className={styles.cardName}>
        {order.contact.name || "—"}
        {order.contact.guest && <GuestTag ar={ar} />}
      </strong>
      {(address.city || address.governorate) && (
        <span>
          {[address.city, address.governorate].filter(Boolean).join("، ")}
        </span>
      )}
      {showTotals &&
        !failed &&
        (customer ? (
          <span>
            {ar
              ? `${arabicCount(customer.orders, "order")} · ${money(customer.spent, locale)}`
              : `${customer.orders} order${customer.orders === 1 ? "" : "s"} · ${money(customer.spent, locale)}`}
          </span>
        ) : (
          <AdminSkeleton kind="inline" label={ar ? "جارٍ التحميل…" : "Loading…"} />
        ))}
      {order.contact.phone && (
        <a href={`tel:${order.contact.phone}`} dir="ltr">
          {order.contact.phone}
        </a>
      )}
      {order.contact.email && (
        <a href={`mailto:${order.contact.email}`} dir="ltr">
          {order.contact.email}
        </a>
      )}
      {order.customerId && openCustomer && (
        <button
          type="button"
          className={styles.cardButton}
          onClick={() => openCustomer(order.customerId!)}
        >
          {ar ? "عرض العميل" : "View customer"}
        </button>
      )}
    </div>
  );
}

// ---------- Customers ----------
export function AdminCustomers({
  locale,
  canDelete = false,
  canSetPassword = false,
}: {
  locale: Locale;
  // Super Admin only: a "Delete customer" button in the customer's window.
  canDelete?: boolean;
  // A new password for a customer who forgot theirs.
  canSetPassword?: boolean;
}) {
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<CustomerRow[] | null>(null);
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState<CustomerRow | null>(null);
  const [passwordFor, setPasswordFor] = useState<CustomerRow | null>(null);
  const [filter, setFilter] = useState<"all" | "active" | "inactive" | "none">(
    "all",
  );
  const [sort, setSort] = useState<"recent" | "spent" | "orders" | "new">(
    "recent",
  );
  const [shown, setShown] = useState<string | null>(null);
  const hide = useCallback(() => setShown(null), []);
  // A failed first load says so (with a retry) instead of loading forever.
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const id = setTimeout(
      async () => {
        try {
          const r = await fetch(
            `/api/admin/customers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`,
            { cache: "no-store" },
          );
          if (!r.ok) throw new Error(String(r.status));
          setRows((await r.json()).customers);
          setLoadFailed(false);
        } catch {
          setLoadFailed(true);
        }
      },
      query ? 250 : 0,
    );
    return () => clearTimeout(id);
  }, [query, attempt]);
  const [now] = useState(() => Date.now());
  // Active: bought within the last 90 days. Inactive: bought before that.
  const state = (c: CustomerRow) =>
    !c.orders
      ? "none"
      : c.lastOrderAt &&
          now - new Date(c.lastOrderAt).getTime() < 90 * 24 * 3600 * 1000
        ? "active"
        : "inactive";
  const all = rows ?? [];
  const counts = {
    all: all.length,
    active: all.filter((c) => state(c) === "active").length,
    inactive: all.filter((c) => state(c) === "inactive").length,
    none: all.filter((c) => state(c) === "none").length,
  };
  const repeat = all.filter((c) => c.orders >= 2).length;
  const spent = all.reduce((n, c) => n + c.spent, 0);
  const time = (v: string | null) => (v ? new Date(v).getTime() : 0);
  const visible = all
    .filter((c) => filter === "all" || state(c) === filter)
    .sort((a, b) =>
      sort === "spent"
        ? b.spent - a.spent
        : sort === "orders"
          ? b.orders - a.orders || b.spent - a.spent
          : sort === "new"
            ? time(b.createdAt) - time(a.createdAt)
            : time(b.lastOrderAt) - time(a.lastOrderAt) ||
              time(b.createdAt) - time(a.createdAt),
    );
  const stateLabels = {
    all: ["الكل", "All"],
    active: ["نشط", "Active"],
    inactive: ["خامل", "Inactive"],
    none: ["لم يشترِ بعد", "No orders yet"],
  } as const;
  const word = (key: keyof typeof stateLabels) => stateLabels[key][ar ? 0 : 1];
  return (
    <div className="admin-content">
      <div className={styles.head}>
        <div>
          <h1>{ar ? "العملاء" : "Customers"}</h1>
          <p className="muted small">
            {ar
              ? "كل عملاء المتجر وطلباتهم ومشترياتهم. الطلبات الملغاة والمرتجعة لا تُحتسب، والنشط من اشترى خلال آخر 90 يومًا."
              : "Every store customer with their orders and purchases. Cancelled and returned orders are not counted; active means bought in the last 90 days."}
          </p>
        </div>
      </div>
      {notice && (
        <p className={styles.notice} role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          {notice}
        </p>
      )}
      <div className={styles.summaryCards}>
        {(
          [
            [
              "all",
              Users,
              ar ? "إجمالي العملاء" : "Customers",
              rows ? counts.all : "—",
              ar ? "كل الحسابات المسجّلة" : "Every registered account",
            ],
            [
              "active",
              UserCheck,
              ar ? "نشطون (90 يومًا)" : "Active (90 days)",
              rows ? counts.active : "—",
              ar ? "اشتروا خلال آخر 90 يومًا" : "Bought in the last 90 days",
            ],
            [
              "repeat",
              Repeat2,
              ar ? "اشتروا أكثر من مرة" : "Bought more than once",
              rows ? repeat : "—",
              ar ? "عملاء متكررون" : "Repeat customers",
            ],
            [
              "spent",
              Banknote,
              ar ? "إجمالي مشترياتهم" : "Total they spent",
              rows ? money(spent, locale) : "—",
              ar ? "دون الملغي والمرتجع" : "Excluding cancelled and returned",
            ],
          ] as const
        ).map(([key, Icon, label, value, hint]) => (
          <div key={key} className={styles.stat}>
            <span className={styles.statIcon} aria-hidden="true">
              <Icon size={19} />
            </span>
            <div>
              <small>{label}</small>
              <b>{value}</b>
              <span>{hint}</span>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.board}>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label={ar ? "حالة العميل" : "Customer status"}
        >
          {(["all", "active", "inactive", "none"] as const).map((key) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              className={filter === key ? styles.active : ""}
              onClick={() => setFilter(key)}
            >
              {word(key)}
              <span>{counts[key]}</span>
            </button>
          ))}
        </div>
        <div className={`${styles.tools} ${styles.customerSearch}`}>
          <div className={`search-field ${styles.search}`}>
            <Search size={18} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                ar
                  ? "ابحث بالاسم أو البريد أو الموبايل"
                  : "Search by name, email or mobile"
              }
              aria-label={ar ? "بحث في العملاء" : "Search customers"}
            />
          </div>
          <label className="sr-only" htmlFor="customer-sort">
            {ar ? "الترتيب" : "Sort"}
          </label>
          <select
            id="customer-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
          >
            <option value="recent">{ar ? "آخر طلب" : "Latest order"}</option>
            <option value="spent">
              {ar ? "الأعلى إنفاقًا" : "Highest spend"}
            </option>
            <option value="orders">
              {ar ? "الأكثر طلبات" : "Most orders"}
            </option>
            <option value="new">
              {ar ? "الأحدث تسجيلًا" : "Newest customers"}
            </option>
          </select>
        </div>
        {!rows && loadFailed ? (
          <div className={styles.empty} role="alert">
            <p>{ar ? "تعذّر تحميل العملاء." : "The customers could not be loaded."}</p>
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                setLoadFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              {ar ? "إعادة المحاولة" : "Try again"}
            </button>
          </div>
        ) : !rows ? (
          <AdminSkeleton kind="rows" count={6} label={ar ? "جارٍ تحميل العملاء…" : "Loading customers…"} />
        ) : visible.length === 0 ? (
          <div className={styles.empty}>
            <User size={40} aria-hidden="true" />
            <p>
              {all.length === 0 && !query
                ? ar
                  ? "لا يوجد عملاء بعد."
                  : "No customers yet."
                : ar
                  ? "لا يوجد عملاء مطابقون."
                  : "No matching customers."}
            </p>
          </div>
        ) : (
          <div className={`table-container ${styles.tableWrap}`}>
            <table
              className={`${styles.table} ${styles.customerTable} ${styles.peopleTable}`}
            >
              <thead>
                <tr>
                  <th>{ar ? "العميل" : "Customer"}</th>
                  <th>{ar ? "الموقع" : "Location"}</th>
                  <th>{ar ? "الموبايل" : "Mobile"}</th>
                  <th>{ar ? "الطلبات" : "Orders"}</th>
                  <th>{ar ? "إجمالي المشتريات" : "Total spent"}</th>
                  <th>{ar ? "آخر طلب" : "Last order"}</th>
                  <th>{ar ? "عميل منذ" : "Customer since"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  {(canDelete || canSetPassword) && (
                    <th>
                      <span className="sr-only">
                        {ar ? "الإجراءات" : "Actions"}
                      </span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => {
                  const name = fullName(c) || c.email;
                  const s = state(c);
                  return (
                    <tr key={c.id} onClick={() => setShown(c.id)}>
                      <td>
                        <div className={styles.who}>
                          <span className={styles.initial} aria-hidden="true">
                            {name.trim().charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <button
                              className={styles.link}
                              onClick={(e) => {
                                e.stopPropagation();
                                setShown(c.id);
                              }}
                            >
                              {name}
                            </button>
                            <span className="muted small" dir="ltr">
                              {c.email}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {c.location
                          ? [c.location.city, c.location.governorate]
                              .filter(Boolean)
                              .join("، ")
                          : "—"}
                      </td>
                      <td>
                        {c.phone ? <span dir="ltr">{c.phone}</span> : "—"}
                      </td>
                      <td>
                        {c.orders}
                        {c.orders >= 2 && (
                          <span className={styles.repeat}>
                            {ar ? "متكرر" : "Repeat"}
                          </span>
                        )}
                      </td>
                      <td>
                        <strong>{money(c.spent, locale)}</strong>
                      </td>
                      <td>{date(c.lastOrderAt, locale)}</td>
                      <td>{date(c.createdAt, locale)}</td>
                      <td>
                        <span
                          className={`${styles.status} ${s === "active" ? styles.s_delivered : ""}`}
                        >
                          {word(s)}
                        </span>
                      </td>
                      {(canDelete || canSetPassword) && (
                        <td className={styles.rowAction}>
                          {canSetPassword && c.email && (
                            <button
                              type="button"
                              className={styles.passwordRow}
                              aria-label={
                                ar
                                  ? `تعيين كلمة مرور جديدة للعميل ${name}`
                                  : `Set a new password for ${name}`
                              }
                              title={
                                ar
                                  ? "تعيين كلمة مرور جديدة"
                                  : "Set a new password"
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                setPasswordFor(c);
                              }}
                            >
                              <KeyRound size={17} aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className={styles.deleteRow}
                              aria-label={
                                ar
                                  ? `حذف العميل ${name}`
                                  : `Delete customer ${name}`
                              }
                              title={ar ? "حذف العميل" : "Delete customer"}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleting(c);
                              }}
                            >
                              <Trash2 size={17} aria-hidden="true" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows && visible.length > 0 && (
          <div className={styles.boardFoot}>
            <span>
              {ar
                ? arabicCount(visible.length, "customer")
                : `${visible.length} ${visible.length === 1 ? "customer" : "customers"}`}
            </span>
            <span>
              <Info size={15} aria-hidden="true" />
              {ar
                ? "اضغط على أي عميل لعرض طلباته وبياناته."
                : "Select a customer to see their orders and details."}
            </span>
          </div>
        )}
      </div>
      {shown && (
        <CustomerModal
          locale={locale}
          id={shown}
          backLabel={ar ? "العملاء" : "Customers"}
          close={hide}
        />
      )}
      {passwordFor && (
        <CustomerPassword
          locale={locale}
          customer={passwordFor}
          close={() => setPasswordFor(null)}
        />
      )}
      {deleting && (
        <DeleteCustomer
          locale={locale}
          customer={deleting}
          close={() => setDeleting(null)}
          done={() => {
            const name = fullName(deleting) || deleting.email || "";
            setRows((r) => r && r.filter((c) => c.id !== deleting.id));
            setDeleting(null);
            setNotice(
              ar
                ? `تم حذف العميل ${name}. طلباته محفوظة في الطلبات وسجل المبيعات.`
                : `${name} was deleted. Their orders stay in Orders and Sales history.`,
            );
          }}
        />
      )}
    </div>
  );
}

// The customer's profile in a window over the current page: contact,
// figures, the latest order, what they bought and every order. Opened from an
// order's customer card or from the Customers list; the arrow goes back.
export function CustomerModal({
  locale,
  id,
  backLabel,
  close,
}: {
  locale: Locale;
  id: string;
  backLabel: string;
  close: () => void;
}) {
  const ar = locale === "ar";
  const Back = ar ? ArrowRight : ArrowLeft;
  const [detail, setDetail] = useState<{
    customer: CustomerRow;
    orders: StaffOrder[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/customers/${id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => !cancelled && setDetail(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [close]);

  const orders = detail
    ? [...detail.orders].sort(
        (a, b) =>
          new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime(),
      )
    : [];
  const latest = orders[0];
  const customer = detail?.customer;
  // What this customer bought, summed per product (counted orders only).
  const bought = new Map<
    string,
    { title: { ar: string; en: string }; units: number; orders: number }
  >();
  for (const o of orders) {
    if (o.status === "cancelled" || o.status === "returned") continue;
    for (const item of o.items) {
      const key = item.productId || localized(item.title, "ar");
      const row = bought.get(key) ?? { title: item.title, units: 0, orders: 0 };
      row.units += item.quantity;
      row.orders += 1;
      bought.set(key, row);
    }
  }
  const name = customer ? fullName(customer) || customer.email : "";
  const since = customer
    ? Math.max(
        0,
        Math.floor(
          (new Date().getTime() - new Date(customer.createdAt).getTime()) /
            86400000,
        ),
      )
    : 0;
  const address = latest?.shippingAddress;
  const focusBox = useModalFocus<HTMLDivElement>();
  return (
    <div
      className={styles.modalBackdrop}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <div
        className={styles.modal}
        ref={focusBox}
        role="dialog"
        aria-modal="true"
        aria-label={name || (ar ? "العميل" : "Customer")}
      >
        <div className={styles.modalBar}>
          <button type="button" className={styles.back} onClick={close}>
            <Back size={18} aria-hidden="true" />
            {backLabel}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={ar ? "إغلاق" : "Close"}
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        {failed ? (
          <p className="error">
            {ar
              ? "تعذر تحميل بيانات العميل."
              : "The customer could not be loaded."}
          </p>
        ) : !customer ? (
          <AdminSkeleton kind="rows" count={3} label={ar ? "جارٍ التحميل…" : "Loading…"} />
        ) : (
          <div className={styles.modalBody}>
            <header className={styles.person}>
              <span className={styles.avatar} aria-hidden="true">
                {name.trim().charAt(0).toUpperCase()}
              </span>
              <div>
                <h2>{name}</h2>
                <p className="muted small">
                  {ar ? "عميل منذ " : "Customer for "}
                  {since === 0
                    ? ar
                      ? "اليوم"
                      : "less than a day"
                    : ar
                      ? `${since} ${since === 1 ? "يوم" : since <= 10 ? "أيام" : "يومًا"}`
                      : `${since} day${since === 1 ? "" : "s"}`}{" "}
                  · {date(customer.createdAt, locale)}
                </p>
              </div>
            </header>

            <dl className={styles.figures}>
              <div>
                <dt>{ar ? "إجمالي المشتريات" : "Total spent"}</dt>
                <dd>{money(customer.spent, locale)}</dd>
              </div>
              <div>
                <dt>{ar ? "الطلبات" : "Orders"}</dt>
                <dd>{customer.orders}</dd>
              </div>
              <div>
                <dt>{ar ? "القطع" : "Items"}</dt>
                <dd>{customer.units}</dd>
              </div>
              <div>
                <dt>{ar ? "آخر طلب" : "Last order"}</dt>
                <dd>{date(customer.lastOrderAt, locale)}</dd>
              </div>
            </dl>

            <div className={styles.columns}>
              <section className={styles.box}>
                <h3>{ar ? "آخر طلب" : "Latest order"}</h3>
                {!latest ? (
                  <p className="muted small">
                    {ar ? "لا توجد طلبات بعد." : "No orders yet."}
                  </p>
                ) : (
                  <>
                    <div className={styles.latestHead}>
                      <strong>#{latest.number}</strong>
                      <Status
                        status={latest.status}
                        cancelledBy={latest.cancelledBy}
                        locale={locale}
                      />
                      <strong className={styles.latestTotal}>
                        {money(latest.total, locale)}
                      </strong>
                    </div>
                    <p className="muted small">
                      {date(latest.placedAt, locale, true)}
                    </p>
                    <ul className={styles.latestItems}>
                      {latest.items.map((item, i) => (
                        <li key={i}>
                          <span>
                            {localized(item.title, locale)}
                            {item.options.length > 0 && (
                              <small className="muted">
                                {" "}
                                · {item.options.map((x) => x.value).join(" / ")}
                              </small>
                            )}
                          </span>
                          <span>× {item.quantity}</span>
                          <span>{money(item.lineTotal, locale)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
              <section className={styles.box}>
                <h3>{ar ? "بيانات التواصل" : "Contact"}</h3>
                <ul className={styles.contact}>
                  {customer.phone && (
                    <li>
                      <span className="muted small">
                        {ar ? "الموبايل" : "Mobile"}
                      </span>
                      <a href={`tel:${customer.phone}`} dir="ltr">
                        {customer.phone}
                      </a>
                    </li>
                  )}
                  <li>
                    <span className="muted small">
                      {ar ? "البريد" : "Email"}
                    </span>
                    <a href={`mailto:${customer.email}`} dir="ltr">
                      {customer.email}
                    </a>
                  </li>
                  {address && (
                    <li>
                      <span className="muted small">
                        {ar ? "عنوان آخر توصيل" : "Last delivery address"}
                      </span>
                      <span>
                        {[address.line1, address.line2]
                          .filter(Boolean)
                          .join("، ")}
                        <br />
                        {[address.city, address.governorate]
                          .filter(Boolean)
                          .join("، ")}
                      </span>
                    </li>
                  )}
                </ul>
              </section>
            </div>

            <section className={styles.box}>
              <h3>{ar ? "ما اشتراه" : "What they bought"}</h3>
              {bought.size === 0 ? (
                <p className="muted small">
                  {ar ? "لا مشتريات محتسبة بعد." : "No counted purchases yet."}
                </p>
              ) : (
                <ul className={styles.boughtList}>
                  {[...bought.values()]
                    .sort((a, b) => b.units - a.units)
                    .map((row, i) => (
                      <li key={i}>
                        <span>{localized(row.title, locale)}</span>
                        <span className="muted small">
                          {ar
                            ? `${arabicCount(row.units, "piece")} · ${arabicCount(row.orders, "order")}`
                            : `${row.units} pcs · ${row.orders} ${row.orders === 1 ? "order" : "orders"}`}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </section>

            <section className={styles.box}>
              <h3>
                {ar ? "كل الطلبات" : "All orders"} ({orders.length})
              </h3>
              <div className="table-container">
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{ar ? "الطلب" : "Order"}</th>
                      <th>{ar ? "التاريخ" : "Date"}</th>
                      <th>{ar ? "المنتجات" : "Products"}</th>
                      <th>{ar ? "الإجمالي" : "Total"}</th>
                      <th>{ar ? "الحالة" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.number}>
                        <td>#{o.number}</td>
                        <td>{date(o.placedAt, locale)}</td>
                        <td>
                          {o.items
                            .map(
                              (i) =>
                                `${localized(i.title, locale)} × ${i.quantity}`,
                            )
                            .join("، ")}
                        </td>
                        <td>{money(o.total, locale)}</td>
                        <td>
                          <Status
                            status={o.status}
                            cancelledBy={o.cancelledBy}
                            locale={locale}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

// Manual deletion (Super Admin), from the customer's row. The account, its
// saved addresses and bag go; every order stays in Orders and Sales history
// with the buyer's details.
// A new password chosen by staff for a customer who forgot theirs. The
// customer asks on WhatsApp; staff check the number matches the account.
function CustomerPassword({
  locale,
  customer,
  close,
}: {
  locale: Locale;
  customer: CustomerRow;
  close: () => void;
}) {
  const ar = locale === "ar";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const name = fullName(customer) || customer.email || "";
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close, busy]);
  const suggest = () => {
    // Easy to read out and type: no 0/O, 1/l/I.
    const letters = "abcdefghjkmnpqrstuvwxyz";
    const digits = "23456789";
    const pick = (set: string, n: number) =>
      Array.from(
        crypto.getRandomValues(new Uint32Array(n)),
        (v) => set[v % set.length],
      ).join("");
    setPassword(`Kent-${pick(letters, 4)}${pick(digits, 4)}`);
    setError("");
  };
  const focusBox = useModalFocus<HTMLDivElement>();
  return (
    <div
      className={styles.modalBackdrop}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}
    >
      <div
        className={styles.confirmBox}
        ref={focusBox}
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-password-title"
      >
        <h2 id="customer-password-title">
          {ar ? `كلمة مرور جديدة لـ ${name}` : `New password for ${name}`}
        </h2>
        {saved ? (
          <>
            <p className="small">
              {ar
                ? "تم حفظ كلمة المرور الجديدة. أرسلها إلى العميل على واتساب، ويمكنه تغييرها من «الملف الشخصي»."
                : "The new password is saved. Send it to the customer on WhatsApp; they can change it in their profile."}
            </p>
            <p className={styles.passwordShown} dir="ltr">
              {saved}
            </p>
            <div className={styles.dangerActions}>
              <button type="button" className="button" onClick={close}>
                {ar ? "تم" : "Done"}
              </button>
            </div>
          </>
        ) : (
          <form
            className={styles.passwordForm}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              if (password.length < 8)
                return setError(
                  ar
                    ? "كلمة المرور يجب أن تكون 8 أحرف على الأقل."
                    : "The password must be at least 8 characters.",
                );
              setBusy(true);
              setError("");
              const r = await fetch(
                `/api/admin/customers/${customer.id}/password`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ password }),
                },
              ).catch(() => null);
              setBusy(false);
              if (r?.ok) return setSaved(password);
              setError(
                r?.status === 400
                  ? ar
                    ? "كلمة المرور ضعيفة أو شائعة. اختر كلمة أخرى."
                    : "This password is too weak or common. Choose another."
                  : r?.status === 403
                    ? ar
                      ? "ليست لديك صلاحية على العملاء."
                      : "You don't have access to customers."
                    : ar
                      ? "تعذر حفظ كلمة المرور. حاول مرة أخرى."
                      : "The password could not be saved. Try again.",
              );
            }}
          >
            <p className="small">
              {ar
                ? "تأكد أولًا أن العميل يراسلك من رقم الموبايل المسجّل في حسابه:"
                : "First check the customer is messaging you from the mobile number on their account:"}{" "}
              <strong dir="ltr">{customer.phone || "—"}</strong>
            </p>
            <label>
              {ar ? "كلمة المرور الجديدة" : "New password"}
              <input
                ref={inputRef}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                value={password}
                aria-invalid={!!error}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
              />
            </label>
            <button type="button" className={styles.link} onClick={suggest}>
              {ar ? "اقترح كلمة مرور" : "Suggest a password"}
            </button>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className={styles.dangerActions}>
              <button className="button" disabled={busy}>
                {busy
                  ? ar
                    ? "جارٍ الحفظ…"
                    : "Saving…"
                  : ar
                    ? "حفظ كلمة المرور"
                    : "Save password"}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={close}
              >
                {ar ? "رجوع" : "Back"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function DeleteCustomer({
  locale,
  customer,
  close,
  done,
}: {
  locale: Locale;
  customer: CustomerRow;
  close: () => void;
  done: () => void;
}) {
  const ar = locale === "ar";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = fullName(customer) || customer.email || "";
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close, busy]);
  const focusBox = useModalFocus<HTMLDivElement>();
  return (
    <div
      className={styles.modalBackdrop}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}
    >
      <div
        className={`${styles.confirmBox} ${styles.danger}`}
        ref={focusBox}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-customer-title"
      >
        <h2 id="delete-customer-title">
          {ar ? `حذف العميل ${name}؟` : `Delete ${name}?`}
        </h2>
        <ul className="small">
          <li>
            {ar
              ? "سيُغلق الحساب ولن يتمكن العميل من تسجيل الدخول به مرة أخرى، وستُحذف عناوينه المحفوظة."
              : "The account closes and can no longer sign in; saved addresses are removed."}
          </li>
          <li>
            {ar
              ? "تبقى طلباته في قائمة الطلبات وسجل المبيعات باسمه وبياناته."
              : "Their orders stay in Orders and Sales history with their details."}
          </li>
          <li>
            {ar
              ? "الحذف نهائي ويُسجَّل في سجل التعديلات."
              : "This cannot be undone and is recorded in the audit log."}
          </li>
        </ul>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className={styles.dangerActions}>
          <button
            type="button"
            className={`button ${styles.dangerConfirm}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              const r = await fetch(`/api/admin/customers/${customer.id}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "delete", confirm: true }),
              }).catch(() => null);
              setBusy(false);
              if (r?.ok) return done();
              setError(
                r?.status === 403
                  ? ar
                    ? "حذف العملاء متاح للمدير العام فقط."
                    : "Only the Super Admin can delete customers."
                  : ar
                    ? "تعذر حذف العميل. حاول مرة أخرى."
                    : "The customer could not be deleted. Try again.",
              );
            }}
          >
            {busy
              ? ar
                ? "جارٍ الحذف…"
                : "Deleting…"
              : ar
                ? "نعم، احذف العميل"
                : "Yes, delete the customer"}
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={close}
          >
            {ar ? "رجوع" : "Back"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Orders placed without an account (guest checkout).
function GuestTag({ ar }: { ar: boolean }) {
  const text = ar ? "زائر" : "Guest";
  return (
    <span
      className={styles.guestTag}
      title={ar ? "طلب بدون حساب (زائر)" : "Order placed without an account"}
    >
      <UserRoundX size={12} aria-hidden="true" />
      {text}
    </span>
  );
}
