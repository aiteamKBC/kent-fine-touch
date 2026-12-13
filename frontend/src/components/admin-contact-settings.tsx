import {
  ArrowUpRight,
  Check,
  Headset,
  MessageCircle,
  Share2,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Locale } from "@/lib/model";
import styles from "./admin-contact-settings.module.css";

export function AdminContactLayout({
  locale,
  title,
  children,
}: {
  locale: Locale;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.screen}>
      <header className={styles.pageHeader}>
        <div>
          <h1>{title}</h1>
          <p>
            {locale === "ar"
              ? "إدارة بيانات التواصل التي تظهر لعملاء المتجر."
              : "Manage the contact details shown to your customers."}
          </p>
        </div>
        <a href="/ar/contact" target="_blank" rel="noopener noreferrer">
          {locale === "ar" ? "عرض صفحة التواصل" : "View contact page"}
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </header>
      <div className={styles.layout}>{children}</div>
    </div>
  );
}

export function ContactSettingsPanel({
  kind,
  title,
  description,
  children,
}: {
  kind: "customer-service" | "whatsapp" | "social";
  title: string;
  description: string;
  children: ReactNode;
}) {
  const Icon =
    kind === "whatsapp" ? MessageCircle : kind === "social" ? Share2 : Headset;
  const headingId = kind + "-settings-heading";
  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <header className={styles.panelHeader}>
        <span className={styles.icon}>
          <Icon size={22} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div>
          <h2 id={headingId}>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

export function ContactSettingsActions({
  label,
  canSave,
  saved,
  error,
  pending,
}: {
  label: string;
  canSave: boolean;
  saved?: string;
  error?: string;
  pending?: string;
}) {
  return (
    <div className={styles.actions}>
      <div className={styles.feedback}>
        {saved && (
          <p className={styles.saved} role="status">
            <Check size={15} aria-hidden="true" />
            {saved}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {pending && <p>{pending}</p>}
      </div>
      <button type="submit" className={styles.save} disabled={!canSave}>
        {label}
      </button>
    </div>
  );
}
