"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Clock, ImageUp, PenLine, RefreshCw, X } from "lucide-react";
import { localized, type Locale, type PublicProduct } from "@/lib/model";
import styles from "./product-customization.module.css";
import { text } from "./text";

type Custom = Record<string, string>;
const keys = ["name", "text", "instructions", "logo"] as const;

// Product personalization: a compact card on the product page; the fields
// open in a window and are applied only when the customer saves them.
export function ProductCustomization({
  locale,
  customization,
  custom,
  setCustom,
  setError,
}: {
  locale: Locale;
  customization: PublicProduct["customization"];
  custom: Custom;
  setCustom: React.Dispatch<React.SetStateAction<Custom>>;
  setError: (value: string) => void;
}) {
  const t = text[locale];
  const ar = locale === "ar";
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Custom>({});
  const [fileName, setFileName] = useState("");
  const [savedFileName, setSavedFileName] = useState("");
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  if (!customization.enabled) return null;

  const filled = keys.some((k) => custom[k]);
  const start = () => {
    setDraft({ ...custom });
    setFileName(savedFileName);
    setProblem("");
    setOpen(true);
  };
  const cancel = () => {
    setOpen(false);
    if (input.current) input.current.value = "";
  };
  const save = () => {
    const next: Custom = { ...custom };
    for (const k of keys) {
      const value = (draft[k] || "").trim();
      if (value) next[k] = k === "logo" ? draft[k] : value;
      else delete next[k];
    }
    setCustom(next);
    setSavedFileName(fileName);
    setError("");
    setOpen(false);
  };
  const clear = () => {
    const next: Custom = { ...custom };
    for (const k of keys) delete next[k];
    setCustom(next);
    setSavedFileName("");
  };
  const removeLogo = () => {
    const next = { ...draft };
    delete next.logo;
    setDraft(next);
    setFileName("");
    if (input.current) input.current.value = "";
  };
  const label = (k: "name" | "text" | "instructions") =>
    k === "name" ? t.customName : k === "text" ? t.customText : t.instructions;
  const field = (k: "name" | "text" | "instructions") => (
    <label key={k} className={styles.textField}>
      <span>{label(k)}</span>
      <span className={styles.inputWrap}>
        <input
          maxLength={customization.limit}
          value={draft[k] || ""}
          onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
        />
        <small className={styles.count} aria-hidden="true">
          {(draft[k] || "").length} / {customization.limit}
        </small>
      </span>
    </label>
  );
  const short = (["name", "text"] as const).filter((k) => customization[k]);
  const preparation = localized(customization.preparation, locale);
  const chips = [
    custom.name && `${t.customName}: ${custom.name}`,
    custom.text && `${t.customText}: ${custom.text}`,
    custom.instructions && t.instructions,
    custom.logo && (ar ? "شعار مرفق" : "Logo attached"),
  ].filter(Boolean) as string[];

  return (
    <>
      <div className={`${styles.summary} ${filled ? styles.summaryDone : ""}`}>
        <span className={styles.summaryIcon} aria-hidden="true">
          {filled ? <Check size={19} /> : <PenLine size={18} />}
        </span>
        <div className={styles.summaryText}>
          <strong>
            {filled
              ? ar
                ? "تم حفظ التخصيص"
                : "Personalization saved"
              : t.custom}
            <span className={styles.free}>{ar ? "مجانًا" : "Free"}</span>
          </strong>
          {filled ? (
            <span className={styles.chips}>
              {chips.map((chip) => (
                <span key={chip}>
                  <bdi>{chip}</bdi>
                </span>
              ))}
            </span>
          ) : (
            <small>
              {ar
                ? "انقش اسمًا أو نصًا، وأرفق شعار شركتك."
                : "Engrave a name or text and attach your company logo."}
            </small>
          )}
        </div>
        {filled ? (
          <span className={styles.summaryActions}>
            <button type="button" className={styles.edit} onClick={start}>
              {ar ? "تعديل" : "Edit"}
            </button>
            <button type="button" className={styles.clear} onClick={clear}>
              {ar ? "إزالة" : "Remove"}
            </button>
          </span>
        ) : (
          <button type="button" className={styles.open} onClick={start}>
            {ar ? "تخصيص" : "Personalize"}
          </button>
        )}
      </div>

      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={`${id}-title`}
        onCancel={(e) => {
          e.preventDefault();
          cancel();
        }}
        onClick={(e) => {
          // A click on the dimmed backdrop closes without saving.
          if (e.target === e.currentTarget) cancel();
        }}
      >
        {open && (
          <form
            className={styles.sheet}
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <header className={styles.sheetHead}>
              <span className={styles.summaryIcon} aria-hidden="true">
                <PenLine size={18} />
              </span>
              <h2 id={`${id}-title`}>{t.custom}</h2>
              <span className={styles.free}>{ar ? "مجانًا" : "Free"}</span>
              <button
                type="button"
                className={styles.close}
                onClick={cancel}
                aria-label={ar ? "إغلاق" : "Close"}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <div className={styles.sheetBody}>
              {short.length > 0 && (
                <div className={short.length > 1 ? styles.pair : undefined}>
                  {short.map(field)}
                </div>
              )}
              {customization.instructions && field("instructions")}
              {customization.logo && (
                <div className={styles.field}>
                  <span className={styles.label} id={`${id}-label`}>
                    {t.logo}
                  </span>
                  {/* The real file input stays in the page for keyboards and
                      screen readers; the styled box replaces the browser's
                      own "Choose File / No file chosen" control. */}
                  <input
                    ref={input}
                    id={`${id}-file`}
                    className={styles.input}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-labelledby={`${id}-label`}
                    aria-describedby={`${id}-hint`}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (
                        f.size > 1024 * 1024 ||
                        !["image/png", "image/jpeg", "image/webp"].includes(
                          f.type,
                        )
                      ) {
                        e.target.value = "";
                        setProblem(
                          ar
                            ? "اختر صورة PNG أو JPG أو WebP أصغر من 1 ميجابايت."
                            : "Choose a PNG, JPG or WebP under 1MB.",
                        );
                        return;
                      }
                      setProblem("");
                      const reader = new FileReader();
                      reader.onload = () => {
                        setDraft((d) => ({
                          ...d,
                          logo: String(reader.result),
                        }));
                        setFileName(f.name);
                      };
                      reader.readAsDataURL(f);
                    }}
                  />
                  {draft.logo ? (
                    <div className={styles.chosen}>
                      <img
                        src={draft.logo}
                        alt={ar ? "معاينة الشعار" : "Logo preview"}
                      />
                      <div className={styles.chosenText}>
                        <strong>
                          {ar ? "تم رفع الشعار" : "Logo uploaded"}
                        </strong>
                        {fileName && (
                          <span className={styles.fileName}>
                            <bdi>{fileName}</bdi>
                          </span>
                        )}
                      </div>
                      <label htmlFor={`${id}-file`} className={styles.change}>
                        <RefreshCw size={15} aria-hidden="true" />
                        {ar ? "تغيير" : "Change"}
                      </label>
                      <button
                        type="button"
                        className={styles.remove}
                        onClick={removeLogo}
                        aria-label={ar ? "إزالة الشعار" : "Remove logo"}
                        title={ar ? "إزالة الشعار" : "Remove logo"}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <label htmlFor={`${id}-file`} className={styles.drop}>
                      <span className={styles.icon} aria-hidden="true">
                        <ImageUp size={22} />
                      </span>
                      <span className={styles.dropText}>
                        <strong>
                          {ar ? "ارفع صورة شعارك" : "Upload your logo"}
                        </strong>
                        <span id={`${id}-hint`}>
                          {ar
                            ? "PNG أو JPG أو WebP · حتى 1 ميجابايت"
                            : "PNG, JPG or WebP · up to 1MB"}
                        </span>
                      </span>
                      <span className={styles.pick}>
                        {ar ? "اختيار صورة" : "Choose image"}
                      </span>
                    </label>
                  )}
                </div>
              )}
              {problem && (
                <p role="alert" className="error">
                  {problem}
                </p>
              )}
              {preparation && (
                <p className={styles.note}>
                  <Clock size={15} aria-hidden="true" />
                  {preparation}
                </p>
              )}
            </div>
            <footer className={styles.sheetFoot}>
              <button type="button" className={styles.cancel} onClick={cancel}>
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button type="submit" className={styles.save}>
                {ar ? "حفظ التخصيص" : "Save personalization"}
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </>
  );
}
