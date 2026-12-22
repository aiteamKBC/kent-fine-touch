
import { useEffect, useState, type FormEvent } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import { Mail, Phone } from "lucide-react";
import type { CustomerServiceSettings } from "@/lib/customer-service";
import type { Locale } from "@/lib/model";
import {
  ContactSettingsActions,
  ContactSettingsPanel,
} from "./admin-contact-settings";
import styles from "./admin-contact-settings.module.css";

const copy = {
  ar: {
    title: "بيانات خدمة العملاء",
    description: "تظهر البيانات في أسفل المتجر وصفحة «تواصل معنا».",
    phone: "رقم الاتصال",
    email: "إيميل خدمة العملاء",
    save: "حفظ بيانات خدمة العملاء",
    saving: "جارٍ الحفظ…",
    saved: "تم حفظ بيانات خدمة العملاء.",
    pending: "تغييرات غير محفوظة",
    loading: "جارٍ تحميل البيانات…",
    loadError: "تعذّر تحميل بيانات خدمة العملاء.",
    retry: "إعادة المحاولة",
    phoneError: "أدخل رقم اتصال صحيحًا.",
    emailError: "أدخل عنوان بريد إلكتروني صحيحًا.",
    saveError: "تعذّر حفظ البيانات. حاول مرة أخرى.",
  },
  en: {
    title: "Customer service details",
    description:
      "These details appear in the storefront footer and on the contact page.",
    phone: "Contact phone number",
    email: "Customer service email",
    save: "Save customer service details",
    saving: "Saving…",
    saved: "Customer service details saved.",
    pending: "Unsaved changes",
    loading: "Loading details…",
    loadError: "Customer service details could not be loaded.",
    retry: "Try again",
    phoneError: "Enter a valid contact phone number.",
    emailError: "Enter a valid email address.",
    saveError: "The details could not be saved. Try again.",
  },
} as const;

const endpoint = "/api/admin/customer-service";
type FieldErrors = Partial<Record<keyof CustomerServiceSettings, string[]>>;

export function AdminCustomerService({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [settings, setSettings] = useState<CustomerServiceSettings | null>(
    null,
  );
  const [persisted, setPersisted] = useState<CustomerServiceSettings | null>(
    null,
  );
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<"load" | "save" | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const dirty =
    !!settings &&
    (settings.phone !== persisted?.phone ||
      settings.email !== persisted?.email);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) throw new Error("Settings are unavailable");
        const data: CustomerServiceSettings = await response.json();
        if (!controller.signal.aborted) {
          setSettings(data);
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
    if (!settings || !dirty || saving) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    setFieldErrors({});
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (response.ok) {
        const data: CustomerServiceSettings = await response.json();
        setSettings(data);
        setPersisted(data);
        setSaved(true);
      } else if (response.status === 400) {
        const data: { fields?: FieldErrors } = await response.json();
        if (data.fields?.phone || data.fields?.email)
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
      kind="customer-service"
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
      {!settings && !error && (
        <AdminSkeleton kind="form" label={t.loading} className={styles.notice} />
      )}
      {settings && (
        <form
          onSubmit={save}
          onChange={() => {
            setError(null);
            setSaved(false);
          }}
        >
          <fieldset className={styles.fields} disabled={saving}>
            <div className={`${styles.body} ${styles.fieldGrid}`}>
              <label className={styles.field}>
                {t.phone}
                <span className={styles.inputIcon} dir="ltr">
                  <Phone size={16} aria-hidden="true" />
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    maxLength={50}
                    value={settings.phone}
                    aria-invalid={fieldErrors.phone ? true : undefined}
                    aria-describedby={
                      fieldErrors.phone
                        ? "customer-service-phone-error"
                        : undefined
                    }
                    onChange={(event) => {
                      setSettings({ ...settings, phone: event.target.value });
                      setFieldErrors({ ...fieldErrors, phone: undefined });
                    }}
                  />
                </span>
                {fieldErrors.phone && (
                  <span
                    className="error"
                    id="customer-service-phone-error"
                    role="alert"
                  >
                    {t.phoneError}
                  </span>
                )}
              </label>
              <label className={styles.field}>
                {t.email}
                <span className={styles.inputIcon} dir="ltr">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    type="email"
                    dir="ltr"
                    required
                    maxLength={254}
                    value={settings.email}
                    aria-invalid={fieldErrors.email ? true : undefined}
                    aria-describedby={
                      fieldErrors.email
                        ? "customer-service-email-error"
                        : undefined
                    }
                    onChange={(event) => {
                      setSettings({ ...settings, email: event.target.value });
                      setFieldErrors({ ...fieldErrors, email: undefined });
                    }}
                  />
                </span>
                {fieldErrors.email && (
                  <span
                    className="error"
                    id="customer-service-email-error"
                    role="alert"
                  >
                    {t.emailError}
                  </span>
                )}
              </label>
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
                !fieldErrors.email &&
                !fieldErrors.phone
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
