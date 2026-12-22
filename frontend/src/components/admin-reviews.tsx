
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImageUp,
  Pencil,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import panel from "./admin-contact-settings.module.css";
import styles from "./admin-reviews.module.css";

type Review = {
  id: number;
  image: string;
  customerName: string;
  productName: string;
  visible: boolean;
  position: number;
};
type Payload = { enabled: boolean; reviews: Review[] };

const copy = {
  ar: {
    title: "آراء العملاء",
    description:
      "ارفع صور آراء عملائك (من واتساب أو غيره) لتظهر في الصفحة الرئيسية.",
    enabled: "إظهار قسم «آراء عملائنا» في المتجر",
    upload: "رفع صورة رأي",
    view: "عرض في المتجر",
    viewHint: "يظهر القسم في الصفحة الرئيسية بعد رفع رأي واحد ظاهر على الأقل.",
    dropTitle: "ارفع صورة رأي جديدة",
    dropHint: "PNG أو JPG أو WebP · حتى 5 ميجابايت",
    privacy: "قبل الرفع: أخفِ رقم العميل وصورته الشخصية من لقطة الشاشة.",
    customerName: "اسم العميل (اختياري)",
    productName: "المنتج (اختياري)",
    save: "حفظ",
    add: "إضافة الرأي",
    cancel: "إلغاء",
    edit: "تعديل",
    hide: "إخفاء",
    show: "إظهار",
    remove: "حذف",
    shown: "ظاهر",
    hidden: "مخفي",
    noName: "بدون اسم",
    earlier: "تقديم",
    later: "تأخير",
    confirmRemove: "حذف هذا الرأي نهائيًا؟",
    empty: "لا توجد آراء بعد. ارفع أول صورة رأي.",
    loading: "جارٍ تحميل الآراء…",
    load: "تعذّر تحميل الآراء.",
    retry: "إعادة المحاولة",
    uploading: "جارٍ الرفع…",
    errors: {
      size: "حجم الصورة يجب ألا يتجاوز 5 ميجابايت.",
      type: "الصورة يجب أن تكون PNG أو JPG أو WebP.",
      read: "تعذّرت قراءة الصورة. جرّب صورة أخرى.",
      save: "تعذّر الحفظ. حاول مرة أخرى.",
    },
    newReview: "رأي جديد",
    editReview: "تعديل الرأي",
  },
  en: {
    title: "Customer reviews",
    description:
      "Upload screenshots of customer reviews (from WhatsApp or elsewhere) to show on the home page.",
    enabled: "Show the “Customer reviews” section in the store",
    upload: "Upload review",
    view: "View in store",
    viewHint:
      "The section appears on the home page once at least one review is shown.",
    dropTitle: "Upload a new review",
    dropHint: "PNG, JPG or WebP · up to 5 MB",
    privacy:
      "Before uploading, hide the customer's number and profile photo in the screenshot.",
    customerName: "Customer name (optional)",
    productName: "Product (optional)",
    save: "Save",
    add: "Add review",
    cancel: "Cancel",
    edit: "Edit",
    hide: "Hide",
    show: "Show",
    remove: "Delete",
    shown: "Shown",
    hidden: "Hidden",
    noName: "No name",
    earlier: "Move earlier",
    later: "Move later",
    confirmRemove: "Delete this review permanently?",
    empty: "No reviews yet. Upload the first one.",
    loading: "Loading reviews…",
    load: "Reviews could not be loaded.",
    retry: "Try again",
    uploading: "Uploading…",
    errors: {
      size: "The image must be 5 MB or less.",
      type: "The image must be PNG, JPG or WebP.",
      read: "The image could not be read. Try another one.",
      save: "Could not save. Try again.",
    },
    newReview: "New review",
    editReview: "Edit review",
  },
};

const endpoint = "/api/admin/reviews";
const maxBytes = 5 * 1024 * 1024;
const accepted = ["image/png", "image/jpeg", "image/webp"];

type Draft = {
  id?: number;
  file?: File;
  preview: string;
  customerName: string;
  productName: string;
};

