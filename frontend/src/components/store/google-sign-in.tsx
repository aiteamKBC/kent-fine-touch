import { useEffect, useState } from "react";
import Link from "@/lib/navigation";
import type { Locale } from "@/lib/model";
import styles from "./google-sign-in.module.css";
import accountStyles from "./account.module.css";

// Sign in with Google on the sign-in and create-account pages. The button
// appears only when the store's Google client is configured.
function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
      />
    </svg>
  );
}

const problems: Record<string, string> = {
  cancelled: "تم إلغاء الدخول بحساب Google.",
  expired: "انتهت مهلة الدخول بحساب Google. حاول مرة أخرى.",
  google_failed: "تعذر الدخول بحساب Google. حاول مرة أخرى.",
  unverified: "بريد حساب Google هذا غير مؤكد. استخدم حسابًا آخر أو سجّل بالبريد.",
  inactive: "هذا الحساب موقوف. تواصل معنا.",
  linked_other: "هذا البريد مرتبط بحساب Google آخر. ادخل بالبريد وكلمة المرور.",
  not_configured: "الدخول بحساب Google غير متاح حاليًا.",
};

export function GoogleButton({
  locale,
  next,
  problem,
  below = false,
}: {
  locale: Locale;
  next: string;
  problem: string | null;
  // Under the password form (sign-in page): «أو» comes before the button.
  below?: boolean;
}) {
  const [configured, setConfigured] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/account/google", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => live && setConfigured(Boolean(d.configured)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const message = problem ? problems[problem] || problems.google_failed : "";
  if (!configured && !message) return null;
  const ar = locale === "ar";
  return (
    <>
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
      {configured && (
        <>
          {below && <p className={styles.or}>{ar ? "أو" : "or"}</p>}
          <a
            className={styles.google}
            href={`/api/account/google/start${next ? `?next=${next}` : ""}`}
          >
            <GoogleMark />
            {ar ? "المتابعة بحساب Google" : "Continue with Google"}
          </a>
          {!below && <p className={styles.or}>{ar ? "أو" : "or"}</p>}
        </>
      )}
    </>
  );
}

type Pending = {
  email: string;
  firstName: string;
  lastName: string;
  existing: boolean;
};

// After Google: every account has a password, so the visitor chooses one.
// A new customer also confirms the name; an existing account keeps its own.
export function GoogleCompletion({
  locale,
  next,
  done,
}: {
  locale: Locale;
  next: string;
  done: () => Promise<void>;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/api/account/google/pending", { cache: "no-store" })
      .then(async (r) => {
        if (!live) return;
        if (!r.ok) return setExpired(true);
        setPending(await r.json());
      })
      .catch(() => live && setExpired(true));
    return () => {
      live = false;
    };
  }, []);
  const query = next ? `?next=${next}` : "";
  if (expired)
    return (
      <div className={`auth-panel ${accountStyles.auth}`}>
        <p className="error" role="alert">
          {problems.expired}
        </p>
        <Link className="button" href={`/${locale}/login${query}`}>
          تسجيل الدخول
        </Link>
      </div>
    );
  if (!pending)
    return (
      <div className={`auth-panel ${accountStyles.auth}`}>
        <p className="muted">جارٍ التحميل…</p>
      </div>
    );
  return (
    <div className={`auth-panel ${accountStyles.auth}`}>
      <div className={styles.identity}>
        <GoogleMark />
        <div>
          <strong dir="ltr">{pending.email}</strong>
          <span>تم التحقق من البريد بواسطة Google</span>
        </div>
      </div>
      <p className={styles.lead}>
        {pending.existing
          ? "لديك حساب بهذا البريد. اختر كلمة مرور لحسابك لربطه بحساب Google، وستجد طلباتك وعناوينك كما هي. يمكنك كتابة كلمة مرورك الحالية أو كلمة جديدة."
          : "خطوة أخيرة: اختر كلمة مرور لحسابك. ستدخل بعدها بحساب Google أو بالبريد وكلمة المرور."}
      </p>
      <form
        className={accountStyles.authForm}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const values = Object.fromEntries(new FormData(e.currentTarget));
          const wrong: string[] = [];
          if (!pending.existing && !String(values.firstName || "").trim())
            wrong.push("firstName");
          if (String(values.password).length < 8) wrong.push("password");
          setInvalid(wrong);
          if (wrong.length) {
            setError("راجع الحقول المحددة.");
            return;
          }
          setBusy(true);
          setError("");
          const response = await fetch("/api/account/google/complete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }).catch(() => null);
          const data = response
            ? await response.json().catch(() => ({}))
            : {};
          if (!response?.ok) {
            setBusy(false);
            if (data.code === "invalid") {
              setInvalid(Object.keys(data.fields || {}));
              setError("راجع الحقول المحددة.");
            } else if (data.code === "expired") {
              setExpired(true);
            } else {
              setError(problems[data.code] || problems.google_failed);
            }
            return;
          }
          await done();
        }}
      >
        {!pending.existing && (
          <div className={accountStyles.row}>
            <label>
              الاسم الأول
              <input
                name="firstName"
                defaultValue={pending.firstName}
                autoComplete="given-name"
                aria-invalid={invalid.includes("firstName")}
              />
            </label>
            <label>
              اسم العائلة
              <input
                name="lastName"
                defaultValue={pending.lastName}
                autoComplete="family-name"
              />
            </label>
          </div>
        )}
        {/* For password managers: the account this password belongs to. */}
        <input
          type="email"
          name="username"
          value={pending.email}
          autoComplete="username"
          readOnly
          hidden
        />
        <label>
          كلمة المرور
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-invalid={invalid.includes("password")}
            aria-describedby="google-password-hint"
          />
        </label>
        <small
          id="google-password-hint"
          className={
            invalid.includes("password")
              ? accountStyles.fieldError
              : accountStyles.hint
          }
        >
          8 أحرف على الأقل، وليست أرقامًا فقط أو كلمة شائعة.
        </small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={busy}>
          {pending.existing ? "ربط الحساب والدخول" : "إنشاء الحساب"}
        </button>
      </form>
    </div>
  );
}
