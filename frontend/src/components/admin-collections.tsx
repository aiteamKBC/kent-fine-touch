import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useRouter } from "@/lib/navigation";
import {
  ArrowDownWideNarrow,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  GripVertical,
  Layers3,
  Package,
  RotateCcw,
  Save,
} from "lucide-react";
import { categoryLabels, localized, money, type Locale } from "@/lib/model";
import type { CollectionKey } from "@/lib/collections";
import styles from "./admin-collections.module.css";
import { arabicCount } from "@/lib/localization/counts";

// Kept in step with lib/data.ts AdminCollection (server-only module).
export type CollectionItem = {
  id: string;
  title: { ar: string; en: string };
  status: "Active" | "Hidden";
  price: number | null;
  image: string | null;
};
export type CollectionData = {
  key: CollectionKey;
  items: CollectionItem[];
  saved: { updatedAt: string; updatedBy: string } | null;
};

const copy = {
  ar: {
    title: "المجموعات",
    eyebrow: "ترتيب المتجر",
    intro:
      "رتّب منتجات كل مجموعة كما تريد أن يراها العملاء. يُطبَّق الترتيب على صفحة الفئة وأقسام الصفحة الرئيسية.",
    products: "منتج",
    active: "نشط",
    hidden: "مخفي",
    manual: "ترتيب يدوي محفوظ",
    automatic: "الترتيب الافتراضي: الأعلى سعرًا",
    manage: "إدارة الترتيب",
    back: "المجموعات",
    save: "حفظ الترتيب",
    cancel: "إلغاء التغييرات",
    byPrice: "رتّب حسب السعر",
    unsaved: "تغييرات غير محفوظة",
    savedAt: "آخر حفظ",
    noPrice: "بدون سعر",
    position: "الموضع",
    hiddenNote: "لا يظهر للعملاء",
    empty: "لا توجد منتجات في هذه المجموعة.",
    leave: "لديك تغييرات غير محفوظة في ترتيب المجموعة. هل تريد تجاهلها؟",
    saved: "تم حفظ ترتيب المجموعة",
    error: "تعذّر حفظ الترتيب",
    readOnly: "لا تملك صلاحية تعديل ترتيب المجموعات.",
    help: "اسحب أي بطاقة إلى موضعها الجديد. بلوحة المفاتيح: ركّز على البطاقة واضغط مسافة لالتقاطها، ثم الأسهم للنقل، ثم مسافة للإفلات أو Esc للإلغاء.",
    grabbed: (n: string, i: number, total: number) =>
      `التُقط ${n}. الموضع ${i} من ${total}.`,
    moved: (n: string, i: number, total: number) =>
      `${n}: الموضع ${i} من ${total}.`,
    dropped: (n: string, i: number, total: number) =>
      `أُفلت ${n} في الموضع ${i} من ${total}.`,
    cancelled: "أُلغي النقل.",
    sortable: "بطاقة قابلة للسحب",
  },
  en: {
    title: "Collections",
    eyebrow: "STOREFRONT ORDER",
    intro:
      "Arrange each collection's products the way customers should see them. The order applies to the category page and homepage sections.",
    products: "products",
    active: "Active",
    hidden: "Hidden",
    manual: "Manual order saved",
    automatic: "Default order: highest price first",
    manage: "Manage order",
    back: "Collections",
    save: "Save order",
    cancel: "Discard changes",
    byPrice: "Sort by price",
    unsaved: "Unsaved changes",
    savedAt: "Last saved",
    noPrice: "No price",
    position: "Position",
    hiddenNote: "Not shown to customers",
    empty: "This collection has no products.",
    leave: "You have unsaved changes to this collection's order. Discard them?",
    saved: "Collection order saved",
    error: "The order could not be saved",
    readOnly: "You do not have permission to change collection order.",
    help: "Drag any card to its new position. With a keyboard: focus a card, press Space to pick it up, use the arrow keys to move it, then Space to drop or Esc to cancel.",
    grabbed: (n: string, i: number, total: number) =>
      `Picked up ${n}. Position ${i} of ${total}.`,
    moved: (n: string, i: number, total: number) =>
      `${n}: position ${i} of ${total}.`,
    dropped: (n: string, i: number, total: number) =>
      `Dropped ${n} at position ${i} of ${total}.`,
    cancelled: "Move cancelled.",
    sortable: "draggable card",
  },
} as const;

const move = (list: string[], from: number, to: number) => {
  const next = [...list];
  const [id] = next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
};