export function AdminReviews({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const ar = locale === "ar";
  const [data, setData] = useState<Payload | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Payload) => setData(d))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (draft && !box.open) box.showModal();
    if (!draft && box.open) box.close();
  }, [draft]);

  async function call(url: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, init);
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const key = body?.error as keyof typeof t.errors;
        setError(t.errors[key] ?? t.errors.save);
        return false;
      }
      setData(body);
      return true;
    } catch {
      setError(t.errors.save);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const json = (method: string, body?: unknown): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  function choose(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (!accepted.includes(file.type)) return setError(t.errors.type);
    if (file.size > maxBytes) return setError(t.errors.size);
    setError(null);
    setDraft({
      file,
      preview: URL.createObjectURL(file),
      customerName: "",
      productName: "",
    });
  }

  function closeDraft() {
    if (draft?.file) URL.revokeObjectURL(draft.preview);
    setDraft(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    let ok: boolean;
    if (draft.id) {
      ok = await call(
        `${endpoint}/${draft.id}`,
        json("PUT", {
          customerName: draft.customerName,
          productName: draft.productName,
        }),
      );
    } else {
      const form = new FormData();
      form.set("image", draft.file!);
      form.set("customerName", draft.customerName);
      form.set("productName", draft.productName);
      ok = await call(endpoint, { method: "POST", body: form });
    }
    if (ok) closeDraft();
  }

  const reviews = data?.reviews ?? [];

  return (
    <section className={panel.panel} aria-labelledby="reviews-settings-heading">
      <header className={`${panel.panelHeader} ${styles.header}`}>
        <span className={panel.icon}>
          <Star size={22} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div>
          <h2 id="reviews-settings-heading">{t.title}</h2>
          <p>{t.description}</p>
        </div>
        {data && (
          <a
            className={styles.view}
            href="/ar#reviews"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.view}
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        )}
        {data && (
          <button
            type="button"
            className={styles.upload}
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <ImageUp size={17} aria-hidden="true" />
            {t.upload}
          </button>
        )}
      </header>
      <input
        ref={input}
        type="file"
        accept={accepted.join(",")}
        className={styles.file}
        aria-label={t.upload}
        tabIndex={-1}
        onChange={(e) => choose(e.target.files?.[0])}
      />
      {loadError && (
        <div className={panel.notice}>
          <p className="error" role="alert">
            {t.load}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setLoadError(false);
              setRetry((n) => n + 1);
            }}
          >
            {t.retry}
          </button>
        </div>
      )}
      {!data && !loadError && (
        <AdminSkeleton kind="form" label={t.loading} className={panel.notice} />
      )}
      {data && (
        <div className={`${panel.body} ${styles.body}`}>
          <label className={panel.toggle}>
            {t.enabled}
            <span className={panel.switch}>
              <input
                type="checkbox"
                checked={data.enabled}
                disabled={busy}
                onChange={(e) =>
                  void call(
                    endpoint,
                    json("PUT", { enabled: e.target.checked }),
                  )
                }
              />
              <span className={panel.track} aria-hidden="true" />
            </span>
          </label>
          <p className={styles.privacy}>{t.privacy}</p>
          {(!data.enabled || !reviews.some((r) => r.visible)) && (
            <p className={styles.empty}>{t.viewHint}</p>
          )}
          {error && !draft && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <ul className={styles.grid}>
            {reviews.map((review, index) => {
              const Earlier = ar ? ChevronRight : ChevronLeft;
              const Later = ar ? ChevronLeft : ChevronRight;
              return (
                <li
                  key={review.id}
                  className={`${styles.item} ${review.visible ? "" : styles.itemHidden}`}
                >
                  <a
                    className={styles.shot}
                    href={`/review-images/${review.image}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {}
                    <img
                      src={`/review-images/${review.image}`}
                      alt={review.customerName || t.noName}
                    />
                    <span className={styles.number}>{index + 1}</span>
                    <span
                      className={`${styles.badge} ${review.visible ? "" : styles.badgeOff}`}
                    >
                      {review.visible ? t.shown : t.hidden}
                    </span>
                  </a>
                  <div className={styles.meta}>
                    <strong>{review.customerName || t.noName}</strong>
                    <span>{review.productName || "—"}</span>
                  </div>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setDraft({
                          id: review.id,
                          preview: `/review-images/${review.image}`,
                          customerName: review.customerName,
                          productName: review.productName,
                        })
                      }
                    >
                      <Pencil size={13} aria-hidden="true" />
                      {t.edit}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void call(
                          `${endpoint}/${review.id}`,
                          json("PUT", { visible: !review.visible }),
                        )
                      }
                    >
                      {review.visible ? (
                        <EyeOff size={13} aria-hidden="true" />
                      ) : (
                        <Eye size={13} aria-hidden="true" />
                      )}
                      {review.visible ? t.hide : t.show}
                    </button>
                    <button
                      type="button"
                      className={styles.remove}
                      disabled={busy}
                      aria-label={`${t.remove} ${review.customerName || index + 1}`}
                      onClick={() => {
                        if (window.confirm(t.confirmRemove))
                          void call(`${endpoint}/${review.id}`, json("DELETE"));
                      }}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                  <div className={styles.order}>
                    <button
                      type="button"
                      aria-label={t.earlier}
                      title={t.earlier}
                      disabled={busy || index === 0}
                      onClick={() =>
                        void call(
                          `${endpoint}/${review.id}/move`,
                          json("POST", { direction: "earlier" }),
                        )
                      }
                    >
                      <Earlier size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.later}
                      title={t.later}
                      disabled={busy || index === reviews.length - 1}
                      onClick={() =>
                        void call(
                          `${endpoint}/${review.id}/move`,
                          json("POST", { direction: "later" }),
                        )
                      }
                    >
                      <Later size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                className={styles.drop}
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                <ImageUp size={26} aria-hidden="true" />
                <strong>{t.dropTitle}</strong>
                <span>{t.dropHint}</span>
              </button>
            </li>
          </ul>
          {reviews.length === 0 && <p className={styles.empty}>{t.empty}</p>}
        </div>
      )}
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="review-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDraft();
        }}
      >
        {draft && (
          <form onSubmit={submit} className={styles.sheet}>
            <header>
              <h2 id="review-dialog-title">
                {draft.id ? t.editReview : t.newReview}
              </h2>
              <button
                type="button"
                className={styles.close}
                aria-label={t.cancel}
                onClick={closeDraft}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <div className={styles.sheetBody}>
              {}
              <img src={draft.preview} alt="" className={styles.preview} />
              <div className={styles.fields}>
                <label>
                  {t.customerName}
                  <input
                    value={draft.customerName}
                    maxLength={100}
                    onChange={(e) =>
                      setDraft({ ...draft, customerName: e.target.value })
                    }
                  />
                </label>
                <label>
                  {t.productName}
                  <input
                    value={draft.productName}
                    maxLength={150}
                    onChange={(e) =>
                      setDraft({ ...draft, productName: e.target.value })
                    }
                  />
                </label>
                {!draft.id && <p className={styles.privacy}>{t.privacy}</p>}
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </div>
            <footer>
              <button
                type="button"
                className={styles.cancel}
                onClick={closeDraft}
              >
                {t.cancel}
              </button>
              <button type="submit" className={styles.submit} disabled={busy}>
                {busy ? t.uploading : draft.id ? t.save : t.add}
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </section>
  );
}
