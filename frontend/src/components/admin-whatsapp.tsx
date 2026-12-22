
import { useEffect, useState, type FormEvent } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import { Phone } from "lucide-react";
import type { Locale } from "@/lib/model";
import type { WhatsAppSettings } from "@/lib/whatsapp";
import {
  ContactSettingsActions,
  ContactSettingsPanel,
} from "./admin-contact-settings";
import styles from "./admin-contact-settings.module.css";

const copy = {
  ar: {
    title: "واتساب",
    description: "إعداد رقم المحادثة ورسالة البداية.",
    enabled: "إظهار زر واتساب في المتجر",
    phone: "رقم واتساب الخاص بالمتجر",
    phoneHelp: "أدخل الرقم مع رمز الدولة. إذا تُرك الرقم فارغًا، فسيختفي الزر.",
    ar: "رسالة البداية بالعربية (اختياري)",
    en: "رسالة البداية بالإنجليزية (اختياري)",
    save: "حفظ التغييرات",
    saving: "جارٍ الحفظ…",
    saved: "تم حفظ إعدادات واتساب.",
    pending: "تغييرات غير محفوظة",
    loading: "جارٍ تحميل الإعدادات…",
    load: "تعذّر تحميل إعدادات واتساب.",
    retry: "إعادة المحاولة",
    invalidPhone: "أدخل رقمًا دوليًا صالحًا مع رمز الدولة.",
    saveError: "تعذّر حفظ إعدادات واتساب. حاول مرة أخرى.",
  },
  en: {
    title: "WhatsApp",
    description: "Set the chat number and prefilled message.",
    enabled: "Show the floating WhatsApp button",
    phone: "Business WhatsApp number",
    phoneHelp:
      "Include the country code. Leave the number blank to hide the button.",
    ar: "Arabic prefilled message (optional)",
    en: "English prefilled message (optional)",
    save: "Save changes",
    saving: "Saving…",
    saved: "WhatsApp settings saved.",
    pending: "Unsaved changes",
    loading: "Loading settings…",
    load: "WhatsApp settings could not be loaded.",
    retry: "Try again",
    invalidPhone: "Enter a valid international number with its country code.",
    saveError: "WhatsApp settings could not be saved. Try again.",
  },
};

const endpoint = "/api/admin/whatsapp";

export function AdminWhatsApp({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [settings, setSettings] = useState<WhatsAppSettings | null>(null);
  const [persisted, setPersisted] = useState<WhatsAppSettings | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<"load" | "phone" | "save" | null>(null);
  const dirty =
    !!settings &&
    (settings.enabled !== persisted?.enabled ||
      settings.phone !== persisted?.phone ||
      settings.messageAr !== persisted?.messageAr ||
      settings.messageEn !== persisted?.messageEn);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) throw new Error("Settings are unavailable");
        const data: WhatsAppSettings = await response.json();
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
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await response.json();
      if (response.ok) {
        setSettings(data);
        setPersisted(data);
        setSaved(true);
      } else {
        setError(
          response.status === 400 && data?.fields?.phone ? "phone" : "save",
        );
      }
    } catch {
      setError("save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ContactSettingsPanel
      kind="whatsapp"
      title={t.title}
      description={t.description}
    >
      {error === "load" && (
        <div className={styles.notice}>
          <p className="error" role="alert">
            {t.load}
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
            setSaved(false);
            setError(null);
          }}
        >
          <fieldset className={styles.fields} disabled={saving}>
            <div className={styles.body}>
              <label className={styles.toggle}>
                {t.enabled}
                <span className={styles.switch}>
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        enabled: event.target.checked,
                      })
                    }
                  />
                  <span className={styles.track} aria-hidden="true" />
                </span>
              </label>
              <label className={styles.field}>
                {t.phone}
                <span className={styles.inputIcon} dir="ltr">
                  <Phone size={16} aria-hidden="true" />
                  <input
                    type="tel"
                    dir="ltr"
                    autoComplete="tel"
                    value={settings.phone}
                    maxLength={50}
                    aria-describedby={
                      error === "phone"
                        ? "whatsapp-phone-help whatsapp-phone-error"
                        : "whatsapp-phone-help"
                    }
                    aria-invalid={error === "phone" || undefined}
                    onChange={(event) =>
                      setSettings({ ...settings, phone: event.target.value })
                    }
                  />
                </span>
                <span id="whatsapp-phone-help" className={styles.hint}>
                  {t.phoneHelp}
                </span>
                {error === "phone" && (
                  <span
                    className="error"
                    id="whatsapp-phone-error"
                    role="alert"
                  >
                    {t.invalidPhone}
                  </span>
                )}
              </label>
              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  {t.ar}
                  <textarea
                    dir="rtl"
                    lang="ar"
                    rows={2}
                    maxLength={1000}
                    value={settings.messageAr}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        messageAr: event.target.value,
                      })
                    }
                  />
                </label>
                <label className={styles.field}>
                  {t.en}
                  <textarea
                    dir="ltr"
                    lang="en"
                    rows={2}
                    maxLength={1000}
                    value={settings.messageEn}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        messageEn: event.target.value,
                      })
                    }
                  />
                </label>
              </div>
            </div>
            <ContactSettingsActions
              label={saving ? t.saving : t.save}
              canSave={dirty && !saving}
              saved={saved ? t.saved : undefined}
              error={error === "save" ? t.saveError : undefined}
              pending={dirty && !saving && !error ? t.pending : undefined}
            />
          </fieldset>
        </form>
      )}
    </ContactSettingsPanel>
  );
}
