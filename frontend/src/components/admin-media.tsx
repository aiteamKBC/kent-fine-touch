"use client";
import {
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
} from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ImagePlus,
  Link2,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Ruler,
  Square,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import {
  arrangeImages,
  maxUploadBytes,
  thumbnailUrl,
  uploadTypes,
  type MediaKind,
  type ProductImage,
} from "@/lib/media/images";
import { useSortableGrid } from "./use-sortable-grid";
import styles from "./admin-media.module.css";

const copy = {
  ar: {
    product: "صور المنتج",
    dimensions: "صور المقاسات",
    productHint:
      "الصورة الأولى هي الصورة الرئيسية في المتجر. اسحب البطاقات لإعادة ترتيبها.",
    dimensionsHint:
      "رسومات الأبعاد والمقاسات. لا تصبح صورة رئيسية طالما توجد صور للمنتج.",
    upload: "رفع صور",
    addUrl: "إضافة من رابط",
    drop: "اسحب الصور وأفلتها هنا",
    choose: "أو اختر من جهازك",
    formats: "JPG أو PNG أو WebP أو HEIC · حتى 10 ميجابايت للصورة",
    main: "الصورة الرئيسية",
    setMain: "تعيين كصورة رئيسية",
    toDimensions: "نقل إلى صور المقاسات",
    toProduct: "نقل إلى صور المنتج",
    replace: "استبدال الصورة",
    preview: "عرض بملء الشاشة",
    remove: "حذف الصورة",
    alt: "النص البديل",
    altPlaceholder: "وصف قصير للصورة",
    select: "تحديد الصورة",
    selectAll: "تحديد الكل",
    selected: (n: number) => `تم تحديد ${n}`,
    deleteSelected: "حذف المحدد",
    clear: "إلغاء التحديد",
    confirmDelete: (n: number) =>
      `حذف ${n} ${n === 1 ? "صورة" : "صور"} من هذا المنتج؟ لن يتم الحذف نهائيًا إلا بعد حفظ المنتج.`,
    uploading: "جارٍ الرفع",
    retry: "إعادة المحاولة",
    dismiss: "إغلاق",
    errType: "الصيغة غير مدعومة. استخدم JPG أو PNG أو WebP أو HEIC.",
    errSize: "حجم الصورة أكبر من 10 ميجابايت.",
    errNetwork: "تعذر الرفع. تحقق من الاتصال وحاول مرة أخرى.",
    duplicate: "هذه الصورة موجودة بالفعل في المنتج.",
    urlLabel: "رابط صورة HTTPS",
    add: "إضافة",
    cancel: "إلغاء",
    urlInvalid: "أدخل رابط صورة يبدأ بـ https://",
    empty: "لا توجد صور في هذا القسم بعد.",
    close: "إغلاق",
    previous: "الصورة السابقة",
    next: "الصورة التالية",
    of: (a: number, b: number) => `${a} من ${b}`,
    sortable: "صورة قابلة لإعادة الترتيب",
    grabbed: (p: number, t: number) =>
      `تم التقاط الصورة، الموضع ${p} من ${t}. استخدم الأسهم للنقل ثم مسافة للإفلات.`,
    moved: (p: number, t: number) => `الموضع ${p} من ${t}`,
    dropped: (p: number, t: number) => `تم وضع الصورة في الموضع ${p} من ${t}`,
    cancelled: "تم إلغاء النقل",
    // Arabic counting; zero is spelled out so "0" is never read as "٥".
    count: (n: number) =>
      n === 0
        ? "لا توجد صور"
        : n === 1
          ? "صورة واحدة"
          : n === 2
            ? "صورتان"
            : n <= 10
              ? `${n} صور`
              : `${n} صورة`,
  },
  en: {
    product: "Product images",
    dimensions: "Dimension images",
    productHint:
      "The first image is the storefront's main image. Drag cards to reorder.",
    dimensionsHint:
      "Size and measurement drawings. Never the main image while product images exist.",
    upload: "Upload images",
    addUrl: "Add from URL",
    drop: "Drag and drop images here",
    choose: "or choose from your device",
    formats: "JPG, PNG, WebP or HEIC · up to 10 MB each",
    main: "Main image",
    setMain: "Set as main image",
    toDimensions: "Move to dimension images",
    toProduct: "Move to product images",
    replace: "Replace image",
    preview: "View full screen",
    remove: "Remove image",
    alt: "Alt text",
    altPlaceholder: "Short description of the image",
    select: "Select image",
    selectAll: "Select all",
    selected: (n: number) => `${n} selected`,
    deleteSelected: "Delete selected",
    clear: "Clear selection",
    confirmDelete: (n: number) =>
      `Remove ${n} image${n === 1 ? "" : "s"} from this product? Nothing is removed for good until the product is saved.`,
    uploading: "Uploading",
    retry: "Retry",
    dismiss: "Dismiss",
    errType: "Unsupported format. Use JPG, PNG, WebP or HEIC.",
    errSize: "The image is larger than 10 MB.",
    errNetwork: "Upload failed. Check your connection and try again.",
    duplicate: "This image is already on the product.",
    urlLabel: "HTTPS image URL",
    add: "Add",
    cancel: "Cancel",
    urlInvalid: "Enter an image URL starting with https://",
    empty: "No images in this section yet.",
    close: "Close",
    previous: "Previous image",
    next: "Next image",
    of: (a: number, b: number) => `${a} of ${b}`,
    sortable: "Reorderable image",
    grabbed: (p: number, t: number) =>
      `Image picked up, position ${p} of ${t}. Use the arrow keys, then Space to drop.`,
    moved: (p: number, t: number) => `Position ${p} of ${t}`,
    dropped: (p: number, t: number) => `Image dropped at position ${p} of ${t}`,
    cancelled: "Move cancelled",
    count: (n: number) => `${n} image${n === 1 ? "" : "s"}`,
  },
};
type Copy = (typeof copy)["ar"];