export function AdminCollections({
  locale,
  collections,
  canEdit,
  setDirty,
  notify,
}: {
  locale: Locale;
  collections: CollectionData[];
  canEdit: boolean;
  setDirty: (dirty: boolean) => void;
  notify: (message: string) => void;
}) {
  const t = copy[locale];
  const [open, setOpen] = useState<CollectionKey | null>(null);
  // Opening or leaving a collection starts at the top of the page, before it
  // is drawn: on phones the overview is long, and the editor would otherwise
  // open scrolled past its own cards.
  const opened = useRef(false);
  useLayoutEffect(() => {
    if (opened.current) window.scrollTo({ top: 0, behavior: "instant" });
    opened.current = true;
  }, [open]);
  const current = collections.find((c) => c.key === open);
  if (current)
    return (
      <CollectionEditor
        // A successful save refreshes the data; a new key resets the editor.
        key={`${current.key}:${current.saved?.updatedAt ?? "default"}`}
        collection={current}
        locale={locale}
        canEdit={canEdit}
        setDirty={setDirty}
        notify={notify}
        back={() => setOpen(null)}
      />
    );
  return (
    <div className="admin-content">
      <div className="admin-title">
        <div>
          <span className="eyebrow orange">{t.eyebrow}</span>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
        </div>
      </div>
      <ul className={styles.overview}>
        {collections.map((c) => {
          const active = c.items.filter((i) => i.status === "Active").length;
          // One cover, chosen like the storefront's collection cards: the
          // first visible product in the collection's order that has a photo.
          const cover =
            c.items.find((i) => i.status === "Active" && i.image) ??
            c.items.find((i) => i.image);
          return (
            <li key={c.key}>
              <button
                type="button"
                className={styles.collectionCard}
                onClick={() => setOpen(c.key)}
              >
                <span className={styles.cover} aria-hidden="true">
                  {cover ? (
                    <img src={cover.image!} alt="" loading="lazy" />
                  ) : (
                    <Package size={40} />
                  )}
                </span>
                <span className={styles.total}>
                  {locale === "ar"
                    ? arabicCount(c.items.length, "product")
                    : `${c.items.length} ${t.products}`}
                </span>
                <span className={styles.collectionBody}>
                  <strong>{categoryLabels[c.key][locale]}</strong>
                  <span className={styles.counts}>
                    <span className={styles.countActive}>
                      {t.active} {active}
                    </span>
                    <span className={styles.countHidden}>
                      {t.hidden} {c.items.length - active}
                    </span>
                  </span>
                  <span
                    className={`${styles.badge} ${c.saved ? styles.badgeManual : ""}`}
                  >
                    <ArrowDownWideNarrow size={13} aria-hidden="true" />
                    {c.saved ? t.manual : t.automatic}
                  </span>
                </span>
                <span className={styles.manage}>
                  <span>
                    <Layers3 size={16} aria-hidden="true" />
                    {t.manage}
                  </span>
                  {locale === "ar" ? (
                    <ChevronLeft size={17} aria-hidden="true" />
                  ) : (
                    <ChevronRight size={17} aria-hidden="true" />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type Drag = {
  id: string;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
};

function CollectionEditor({
  collection,
  locale,
  canEdit,
  setDirty,
  notify,
  back,
}: {
  collection: CollectionData;
  locale: Locale;
  canEdit: boolean;
  setDirty: (dirty: boolean) => void;
  notify: (message: string) => void;
  back: () => void;
}) {
  const t = copy[locale];
  const rtl = locale === "ar";
  const router = useRouter();
  // Only what customers see is arranged here. Hidden products keep their
  // saved relative order and are appended on save so the order stays complete.
  const visible = collection.items.filter((i) => i.status === "Active");
  const hiddenIds = collection.items
    .filter((i) => i.status !== "Active")
    .map((i) => i.id);
  const initial = visible.map((i) => i.id);
  const items = new Map(visible.map((i) => [i.id, i]));
  const [order, setOrder] = useState(initial);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [grabbed, setGrabbed] = useState<{ id: string; from: number } | null>(
    null,
  );
  const [announcement, setAnnouncement] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = order.join("|") !== initial.join("|");
  const grid = useRef<HTMLUListElement>(null);
  const cards = useRef(new Map<string, HTMLLIElement>());
  const positions = useRef(new Map<string, { left: number; top: number }>());
  // Latest order for pointer handlers registered at drag start.
  const orderRef = useRef(order);
  useLayoutEffect(() => {
    orderRef.current = order;
  }, [order]);

  useEffect(() => {
    setDirty(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  // FLIP: cards slide from their previous layout position to the new one.
  // Layout offsets (not transformed rects) keep hit-testing stable.
  useLayoutEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    for (const [id, el] of cards.current) {
      const next = { left: el.offsetLeft, top: el.offsetTop };
      const prev = positions.current.get(id);
      positions.current.set(id, next);
      if (!prev || reduce) continue;
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (dx || dy)
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
          { duration: 240, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
        );
    }
  }, [order]);

  const name = (id: string) => localized(items.get(id)!.title, locale);

  // Index of the card under a viewport point, from layout boxes.
  const indexAt = (clientX: number, clientY: number) => {
    const box = grid.current?.getBoundingClientRect();
    if (!box) return -1;
    const x = clientX - box.left;
    const y = clientY - box.top;
    return orderRef.current.findIndex((id) => {
      const el = cards.current.get(id);
      return (
        el &&
        x >= el.offsetLeft &&
        x <= el.offsetLeft + el.offsetWidth &&
        y >= el.offsetTop &&
        y <= el.offsetTop + el.offsetHeight
      );
    });
  };

  function onPointerDown(e: ReactPointerEvent<HTMLLIElement>, id: string) {
    if (!canEdit || busy || e.button !== 0) return;
    const el = e.currentTarget;
    const startX = e.clientX;
    const startY = e.clientY;
    const touch = e.pointerType === "touch";
    let started = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let scrollFrame = 0;
    let lastY = startY;
    const preventScroll = (ev: TouchEvent) => ev.preventDefault();

    const begin = (x: number, y: number) => {
      started = true;
      const rect = el.getBoundingClientRect();
      setDrag({
        id,
        x,
        y,
        offsetX: startX - rect.left,
        offsetY: startY - rect.top,
        width: rect.width,
        height: rect.height,
      });
      document.body.style.userSelect = "none";
      document.addEventListener("touchmove", preventScroll, { passive: false });
      // Scroll the page while a card is held near the top or bottom edge.
      const edge = () => {
        if (lastY < 90) window.scrollBy(0, -14);
        else if (lastY > window.innerHeight - 90) window.scrollBy(0, 14);
        scrollFrame = requestAnimationFrame(edge);
      };
      scrollFrame = requestAnimationFrame(edge);
    };
    const moveTo = (x: number, y: number) => {
      lastY = y;
      setDrag((d) => (d ? { ...d, x, y } : d));
      const target = indexAt(x, y);
      const from = orderRef.current.indexOf(id);
      if (target >= 0 && target !== from)
        setOrder((o) => move(o, o.indexOf(id), target));
    };
    const onMove = (ev: PointerEvent) => {
      const distance = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!started) {
        // Touch: a long press picks the card up; moving first scrolls instead.
        if (touch) {
          if (distance > 8) finish();
          return;
        }
        if (distance < 5) return;
        begin(ev.clientX, ev.clientY);
      }
      moveTo(ev.clientX, ev.clientY);
    };
    const finish = () => {
      clearTimeout(timer);
      cancelAnimationFrame(scrollFrame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      document.removeEventListener("touchmove", preventScroll);
      document.body.style.userSelect = "";
      if (started) {
        const total = orderRef.current.length;
        setAnnouncement(
          t.dropped(name(id), orderRef.current.indexOf(id) + 1, total),
        );
      }
      setDrag(null);
    };
    if (touch)
      timer = setTimeout(() => {
        navigator.vibrate?.(10);
        begin(startX, startY);
      }, 260);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  // Cards per row, from the first row's layout.
  const columns = () => {
    const els = order.map((id) => cards.current.get(id)).filter(Boolean);
    const top = els[0]?.offsetTop;
    return Math.max(1, els.filter((el) => el!.offsetTop === top).length);
  };

  function onKeyDown(e: ReactKeyboardEvent<HTMLLIElement>, id: string) {
    if (!canEdit || busy) return;
    const index = order.indexOf(id);
    const total = order.length;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (grabbed) {
        setGrabbed(null);
        setAnnouncement(t.dropped(name(id), index + 1, total));
      } else {
        setGrabbed({ id, from: index });
        setAnnouncement(t.grabbed(name(id), index + 1, total));
      }
      return;
    }
    if (!grabbed || grabbed.id !== id) return;
    if (e.key === "Escape") {
      e.preventDefault();
      setOrder((o) => move(o, o.indexOf(id), grabbed.from));
      setGrabbed(null);
      setAnnouncement(t.cancelled);
      return;
    }
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
      ArrowDown: columns(),
      ArrowUp: -columns(),
    };
    if (!(e.key in step)) return;
    e.preventDefault();
    const to = Math.min(total - 1, Math.max(0, index + step[e.key]));
    if (to === index) return;
    setOrder((o) => move(o, index, to));
    setAnnouncement(t.moved(name(id), to + 1, total));
    // Keep focus on the moved card after React reorders the list.
    requestAnimationFrame(() => cards.current.get(id)?.focus());
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collection: collection.key,
          ids: [...order, ...hiddenIds],
          expected: collection.saved?.updatedAt ?? null,
        }),
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(result.error || t.error);
      setDirty(false);
      notify(t.saved);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  const sortByPrice = () =>
    setOrder(
      [...order].sort(
        (a, b) => (items.get(b)!.price ?? -1) - (items.get(a)!.price ?? -1),
      ),
    );
  const Back = rtl ? ChevronRight : ChevronLeft;
  const dragged = drag ? items.get(drag.id) : null;

  return (
    <div className={`admin-content ${styles.editor}`}>
      <button
        type="button"
        className={styles.back}
        onClick={() => {
          if (!dirty || window.confirm(t.leave)) back();
        }}
      >
        <Back size={18} aria-hidden="true" />
        {t.back}
      </button>
      <div className={styles.editorHead}>
        <div>
          <h1>
            {categoryLabels[collection.key][locale]}
            <span>{order.length}</span>
          </h1>
          <p className="muted small">
            {collection.saved
              ? `${t.savedAt}: ${new Date(
                  collection.saved.updatedAt,
                ).toLocaleString(
                  locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB",
                )}`
              : t.automatic}
          </p>
        </div>
        {canEdit && (
          <div className={styles.actions}>
            {dirty && (
              <span className={styles.unsaved} role="status">
                {t.unsaved}
              </span>
            )}
            <button
              type="button"
              className="button secondary"
              onClick={sortByPrice}
              disabled={busy || order.length < 2}
            >
              <ArrowDownWideNarrow size={17} aria-hidden="true" />
              {t.byPrice}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setOrder(initial);
                setGrabbed(null);
              }}
              disabled={!dirty || busy}
            >
              <RotateCcw size={17} aria-hidden="true" />
              {t.cancel}
            </button>
            <button
              type="button"
              className="button"
              onClick={save}
              disabled={!dirty || busy}
            >
              <Save size={17} aria-hidden="true" />
              {t.save}
            </button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p className={styles.help} id="collection-help">
        {canEdit ? t.help : t.readOnly}
      </p>
      <p className="sr-only" aria-live="assertive">
        {announcement}
      </p>
      {order.length ? (
        <ul
          ref={grid}
          className={`${styles.grid} ${drag ? styles.dragging : ""}`}
          aria-describedby="collection-help"
        >
          {order.map((id, index) => {
            const item = items.get(id)!;
            return (
              <li
                key={id}
                ref={(el) => {
                  if (el) cards.current.set(id, el);
                  else {
                    cards.current.delete(id);
                    positions.current.delete(id);
                  }
                }}
                className={`${styles.card} ${drag?.id === id ? styles.placeholder : ""} ${grabbed?.id === id ? styles.grabbed : ""}`}
                tabIndex={canEdit ? 0 : -1}
                aria-roledescription={t.sortable}
                aria-label={`${localized(item.title, locale)}, ${t.position} ${index + 1}`}
                data-id={id}
                onPointerDown={(e) => onPointerDown(e, id)}
                onKeyDown={(e) => onKeyDown(e, id)}
                onBlur={() => grabbed?.id === id && setGrabbed(null)}
              >
                <CardBody
                  item={item}
                  index={index}
                  locale={locale}
                  canEdit={canEdit}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-state">{t.empty}</div>
      )}
      {drag && dragged && (
        <div
          className={`${styles.card} ${styles.ghost}`}
          aria-hidden="true"
          style={{
            width: drag.width,
            height: drag.height,
            left: drag.x - drag.offsetX,
            top: drag.y - drag.offsetY,
          }}
        >
          <CardBody
            item={dragged}
            index={order.indexOf(drag.id)}
            locale={locale}
            canEdit
          />
        </div>
      )}
    </div>
  );
}

function CardBody({
  item,
  index,
  locale,
  canEdit,
}: {
  item: CollectionItem;
  index: number;
  locale: Locale;
  canEdit: boolean;
}) {
  const t = copy[locale];
  return (
    <>
      <span className={styles.position}>{index + 1}</span>
      {canEdit && (
        <span className={styles.grip} aria-hidden="true">
          <GripVertical size={18} />
        </span>
      )}
      <span className={styles.image}>
        {item.image ? (
          <img src={item.image} alt="" loading="lazy" draggable={false} />
        ) : (
          <Package size={34} aria-hidden="true" />
        )}
      </span>
      <span className={styles.meta}>
        <strong>{localized(item.title, locale)}</strong>
        <span className={styles.price}>
          {item.price !== null ? money(item.price, locale) : t.noPrice}
        </span>
        <span
          className={`${styles.status} ${item.status === "Active" ? styles.statusActive : styles.statusHidden}`}
        >
          {item.status === "Hidden" && <EyeOff size={13} aria-hidden="true" />}
          {item.status === "Active"
            ? t.active
            : `${t.hidden} · ${t.hiddenNote}`}
        </span>
      </span>
    </>
  );
}
