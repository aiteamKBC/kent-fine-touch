
import { useEffect, useState, type FormEvent } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import { Facebook, Instagram } from "lucide-react";
import type { Locale } from "@/lib/model";
import type { SocialLinks } from "@/lib/social-links";
import {
  ContactSettingsActions,
  ContactSettingsPanel,
} from "./admin-contact-settings";
import styles from "./admin-contact-settings.module.css";

const copy = {
  ar: {
    title: "روابط التواصل الاجتماعي",
    description:
      "تظهر في أسفل المتجر وصفحة «تواصل معنا». اترك الخانة فارغة لإخفاء الأيقونة.",
    instagram: "رابط إنستجرام",
    facebook: "رابط فيسبوك",
    save: "حفظ الروابط",
    saving: "جارٍ الحفظ…",
    saved: "تم حفظ الروابط.",
    pending: "تغييرات غير محفوظة",
    loading: "جارٍ تحميل الروابط…",
    loadError: "تعذّر تحميل الروابط.",
    retry: "إعادة المحاولة",
    instagramError: "أدخل رابط صفحة على instagram.com.",
    facebookError: "أدخل رابط صفحة على facebook.com.",
    saveError: "تعذّر حفظ الروابط. حاول مرة أخرى.",
  },
  en: {
    title: "Social media links",
    description:
      "Shown in the storefront footer and on the contact page. Leave a field empty to hide its icon.",
    instagram: "Instagram link",
    facebook: "Facebook link",
    save: "Save links",
    saving: "Saving…",
    saved: "Links saved.",
    pending: "Unsaved changes",
    loading: "Loading links…",
    loadError: "The links could not be loaded.",
    retry: "Try again",
    instagramError: "Enter a page link on instagram.com.",
    facebookError: "Enter a page link on facebook.com.",
    saveError: "The links could not be saved. Try again.",
  },
} as const;

const endpoint = "/api/admin/social-links";
const fields = [
  { key: "instagram", Icon: Instagram, placeholder: "instagram.com/…" },
  { key: "facebook", Icon: Facebook, placeholder: "facebook.com/…" },
] as const;
type FieldErrors = Partial<Record<keyof SocialLinks, string[]>>;

export function AdminSocialLinks({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [links, setLinks] = useState<SocialLinks | null>(null);
  const [persisted, setPersisted] = useState<SocialLinks | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<"load" | "save" | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const dirty =
    !!links &&
    (links.instagram !== persisted?.instagram ||
      links.facebook !== persisted?.facebook);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) throw new Error("Links are unavailable");
        const data: SocialLinks = await response.json();
        if (!controller.signal.aborted) {
          setLinks(data);
          setPersisted(data);
        }
      } catch {
        if (!controller.signal.aborted) setError("load");
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!links || !dirty || saving) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    setFieldErrors({});
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(links),
      });
      if (response.ok) {
        const data: SocialLinks = await response.json();
        setLinks(data);
        setPersisted(data);
        setSaved(true);
      } else if (response.status === 400) {
        const data: { fields?: FieldErrors } = await response.json();
        if (data.fields?.instagram || data.fields?.facebook)
          setFieldErrors(data.fields);
        else setError("save");
      } else {
        setError("save");
      }
    } catch {
      setError("save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ContactSettingsPanel
      kind="social"
      title={t.title}
      description={t.description}
    >
      {error === "load" && (
        <div className={styles.notice}>
          <p className="error" role="alert">
            {t.loadError}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setError(null);
              setRetry((count) => count + 1);
            }}
          >
            {t.retry}
          </button>
        </div>
      )}
      {!links && !error && (
        <AdminSkeleton kind="form" label={t.loading} className={styles.notice} />
      )}
      {links && (
        <form
          onSubmit={save}
          onChange={() => {
            setError(null);
            setSaved(false);
          }}
        >
          <fieldset className={styles.fields} disabled={saving}>
            <div className={`${styles.body} ${styles.fieldGrid}`}>
              {fields.map(({ key, Icon, placeholder }) => (
                <label className={styles.field} key={key}>
                  {t[key]}
                  <span
                    className={`${styles.inputIcon} ${styles.socialInput}`}
                    dir="ltr"
                  >
                    <span
                      className={`${styles.socialBadge} ${styles[key]}`}
                      aria-hidden="true"
                    >
                      <Icon size={14} />
                    </span>
                    <input
                      type="text"
                      inputMode="url"
                      dir="ltr"
                      maxLength={300}
                      placeholder={placeholder}
                      value={links[key]}
                      aria-invalid={fieldErrors[key] ? true : undefined}
                      aria-describedby={
                        fieldErrors[key] ? `social-${key}-error` : undefined
                      }
                      onChange={(event) => {
                        setLinks({ ...links, [key]: event.target.value });
                        setFieldErrors({ ...fieldErrors, [key]: undefined });
                      }}
                    />
                  </span>
                  {fieldErrors[key] && (
                    <span
                      className="error"
                      id={`social-${key}-error`}
                      role="alert"
                    >
                      {key === "instagram" ? t.instagramError : t.facebookError}
                    </span>
                  )}
                </label>
              ))}
            </div>
            <ContactSettingsActions
              label={saving ? t.saving : t.save}
              canSave={dirty && !saving}
              saved={saved ? t.saved : undefined}
              error={error === "save" ? t.saveError : undefined}
              pending={
                dirty &&
                !saving &&
                !error &&
                !fieldErrors.instagram &&
                !fieldErrors.facebook
                  ? t.pending
                  : undefined
              }
            />
          </fieldset>
        </form>
      )}
    </ContactSettingsPanel>
  );
}