type Job = {
  id: string;
  file: File;
  name: string;
  kind: MediaKind;
  replace?: string;
  preview: string;
  progress: number;
  // Selection order: parallel uploads still land in the order chosen.
  seq: number;
  error?: string;
};

// Applies a change to the latest images (uploads finish asynchronously).
// `renamed` reports a replaced image so variant references can follow it.
export type MediaUpdate = (
  update: (images: ProductImage[]) => ProductImage[],
  renamed?: { from: string; to: string },
) => void;

// iPhone HEIC photos are accepted too; the server stores them as JPG.
const heicTypes = ["image/heic", "image/heif"];
const accepted = [
  ...Object.keys(uploadTypes),
  ...heicTypes,
  ".heic",
  ".heif",
].join(",");
const isAccepted = (file: File) =>
  file.type in uploadTypes ||
  heicTypes.includes(file.type) ||
  /\.(hei[cf])$/i.test(file.name) ||
  (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name));

function upload(file: File, onProgress: (n: number) => void) {
  return new Promise<{ url: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/media");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const body = xhr.response as { url?: string; error?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.url)
        resolve({ url: body.url });
      else reject(new Error(body?.error || ""));
    };
    xhr.onerror = () => reject(new Error(""));
    const data = new FormData();
    data.append("file", file);
    xhr.send(data);
  });
}

