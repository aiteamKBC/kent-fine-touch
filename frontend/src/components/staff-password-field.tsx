"use client";
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { Locale } from "@/lib/model";
import styles from "./admin-staff.module.css";

// A password field with a show/hide button.
export function PasswordField({
  label,
  locale = "ar",
  name,
  error,
  autoComplete,
  hint,
}: {
  label: string;
  locale?: Locale;
  name: string;
  error?: string;
  autoComplete: string;
  hint?: string;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  const labelText =
    locale === "ar"
      ? { show: "إظهار كلمة المرور", hide: "إخفاء كلمة المرور" }
      : { show: "Show password", hide: "Hide password" };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.passwordRow} dir="ltr">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          required
          dir="ltr"
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
        />
        <button
          type="button"
          className={styles.reveal}
          aria-label={shown ? labelText.hide : labelText.show}
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {(error || hint) && (
        <span
          id={`${id}-note`}
          className={error ? styles.fieldError : styles.hint}
        >
          {error || hint}
        </span>
      )}
    </div>
  );
}
