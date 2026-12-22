
import { useEffect, useRef, useState } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import {
  ArrowUpRight,
  Clapperboard,
  Film,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import panel from "./admin-contact-settings.module.css";
import styles from "./admin-home-video.module.css";

type Settings = {
  video: string;
  title: string;
  eyebrow: string;
  subtitle: string;
  enabled: boolean;
};
type Texts = Pick<Settings, "title" | "eyebrow" | "subtitle">;
const textOf = (d: Settings): Texts => ({
  title: d.title ?? "",
  eyebrow: d.eyebrow ?? "",
  subtitle: d.subtitle ?? "",
});

const copy = {
  ar: {
    title: "فيديو الصفحة الرئيسية",
    description:
      "فيديو يظهر في الصفحة الرئيسية تحت «أطقم المكتب»، مثل فيديو ثلاثي الأبعاد لطقم.",
    enabled: "إظهار الفيديو في المتجر",
    upload: "رفع فيديو",
    replace: "استبدال الفيديو",
    remove: "حذف الفيديو",
    view: "عرض في المتجر",
    dropTitle: "ارفع فيديو للصفحة الرئيسية",
    dropHint: "MP4 أو WebM · حتى 100 ميجابايت",
    eyebrow: "سطر صغير فوق العنوان (اختياري)",
    eyebrowHint: "مثال: من ورشتنا إلى مكتبك",
    heading: "عنوان فوق الفيديو (اختياري)",
    headingHint:
      "ما بعد النقطتين «..» يظهر باللون البرتقالي، مثل: قطعة قطعة.. تكتمل أناقة مكتبك",
    subtitle: "جملة تحت العنوان (اختياري)",
    subtitleHint: "مثال: خشب طبيعي وجلد فاخر في كل تفصيلة.",
    saveTitle: "حفظ النصوص",
    saved: "تم الحفظ.",
    uploading: "جارٍ رفع الفيديو…",
    processing: "جارٍ حفظ الفيديو…",
    confirmRemove: "حذف فيديو الصفحة الرئيسية؟",
    loading: "جارٍ التحميل…",
    load: "تعذّر تحميل إعدادات الفيديو.",
    retry: "إعادة المحاولة",
    errors: {
      size: "حجم الفيديو يجب ألا يتجاوز 100 ميجابايت.",
      type: "الفيديو يجب أن يكون MP4 أو WebM.",
      mov: "صيغة MOV (فيديو الآيفون) غير مدعومة. حوّل الفيديو إلى MP4 ثم ارفعه.",
      codec:
        "هذا الفيديو بترميز H.265 (HEVC) الذي لا يعمل في كثير من المتصفحات. حوّله إلى MP4 بترميز H.264 ثم ارفعه.",
      network: "انقطع الرفع. تأكد من الاتصال وحاول مرة أخرى.",
      save: "تعذّر الحفظ. حاول مرة أخرى.",
    },
    help: {
      open: "طريقة التحويل",
      title: "تحويل الفيديو إلى صيغة مناسبة",
      intro:
        "بعض الفيديوهات، مثل فيديوهات الآيفون وبرامج التصميم ثلاثي الأبعاد، محفوظة بصيغة لا تعمل في كثير من المتصفحات. حوّل الفيديو مجانًا ببرنامج HandBrake ثم ارفعه مرة أخرى:",
      steps: [
        <>
          نزّل برنامج HandBrake من{" "}
          <a href="https://handbrake.fr" target="_blank" rel="noreferrer">
            handbrake.fr
          </a>{" "}
          وثبّته.
        </>,
        <>افتح الفيديو في البرنامج.</>,
        <>
          من قائمة <kbd>Preset</kbd> اختر <kbd>General</kbd> ثم{" "}
          <kbd>Fast 1080p30</kbd>.
        </>,
        <>
          في تبويب <kbd>Dimensions</kbd> اختر الجودة التي تريدها من{" "}
          <kbd>Resolution Limit</kbd>، مثل <kbd>1440p 2.5K</kbd> أو{" "}
          <kbd>1080p HD</kbd>، أو <kbd>None</kbd> للإبقاء على جودة الفيديو
          الأصلية.
        </>,
        <>
          في تبويب <kbd>Summary</kbd> اختر <kbd>Format: MP4</kbd> وفعّل{" "}
          <kbd>Web Optimized</kbd>.
        </>,
        <>
          اضغط <kbd>Start Encode</kbd>، ثم ارفع الملف الناتج هنا.
        </>,
      ],
      note: "يعمل الفيديو الناتج على جميع الأجهزة، ويكون حجمه أصغر بكثير غالبًا.",
      ok: "حسنًا",
      close: "إغلاق",
    },
  },
  en: {
    title: "Home page video",
    description:
      "A video shown on the home page under “Office sets”, such as a 3D render of a set.",
    enabled: "Show the video in the store",
    upload: "Upload video",
    replace: "Replace video",
    remove: "Delete video",
    view: "View in store",
    dropTitle: "Upload a home page video",
    dropHint: "MP4 or WebM · up to 100 MB",
    eyebrow: "Small line above the heading (optional)",
    eyebrowHint: "For example: From our workshop to your desk",
    heading: "Heading above the video (optional)",
    headingHint:
      "Words after “..” show in the accent colour, e.g. Piece by piece.. your desk complete",
    subtitle: "Sentence under the heading (optional)",
    subtitleHint: "For example: Natural wood and fine leather in every detail.",
    saveTitle: "Save texts",
    saved: "Saved.",
    uploading: "Uploading video…",
    processing: "Saving video…",
    confirmRemove: "Delete the home page video?",
    loading: "Loading…",
    load: "Video settings could not be loaded.",
    retry: "Try again",
    errors: {
      size: "The video must be 100 MB or less.",
      type: "The video must be MP4 or WebM.",
      mov: "MOV (iPhone video) is not supported. Convert it to MP4, then upload.",
      codec:
        "This video uses H.265 (HEVC), which many browsers cannot play. Convert it to MP4 with H.264, then upload.",
      network:
        "The upload was interrupted. Check the connection and try again.",
      save: "Could not save. Try again.",
    },
    help: {
      open: "How to convert",
      title: "Convert the video to a suitable format",
      intro:
        "Some videos, such as iPhone videos and 3D renders, are saved in a format many browsers cannot play. Convert the video for free with HandBrake, then upload it again:",
      steps: [
        <>
          Download HandBrake from{" "}
          <a href="https://handbrake.fr" target="_blank" rel="noreferrer">
            handbrake.fr
          </a>{" "}
          and install it.
        </>,
        <>Open the video in HandBrake.</>,
        <>
          Under <kbd>Preset</kbd>, choose <kbd>General</kbd> then{" "}
          <kbd>Fast 1080p30</kbd>.
        </>,
        <>
          In the <kbd>Dimensions</kbd> tab, pick the quality you want under{" "}
          <kbd>Resolution Limit</kbd>, such as <kbd>1440p 2.5K</kbd> or{" "}
          <kbd>1080p HD</kbd>, or <kbd>None</kbd> to keep the original
          quality.
        </>,
        <>
          In the <kbd>Summary</kbd> tab, choose <kbd>Format: MP4</kbd> and
          tick <kbd>Web Optimized</kbd>.
        </>,
        <>
          Click <kbd>Start Encode</kbd>, then upload the new file here.
        </>,
      ],
      note: "The converted video plays on every device and is usually much smaller.",
      ok: "OK",
      close: "Close",
    },
  },
};

const endpoint = "/api/admin/home-video";
const maxBytes = 100 * 1024 * 1024;
const accepted = ["video/mp4", "video/webm"];
// Windows sometimes reports no type for a video, so the extension counts too.
const extensions = /\.(mp4|m4v|webm)$/i;

export function AdminHomeVideo({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [data, setData] = useState<Settings | null>(null);
  const [texts, setTexts] = useState<Texts>({
    title: "",
    eyebrow: "",
    subtitle: "",
  });
  const title = texts.title;
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState<"upload" | "save" | null>(null);
  const [error, setErrorText] = useState<string | null>(null);
  // Refusals the conversion guide can fix (MOV, or H.265/HEVC MP4).
  const [convertible, setConvertible] = useState(false);
  const [help, setHelp] = useState(false);
  const helpDialog = useRef<HTMLDialogElement>(null);
  const setError = (text: string | null) => {
    setErrorText(text);
    setConvertible(false);
  };
  const refuse = (key: string | undefined) => {
    const known = key && Object.hasOwn(t.errors, key);
    setErrorText(known ? t.errors[key as keyof typeof t.errors] : t.errors.save);
    const fixable = key === "codec" || key === "mov";
    setConvertible(fixable);
    if (fixable) setHelp(true);
  };
  const [saved, setSaved] = useState(false);
  const [upload, setUpload] = useState<{
    name: string;
    percent: number;
  } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Settings) => {
        setData(d);
        setTexts(textOf(d));
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    const box = helpDialog.current;
    if (!box) return;
    if (help && !box.open) box.showModal();
    if (!help && box.open) box.close();
  }, [help]);

  async function send(init: RequestInit, kind: "upload" | "save") {
    setBusy(kind);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch(endpoint, init);
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const key = body?.error as keyof typeof t.errors;
        setError(t.errors[key] ?? t.errors.save);
        return;
      }
      setData(body);
      setTexts(textOf(body));
      setSaved(true);
    } catch {
      setError(t.errors.save);
    } finally {
      setBusy(null);
    }
  }

  function choose(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    setSaved(false);
    if (/\.mov$/i.test(file.name) || file.type === "video/quicktime")
      return refuse("mov");
    if (!accepted.includes(file.type) && !extensions.test(file.name))
      return setError(t.errors.type);
    if (file.size > maxBytes) return setError(t.errors.size);
    // XMLHttpRequest, unlike fetch, reports upload progress.
    const request = new XMLHttpRequest();
    setBusy("upload");
    setError(null);
    setUpload({ name: file.name, percent: 0 });
    request.upload.onprogress = (e) => {
      if (e.lengthComputable)
        setUpload({
          name: file.name,
          percent: Math.round((e.loaded / e.total) * 100),
        });
    };
    const done = () => {
      setBusy(null);
      setUpload(null);
    };
    request.onload = () => {
      let body: (Settings & { error?: string }) | null = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {}
      if (request.status >= 200 && request.status < 300 && body) {
        setData(body);
        setTexts(textOf(body));
        setSaved(true);
      } else {
        refuse(body?.error);
      }
      done();
    };
    request.onerror = () => {
      setError(t.errors.network);
      done();
    };
    request.open("POST", endpoint);
    request.setRequestHeader("X-Video-Title", encodeURIComponent(title));
    request.send(file);
  }

  const uploadBox = upload && (
    <div className={styles.progress} role="status">
      <div className={styles.progressText}>
        <strong>{upload.percent < 100 ? t.uploading : t.processing}</strong>
        <bdi>{upload.name}</bdi>
        <span>{upload.percent}%</span>
      </div>
      <div
        className={styles.bar}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={upload.percent}
        aria-label={t.uploading}
      >
        <span style={{ inlineSize: `${upload.percent}%` }} />
      </div>
    </div>
  );
  const errorBox = error && (
    <p className="error" role="alert">
      {error}
      {convertible && (
        <button
          type="button"
          className={styles.helpLink}
          onClick={() => setHelp(true)}
        >
          {t.help.open}
        </button>
      )}
    </p>
  );
  const helpBox = (
    <dialog
      ref={helpDialog}
      className={styles.dialog}
      aria-labelledby="video-help-title"
      onClose={() => setHelp(false)}
    >
      <header>
        <h2 id="video-help-title">{t.help.title}</h2>
        <button
          type="button"
          className={styles.close}
          aria-label={t.help.close}
          onClick={() => setHelp(false)}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.helpBody}>
        <p>{t.help.intro}</p>
        <ol>
          {t.help.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        <p>{t.help.note}</p>
      </div>
      <footer>
        <button
          type="button"
          className={styles.ok}
          onClick={() => setHelp(false)}
        >
          {t.help.ok}
        </button>
      </footer>
    </dialog>
  );

  const json = (method: string, body?: unknown): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return (
    <section className={panel.panel} aria-labelledby="home-video-heading">
      <header className={`${panel.panelHeader} ${styles.header}`}>
        <span className={panel.icon}>
          <Clapperboard size={22} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div>
          <h2 id="home-video-heading">{t.title}</h2>
          <p>{t.description}</p>
        </div>
        {data?.video && (
          <a
            className={styles.view}
            href="/ar#home-video"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.view}
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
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
          {data.video && (
            <label className={panel.toggle}>
              {t.enabled}
              <span className={panel.switch}>
                <input
                  type="checkbox"
                  checked={data.enabled}
                  disabled={!!busy}
                  onChange={(e) =>
                    void send(
                      json("PUT", { enabled: e.target.checked }),
                      "save",
                    )
                  }
                />
                <span className={panel.track} aria-hidden="true" />
              </span>
            </label>
          )}
          {data.video ? (
            <div className={styles.current}>
              <video
                key={data.video}
                src={`/home-videos/${data.video}`}
                controls
                muted
                playsInline
                preload="metadata"
              />
              <div className={styles.currentActions}>
                <button
                  type="button"
                  className={styles.replace}
                  disabled={!!busy}
                  onClick={() => input.current?.click()}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  {t.replace}
                </button>
                <button
                  type="button"
                  className={styles.remove}
                  disabled={!!busy}
                  onClick={() => {
                    if (window.confirm(t.confirmRemove))
                      void send(json("DELETE"), "save");
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  {t.remove}
                </button>
              </div>
            </div>
          ) : upload ? null : (
            <button
              type="button"
              className={styles.drop}
              disabled={!!busy}
              onClick={() => input.current?.click()}
            >
              <Film size={28} aria-hidden="true" />
              <strong>{t.dropTitle}</strong>
              <span>{t.dropHint}</span>
            </button>
          )}
          {uploadBox}
          {errorBox}
          <form
            className={styles.textsForm}
            onSubmit={(e) => {
              e.preventDefault();
              void send(json("PUT", texts), "save");
            }}
          >
            <label>
              {t.eyebrow}
              <input
                value={texts.eyebrow}
                maxLength={60}
                onChange={(e) => {
                  setTexts((v) => ({ ...v, eyebrow: e.target.value }));
                  setSaved(false);
                }}
              />
              <span>{t.eyebrowHint}</span>
            </label>
            <label>
              {t.heading}
              <input
                value={texts.title}
                maxLength={120}
                onChange={(e) => {
                  setTexts((v) => ({ ...v, title: e.target.value }));
                  setSaved(false);
                }}
              />
              <span>{t.headingHint}</span>
            </label>
            <label>
              {t.subtitle}
              <input
                value={texts.subtitle}
                maxLength={200}
                onChange={(e) => {
                  setTexts((v) => ({ ...v, subtitle: e.target.value }));
                  setSaved(false);
                }}
              />
              <span>{t.subtitleHint}</span>
            </label>
            <button
              type="submit"
              className={styles.save}
              disabled={
                !!busy ||
                (texts.title === (data.title ?? "") &&
                  texts.eyebrow === (data.eyebrow ?? "") &&
                  texts.subtitle === (data.subtitle ?? ""))
              }
            >
              {t.saveTitle}
            </button>
          </form>
          {saved && !error && (
            <p className={styles.saved} role="status">
              {t.saved}
            </p>
          )}
        </div>
      )}
      {helpBox}
    </section>
  );
}