export function MediaManager({
  locale,
  images,
  previews = {},
  onChange,
  onUploaded,
  disabled,
  compact = false,
}: {
  locale: Locale;
  images: ProductImage[];
  previews?: Record<string, string>;
  onChange: MediaUpdate;
  // Every file uploaded in this session (so dropped ones can be cleaned up).
  onUploaded?: (url: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const t = copy[locale];
  const [jobs, setJobs] = useState<Job[]>([]);
  const [picked, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [viewing, setViewing] = useState<number | null>(null);
  const active = useRef(0);
  const sequence = useRef(0);
  const placed = useRef(new Map<string, number>());
  // Latest images, for uploads that finish after later edits.
  const latest = useRef(images);
  useLayoutEffect(() => {
    latest.current = images;
  });
  const queue = useRef<Job[]>([]);
  const product = images.filter((i) => i.kind !== "dimensions");
  const dimensions = images.filter((i) => i.kind === "dimensions");
  const ordered = [...product, ...dimensions];
  // Selections of images that were removed meanwhile are ignored.
  const selected = new Set(
    ordered.map((i) => i.url).filter((u) => picked.has(u)),
  );

  const patchJob = (id: string, patch: Partial<Job>) =>
    setJobs((list) => list.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  const dropJob = (job: Job) => {
    URL.revokeObjectURL(job.preview);
    setJobs((list) => list.filter((j) => j.id !== job.id));
  };

  function pump() {
    while (active.current < 3 && queue.current.length) {
      const job = queue.current.shift()!;
      active.current++;
      upload(job.file, (progress) => patchJob(job.id, { progress }))
        .then(({ url }) => {
          dropJob(job);
          onUploaded?.(url);
          if (latest.current.some((i) => i.url === url)) {
            setNotice(`${job.name}: ${t.duplicate}`);
            return;
          }
          if (job.replace) {
            const from = job.replace;
            onChange(
              (list) => list.map((i) => (i.url === from ? { ...i, url } : i)),
              { from, to: url },
            );
            return;
          }
          onChange((list) => {
            if (list.some((i) => i.url === url)) return list;
            const next = { url, alt: "", position: 0, kind: job.kind };
            placed.current.set(url, job.seq);
            const insert = (section: ProductImage[]) => {
              // Before the first image from a later-chosen upload.
              const at = section.findIndex(
                (i) => (placed.current.get(i.url) ?? -1) > job.seq,
              );
              return at < 0
                ? [...section, next]
                : [...section.slice(0, at), next, ...section.slice(at)];
            };
            const p = list.filter((i) => i.kind !== "dimensions");
            const d = list.filter((i) => i.kind === "dimensions");
            return job.kind === "product"
              ? arrangeImages(insert(p), d)
              : arrangeImages(p, insert(d));
          });
        })
        .catch((e: Error) =>
          patchJob(job.id, { error: e.message || t.errNetwork, progress: 0 }),
        )
        .finally(() => {
          active.current--;
          pump();
        });
    }
  }

  function enqueue(
    files: FileList | File[],
    kind: MediaKind,
    replace?: string,
  ) {
    if (disabled) return;
    setNotice("");
    const added: Job[] = [];
    for (const file of Array.from(files)) {
      const job: Job = {
        id: crypto.randomUUID(),
        file,
        name: file.name,
        kind,
        replace,
        preview: URL.createObjectURL(file),
        progress: 0,
        seq: ++sequence.current,
      };
      if (!isAccepted(file)) job.error = t.errType;
      else if (file.size > maxUploadBytes) job.error = t.errSize;
      else queue.current.push(job);
      added.push(job);
      if (replace) break;
    }
    setJobs((list) => [...list, ...added]);
    pump();
  }
  function retry(job: Job) {
    const again = { ...job, error: undefined, progress: 0 };
    patchJob(job.id, { error: undefined, progress: 0 });
    queue.current.push(again);
    pump();
  }

  const setSection = (kind: MediaKind, urls: string[]) =>
    onChange((list) => {
      const byUrl = new Map(list.map((i) => [i.url, i]));
      const section = urls.map((u) => byUrl.get(u)!).filter(Boolean);
      const other = list.filter((i) =>
        kind === "product" ? i.kind === "dimensions" : i.kind !== "dimensions",
      );
      return kind === "product"
        ? arrangeImages(section, other)
        : arrangeImages(other, section);
    });
  const moveTo = (urls: string[], kind: MediaKind, first = false) =>
    onChange((list) => {
      const moving = new Set(urls);
      const picked = list.filter((i) => moving.has(i.url));
      const rest = list.filter((i) => !moving.has(i.url));
      const p = rest.filter((i) => i.kind !== "dimensions");
      const d = rest.filter((i) => i.kind === "dimensions");
      if (kind === "product")
        return arrangeImages(first ? [...picked, ...p] : [...p, ...picked], d);
      return arrangeImages(p, [...d, ...picked]);
    });
  const remove = (urls: string[]) =>
    onChange((list) => {
      const gone = new Set(urls);
      const rest = list.filter((i) => !gone.has(i.url));
      return arrangeImages(
        rest.filter((i) => i.kind !== "dimensions"),
        rest.filter((i) => i.kind === "dimensions"),
      );
    });
  const setAlt = (url: string, alt: string) =>
    onChange((list) => list.map((i) => (i.url === url ? { ...i, alt } : i)));
  const toggle = (url: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });

  // Files dropped anywhere in the manager never open in the browser tab.
  const guard = (e: ReactDragEvent) => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  };

  const chosen = [...selected];
  return (
    <div
      className={`${styles.manager} ${compact ? styles.compact : ""}`}
      onDragOver={guard}
      onDrop={guard}
    >
      <p className="sr-only" aria-live="assertive">
        {announcement}
      </p>
      {chosen.length > 0 && (
        <div
          className={styles.bulk}
          role="toolbar"
          aria-label={t.selected(chosen.length)}
        >
          <strong>{t.selected(chosen.length)}</strong>
          <button
            type="button"
            onClick={() => moveTo(chosen, "product")}
            disabled={disabled}
          >
            <ImagePlus size={16} aria-hidden="true" />
            {t.toProduct}
          </button>
          <button
            type="button"
            onClick={() => moveTo(chosen, "dimensions")}
            disabled={disabled}
          >
            <Ruler size={16} aria-hidden="true" />
            {t.toDimensions}
          </button>
          <button
            type="button"
            className={styles.danger}
            disabled={disabled}
            onClick={() => {
              if (window.confirm(t.confirmDelete(chosen.length))) {
                remove(chosen);
                setSelected(new Set());
              }
            }}
          >
            <Trash2 size={16} aria-hidden="true" />
            {t.deleteSelected}
          </button>
          <button type="button" onClick={() => setSelected(new Set())}>
            <X size={16} aria-hidden="true" />
            {t.clear}
          </button>
        </div>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          <AlertCircle size={16} aria-hidden="true" />
          {notice}
          <button
            type="button"
            aria-label={t.dismiss}
            onClick={() => setNotice("")}
          >
            <X size={14} />
          </button>
        </p>
      )}
      {(["product", "dimensions"] as const).map((kind) => (
        <Section
          key={kind}
          kind={kind}
          t={t}
          locale={locale}
          items={kind === "product" ? product : dimensions}
          jobs={jobs.filter((j) => j.kind === kind && !j.replace)}
          replacing={jobs.filter((j) => j.replace)}
          previews={previews}
          selected={selected}
          disabled={disabled}
          onReorder={(urls) => setSection(kind, urls)}
          onFiles={(files, replace) => enqueue(files, kind, replace)}
          onAddUrl={(url) => {
            if (images.some((i) => i.url === url)) {
              setNotice(t.duplicate);
              return;
            }
            onChange((list) =>
              arrangeImages(
                [
                  ...list.filter((i) => i.kind !== "dimensions"),
                  ...(kind === "product"
                    ? [{ url, alt: "", position: 0 }]
                    : []),
                ],
                [
                  ...list.filter((i) => i.kind === "dimensions"),
                  ...(kind === "dimensions"
                    ? [{ url, alt: "", position: 0 }]
                    : []),
                ],
              ),
            );
          }}
          onSetMain={(url) => moveTo([url], "product", true)}
          onMove={(url) =>
            moveTo([url], kind === "product" ? "dimensions" : "product")
          }
          onRemove={(url) => remove([url])}
          onAlt={setAlt}
          onToggle={toggle}
          onSelectAll={(urls, on) =>
            setSelected((s) => {
              const next = new Set(s);
              urls.forEach((u) => (on ? next.add(u) : next.delete(u)));
              return next;
            })
          }
          onView={(url) => setViewing(ordered.findIndex((i) => i.url === url))}
          onRetry={retry}
          onDismiss={dropJob}
          announce={setAnnouncement}
        />
      ))}
      {viewing !== null && ordered[viewing] && (
        <Lightbox
          t={t}
          locale={locale}
          images={ordered}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

function Section({
  kind,
  t,
  locale,
  items,
  jobs,
  replacing,
  previews,
  selected,
  disabled,
  onReorder,
  onFiles,
  onAddUrl,
  onSetMain,
  onMove,
  onRemove,
  onAlt,
  onToggle,
  onSelectAll,
  onView,
  onRetry,
  onDismiss,
  announce,
}: {
  kind: MediaKind;
  t: Copy;
  locale: Locale;
  items: ProductImage[];
  jobs: Job[];
  replacing: Job[];
  previews: Record<string, string>;
  selected: Set<string>;
  disabled?: boolean;
  onReorder: (urls: string[]) => void;
  onFiles: (files: FileList | File[], replace?: string) => void;
  onAddUrl: (url: string) => void;
  onSetMain: (url: string) => void;
  onMove: (url: string) => void;
  onRemove: (url: string) => void;
  onAlt: (url: string, alt: string) => void;
  onToggle: (url: string) => void;
  onSelectAll: (urls: string[], on: boolean) => void;
  onView: (url: string) => void;
  onRetry: (job: Job) => void;
  onDismiss: (job: Job) => void;
  announce: (message: string) => void;
}) {
  const rtl = locale === "ar";
  const urls = items.map((i) => i.url);
  const [over, setOver] = useState(false);
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef("");
  const { grid, drag, grabbed, itemProps } = useSortableGrid({
    ids: urls,
    onReorder,
    disabled,
    rtl,
    announce: (event, _id, position, total) =>
      announce(event === "cancelled" ? t.cancelled : t[event](position, total)),
  });
  const allSelected = urls.length > 0 && urls.every((u) => selected.has(u));
  const title = kind === "product" ? t.product : t.dimensions;
  const headingId = `media-${kind}`;
  const dragged = drag ? items.find((i) => i.url === drag.id) : undefined;

  const filesOver = (e: ReactDragEvent) =>
    e.dataTransfer.types.includes("Files");
  function addUrl() {
    const value = url.trim();
    if (!/^https:\/\/[^\s]+$/i.test(value)) {
      setUrlError(t.urlInvalid);
      return;
    }
    onAddUrl(value);
    setUrl("");
    setUrlError("");
    setAdding(false);
  }

  return (
    <section
      className={`${styles.section} ${over ? styles.over : ""}`}
      aria-labelledby={headingId}
      data-kind={kind}
      onDragEnter={(e) => filesOver(e) && setOver(true)}
      onDragOver={(e) => {
        if (!filesOver(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        if (!filesOver(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        onFiles(e.dataTransfer.files);
      }}
    >
      <header className={styles.head}>
        <div>
          <h4 id={headingId}>
            {kind === "product" ? (
              <ImagePlus size={18} aria-hidden="true" />
            ) : (
              <Ruler size={18} aria-hidden="true" />
            )}
            {title}
            <span className={styles.count}>{t.count(items.length)}</span>
          </h4>
          <p>{kind === "product" ? t.productHint : t.dimensionsHint}</p>
        </div>
        <div className={styles.headActions}>
          {items.length > 0 && (
            <button
              type="button"
              className={styles.ghostButton}
              aria-pressed={allSelected}
              onClick={() => onSelectAll(urls, !allSelected)}
            >
              {allSelected ? <CheckSquare size={16} /> : <Square size={16} />}
              {t.selectAll}
            </button>
          )}
          <button
            type="button"
            className={styles.ghostButton}
            onClick={() => setAdding((v) => !v)}
            aria-expanded={adding}
            disabled={disabled}
          >
            <Link2 size={16} aria-hidden="true" />
            {t.addUrl}
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => input.current?.click()}
            disabled={disabled}
          >
            <UploadCloud size={16} aria-hidden="true" />
            {t.upload}
          </button>
          <input
            ref={input}
            type="file"
            accept={accepted}
            multiple
            hidden
            aria-label={`${t.upload} – ${title}`}
            data-testid={`upload-${kind}`}
            onChange={(e) => {
              if (e.target.files?.length) onFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={replaceInput}
            type="file"
            accept={accepted}
            hidden
            aria-label={t.replace}
            data-testid={`replace-${kind}`}
            onChange={(e) => {
              if (e.target.files?.length)
                onFiles(e.target.files, replaceTarget.current);
              e.target.value = "";
            }}
          />
        </div>
      </header>
      {adding && (
        <div className={styles.urlForm}>
          <label>
            <span>{t.urlLabel}</span>
            <input
              type="url"
              dir="ltr"
              inputMode="url"
              placeholder="https://"
              value={url}
              autoFocus
              aria-invalid={Boolean(urlError)}
              onChange={(e) => {
                setUrl(e.target.value);
                setUrlError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addUrl();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setAdding(false);
                }
              }}
            />
          </label>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={addUrl}
          >
            {t.add}
          </button>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={() => setAdding(false)}
          >
            {t.cancel}
          </button>
          {urlError && (
            <p className={styles.fieldError} role="alert">
              {urlError}
            </p>
          )}
        </div>
      )}
      <ul
        ref={grid}
        className={`${styles.grid} ${drag ? styles.dragging : ""}`}
      >
        {items.map((image, index) => {
          const job = replacing.find((j) => j.replace === image.url);
          const isMain = kind === "product" && index === 0;
          const isSelected = selected.has(image.url);
          return (
            <li
              key={image.url}
              {...itemProps(image.url)}
              className={`${styles.card} ${drag?.id === image.url ? styles.placeholder : ""} ${grabbed?.id === image.url ? styles.grabbed : ""} ${isSelected ? styles.selected : ""}`}
              aria-roledescription={t.sortable}
              aria-label={`${image.alt || title} – ${index + 1}/${items.length}${isMain ? ` – ${t.main}` : ""}`}
            >
              <div className={styles.thumb}>
                <img
                  src={job ? job.preview : thumbnailUrl(image.url, previews)}
                  alt=""
                  loading="lazy"
                  draggable={false}
                />
                <label className={styles.check} title={t.select}>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggle(image.url)}
                    aria-label={`${t.select} ${index + 1}`}
                  />
                </label>
                {isMain && (
                  <span className={styles.mainBadge}>
                    <Star size={12} aria-hidden="true" />
                    {t.main}
                  </span>
                )}
                {!disabled && (
                  <span className={styles.grip} aria-hidden="true">
                    <GripVertical size={16} />
                  </span>
                )}
                <button
                  type="button"
                  className={styles.zoom}
                  aria-label={t.preview}
                  title={t.preview}
                  onClick={() => onView(image.url)}
                >
                  <Maximize2 size={15} />
                </button>
                {job && (
                  <JobOverlay
                    job={job}
                    t={t}
                    onRetry={onRetry}
                    onDismiss={onDismiss}
                  />
                )}
              </div>
              <label className={styles.alt}>
                <span>{t.alt}</span>
                <input
                  value={image.alt}
                  maxLength={400}
                  placeholder={t.altPlaceholder}
                  dir="auto"
                  onChange={(e) => onAlt(image.url, e.target.value)}
                />
              </label>
              <div className={styles.actions}>
                {kind === "product" ? (
                  <button
                    type="button"
                    aria-label={t.setMain}
                    title={t.setMain}
                    disabled={disabled || isMain}
                    onClick={() => onSetMain(image.url)}
                  >
                    <Star size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={t.setMain}
                    title={t.setMain}
                    disabled={disabled}
                    onClick={() => onSetMain(image.url)}
                  >
                    <Star size={16} />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={kind === "product" ? t.toDimensions : t.toProduct}
                  title={kind === "product" ? t.toDimensions : t.toProduct}
                  disabled={disabled}
                  onClick={() => onMove(image.url)}
                >
                  <ArrowLeftRight size={16} />
                </button>
                <button
                  type="button"
                  aria-label={t.replace}
                  title={t.replace}
                  disabled={disabled || Boolean(job)}
                  onClick={() => {
                    replaceTarget.current = image.url;
                    replaceInput.current?.click();
                  }}
                >
                  <RefreshCw size={16} />
                </button>
                <button
                  type="button"
                  className={styles.danger}
                  aria-label={t.remove}
                  title={t.remove}
                  disabled={disabled}
                  onClick={() => onRemove(image.url)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          );
        })}
        {jobs.map((job) => (
          <li
            key={job.id}
            className={`${styles.card} ${styles.pending}`}
            aria-busy={!job.error}
          >
            <div className={styles.thumb}>
              <img src={job.preview} alt="" />
              <JobOverlay
                job={job}
                t={t}
                onRetry={onRetry}
                onDismiss={onDismiss}
              />
            </div>
            <p className={styles.fileName} title={job.name} dir="auto">
              {job.name}
            </p>
          </li>
        ))}
        <li className={styles.dropTile}>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={disabled}
            aria-label={`${t.upload} – ${title}`}
          >
            <UploadCloud size={26} aria-hidden="true" />
            <strong>{t.drop}</strong>
            <span>{t.choose}</span>
            <small>{t.formats}</small>
          </button>
        </li>
      </ul>
      {items.length === 0 && jobs.length === 0 && (
        <p className={styles.empty}>{t.empty}</p>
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
          <div className={styles.thumb}>
            <img src={thumbnailUrl(dragged.url, previews)} alt="" />
          </div>
        </div>
      )}
    </section>
  );
}

function JobOverlay({
  job,
  t,
  onRetry,
  onDismiss,
}: {
  job: Job;
  t: Copy;
  onRetry: (job: Job) => void;
  onDismiss: (job: Job) => void;
}) {
  if (job.error)
    return (
      <div className={`${styles.overlay} ${styles.failed}`} role="alert">
        <AlertCircle size={20} aria-hidden="true" />
        <span>
          <bdi>{job.name}</bdi>: {job.error}
        </span>
        <div>
          {job.error !== t.errType && job.error !== t.errSize && (
            <button type="button" onClick={() => onRetry(job)}>
              <RotateCcw size={14} aria-hidden="true" />
              {t.retry}
            </button>
          )}
          <button type="button" onClick={() => onDismiss(job)}>
            <X size={14} aria-hidden="true" />
            {t.dismiss}
          </button>
        </div>
      </div>
    );
  return (
    <div className={styles.overlay}>
      <span>
        {t.uploading} {job.progress}%
      </span>
      <div
        className={styles.progress}
        role="progressbar"
        aria-label={`${t.uploading} ${job.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={job.progress}
      >
        <span style={{ width: `${job.progress}%` }} />
      </div>
    </div>
  );
}

function Lightbox({
  t,
  locale,
  images,
  index,
  onIndex,
  onClose,
}: {
  t: Copy;
  locale: Locale;
  images: ProductImage[];
  index: number;
  onIndex: (n: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const total = images.length;
  const go = (step: number) => onIndex((index + step + total) % total);
  const image = images[index];
  const rtl = locale === "ar";
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  return (
    <dialog
      ref={ref}
      className={styles.lightbox}
      dir={rtl ? "rtl" : "ltr"}
      aria-label={t.preview}
      // The viewer sits inside the product editor dialog: its Escape and
      // cancel must never reach the editor (which would discard edits).
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
        if (e.key === "ArrowRight") go(rtl ? -1 : 1);
        if (e.key === "ArrowLeft") go(rtl ? 1 : -1);
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <figure>
        <img src={image.url} alt={image.alt} />
        <figcaption>
          <span>
            {image.kind === "dimensions" ? t.dimensions : t.product} ·{" "}
            {t.of(index + 1, total)}
          </span>
          {image.alt && <bdi>{image.alt}</bdi>}
        </figcaption>
      </figure>
      <button
        type="button"
        className={styles.lbClose}
        onClick={onClose}
        aria-label={t.close}
        autoFocus
      >
        <X size={22} />
      </button>
      {total > 1 && (
        <>
          <button
            type="button"
            className={`${styles.lbNav} ${styles.lbPrev}`}
            onClick={() => go(-1)}
            aria-label={t.previous}
          >
            <Prev size={26} />
          </button>
          <button
            type="button"
            className={`${styles.lbNav} ${styles.lbNext}`}
            onClick={() => go(1)}
            aria-label={t.next}
          >
            <Next size={26} />
          </button>
        </>
      )}
    </dialog>
  );
}
