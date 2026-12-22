
import { useEffect, useState } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import { CreditCard, Search } from "lucide-react";
import { money, type Locale } from "@/lib/model";
import { paymentLabels } from "./store/account";
import styles from "./admin-payments.module.css";

export type PaymentAlert = { id: number; number: number; review: boolean };

export function usePaymentAlerts(enabled: boolean) {
  const [alerts, setAlerts] = useState<PaymentAlert[]>([]);
  const [latest, setLatest] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let previous: Set<number> | null = null;
    let polling = false;
    const abort = new AbortController();
    const poll = async () => {
      if (polling) return;
      polling = true;
      try {
        const response = await fetch("/api/admin/payments?alerts=1", {
          cache: "no-store",
          signal: abort.signal,
        });
        if (!response.ok) return;
        const { alerts: recent }: { alerts: PaymentAlert[] } =
          await response.json();
        if (abort.signal.aborted) return;
        if (previous) {
          const unseen = recent
            .filter((event) => !previous?.has(event.id))
            .reverse();
          if (unseen.length) setAlerts((current) => [...current, ...unseen]);
        }
        previous = new Set(recent.map((event) => event.id));
        setLatest(recent[0]?.id || 0);
      } catch {
        // Try again on the next poll.
      } finally {
        polling = false;
      }
    };
    void poll();
    const timer = window.setInterval(poll, 10000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [enabled]);
  return {
    next: enabled ? alerts[0] : undefined,
    latest,
    dismiss: () => setAlerts((current) => current.slice(1)),
  };
}

type PaymentRow = {
  id: number;
  number: number;
  date: string;
  method: string;
  amount: number;
  currency: string;
  status: keyof typeof statusLabels;
  reference: string;
};

const statusLabels = {
  succeeded: ["مدفوع", "Paid"],
  pending: ["بانتظار الدفع", "Awaiting payment"],
  failed: ["محاولة غير ناجحة", "Failed attempt"],
  expired: ["انتهت المهلة", "Expired"],
  cancelled: ["ملغي", "Cancelled"],
  review: ["يحتاج مراجعة", "Needs review"],
};

export function AdminPayments({
  locale,
  refreshKey,
  openOrder,
}: {
  locale: Locale;
  refreshKey: number;
  openOrder: (number: number) => void;
}) {
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    payments: PaymentRow[];
    hasMore: boolean;
  } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams({ page: String(page), q: query.trim() });
    const timer = window.setTimeout(
      async () => {
        try {
          const r = await fetch(`/api/admin/payments?${params}`, {
            cache: "no-store",
            signal: abort.signal,
          });
          if (!r.ok) throw new Error("Payments could not be loaded");
          const data = await r.json();
          if (!abort.signal.aborted) {
            setError(false);
            setResult(data);
          }
        } catch {
          if (!abort.signal.aborted) setError(true);
        }
      },
      query ? 220 : 0,
    );
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [page, query, refreshKey]);
  const date = new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  });
  return (
    <section className={styles.page}>
      <div className={styles.head}>
        <h1>
          <CreditCard size={25} aria-hidden="true" />
          {ar ? "المدفوعات" : "Payments"}
        </h1>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label={
              ar
                ? "ابحث برقم الطلب أو مرجع الدفع"
                : "Search by order number or payment reference"
            }
            placeholder={
              ar
                ? "رقم الطلب أو مرجع الدفع"
                : "Order number or payment reference"
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>
      {error ? (
        <p role="alert">
          {ar ? "تعذّر تحميل المدفوعات." : "Payments could not be loaded."}
        </p>
      ) : result?.payments.length ? (
        <>
          <div className={styles.table}>
            <table>
              <thead>
                <tr>
                  {(ar
                    ? [
                        "الطلب",
                        "الطريقة",
                        "المبلغ",
                        "الحالة",
                        "مرجع الدفع",
                        "التاريخ",
                      ]
                    : [
                        "Order",
                        "Method",
                        "Amount",
                        "Status",
                        "Payment reference",
                        "Date",
                      ]
                  ).map((heading) => (
                    <th scope="col" key={heading}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.payments.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <button
                        className={styles.order}
                        type="button"
                        onClick={() => openOrder(p.number)}
                      >
                        <bdi>#{p.number}</bdi>
                      </button>
                    </td>
                    <td>
                      {paymentLabels[p.method]?.[ar ? 0 : 1] ??
                        (p.method || "—")}
                    </td>
                    <td>
                      <strong>
                        {p.currency === "EGP"
                          ? money(p.amount, locale)
                          : `${p.amount} ${p.currency}`}
                      </strong>
                    </td>
                    <td>
                      <span className={styles.status} data-status={p.status}>
                        {statusLabels[p.status]?.[ar ? 0 : 1]}
                      </span>
                    </td>
                    <td>
                      <bdi>{p.reference || "—"}</bdi>
                    </td>
                    <td>{date.format(new Date(p.date))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(page > 1 || result.hasMore) && (
            <div className={styles.pages}>
              <button
                className="button secondary"
                type="button"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                {ar ? "السابق" : "Previous"}
              </button>
              <button
                className="button secondary"
                type="button"
                disabled={!result.hasMore}
                onClick={() => setPage(page + 1)}
              >
                {ar ? "التالي" : "Next"}
              </button>
            </div>
          )}
        </>
      ) : (
        result ? (
          <p role="status">{ar ? "لا توجد مدفوعات مطابقة." : "No matching payments."}</p>
        ) : (
          <AdminSkeleton kind="rows" label={ar ? "جارٍ تحميل المدفوعات…" : "Loading payments…"} />
        )
      )}
    </section>
  );
}
