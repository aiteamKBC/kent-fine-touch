
import Link from "@/lib/navigation";
import { useRouter } from "@/lib/navigation";
import { useEffect, useId, useState } from "react";
import type { Locale } from "@/lib/model";
import { useStore } from "./store-context";
import styles from "./account.module.css";

// The emailed six-digit code: confirming a new account, and choosing a new
// password when the old one is forgotten.

const copy = {
  ar: {
    sentTo: "أرسلنا رمزًا من 6 أرقام إلى",
    checkSpam: "إن لم تجد الرسالة، فراجع مجلد الرسائل غير المرغوب فيها.",
    code: "رمز التأكيد",
    confirm: "تأكيد البريد",
    resend: "إعادة إرسال الرمز",
    resendIn: (s: number) => `إعادة الإرسال بعد ${s} ث`,
    resent: "أرسلنا رمزًا جديدًا.",
    changeEmail: "تغيير البريد الإلكتروني",
    forgotLead:
      "أدخل البريد الإلكتروني المسجّل في حسابك، وسنرسل إليه رمزًا لاختيار كلمة مرور جديدة.",
    email: "البريد الإلكتروني",
    sendCode: "إرسال الرمز",
    newPassword: "كلمة المرور الجديدة",
    passwordHint: "8 أحرف على الأقل.",
    save: "حفظ كلمة المرور",
    backToLogin: "العودة إلى تسجيل الدخول",
    unavailable:
      "لاستعادة كلمة المرور، تواصل معنا عبر واتساب من رقم الموبايل المسجّل في حسابك، وسنساعدك.",
    whatsapp: "تواصل عبر واتساب",
    errors: {
      invalid: "الرمز غير صحيح.",
      expired: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا.",
      attempts: "محاولات خاطئة كثيرة. اطلب رمزًا جديدًا.",
      verified: "تم تأكيد هذا البريد بالفعل. سجّل الدخول.",
      wait: "انتظر قليلًا قبل طلب رمز جديد.",
      send_failed: "تعذّر إرسال الرمز. حاول مرة أخرى بعد قليل.",
      code: "أدخل الرمز المكوّن من 6 أرقام.",
      email: "أدخل بريدًا إلكترونيًا صحيحًا.",
      password: "كلمة المرور يجب أن تكون 8 أحرف على الأقل.",
      generic: "تعذر إتمام العملية. حاول مرة أخرى.",
    } as Record<string, string>,
  },
  en: {
    sentTo: "We sent a 6-digit code to",
    checkSpam: "If you can't find it, check your spam folder.",
    code: "Confirmation code",
    confirm: "Confirm email",
    resend: "Send a new code",
    resendIn: (s: number) => `Resend in ${s}s`,
    resent: "We sent a new code.",
    changeEmail: "Use a different email",
    forgotLead:
      "Enter the email on your account and we'll send it a code for choosing a new password.",
    email: "Email",
    sendCode: "Send code",
    newPassword: "New password",
    passwordHint: "At least 8 characters.",
    save: "Save password",
    backToLogin: "Back to sign in",
    unavailable:
      "To recover your password, message us on WhatsApp from the mobile number on your account and we'll help you.",
    whatsapp: "Chat on WhatsApp",
    errors: {
      invalid: "The code is not correct.",
      expired: "The code has expired. Ask for a new one.",
      attempts: "Too many wrong attempts. Ask for a new code.",
      verified: "This email is already confirmed. Sign in.",
      wait: "Please wait a moment before asking for a new code.",
      send_failed: "We could not send the code. Try again shortly.",
      code: "Enter the 6-digit code.",
      email: "Enter a valid email address.",
      password: "The password must be at least 8 characters.",
      generic: "Something went wrong. Please try again.",
    } as Record<string, string>,
  },
};

type Reply = {
  ok: boolean;
  status: number;
  data: { code?: string; wait?: number; fields?: Record<string, string> };
};

async function post(url: string, body: unknown): Promise<Reply> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) return { ok: false, status: 0, data: {} };
  return {
    ok: response.ok,
    status: response.status,
    data: await response.json().catch(() => ({})),
  };
}

// Western digits only, whatever keyboard typed them.
const digits = (value: string) =>
  value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\D/g, "")
    .slice(0, 6);

function useCountdown(initial: number) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft] as const;
}

function CodeInput({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name="code"
        className={styles.codeInput}
        inputMode="numeric"
        autoComplete="one-time-code"
        dir="ltr"
        maxLength={6}
        placeholder="••••••"
        value={value}
        aria-invalid={invalid}
        onChange={(e) => onChange(digits(e.target.value))}
      />
    </div>
  );
}

function ResendButton({
  locale,
  wait,
  onResend,
}: {
  locale: Locale;
  wait: number;
  onResend: () => Promise<number | null>;
}) {
  const t = copy[locale];
  const [left, setLeft] = useCountdown(wait);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={styles.linkButton}
      disabled={busy || left > 0}
      onClick={async () => {
        setBusy(true);
        const next = await onResend();
        setBusy(false);
        if (next !== null) setLeft(next);
      }}
    >
      {left > 0 ? t.resendIn(left) : t.resend}
    </button>
  );
}

// After registering (or signing in to an unconfirmed account).
export function VerifyEmail({
  locale,
  email,
  password,
  wait,
  onDone,
  onBack,
}: {
  locale: Locale;
  email: string;
  // Sent with the code: it becomes the password of the confirmed account.
  password: string;
  wait: number;
  onDone: () => Promise<void>;
  onBack: () => void;
}) {
  const t = copy[locale];
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={styles.authForm}
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setNote("");
        if (code.length !== 6) return setError(t.errors.code);
        setBusy(true);
        setError("");
        const r = await post("/api/account/verify", {
          email,
          code,
          password,
        });
        if (r.ok) return onDone();
        setBusy(false);
        setError(t.errors[r.data.code || ""] || t.errors.generic);
      }}
    >
      <p className={styles.callout}>
        {t.sentTo}{" "}
        <strong dir="ltr" className={styles.codeEmail}>
          {email}
        </strong>
        <br />
        <small>{t.checkSpam}</small>
      </p>
      <CodeInput
        label={t.code}
        value={code}
        invalid={!!error}
        onChange={(v) => {
          setCode(v);
          setError("");
        }}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p className={styles.hint} role="status">
          {note}
        </p>
      )}
      <button className="button" disabled={busy}>
        {t.confirm}
      </button>
      <div className={styles.codeActions}>
        <ResendButton
          locale={locale}
          wait={wait}
          onResend={async () => {
            setError("");
            const r = await post("/api/account/verify/resend", {
              email,
              locale,
            });
            if (r.ok) {
              setCode("");
              setNote(t.resent);
              return 60;
            }
            setError(t.errors[r.data.code || ""] || t.errors.generic);
            return r.data.wait ?? null;
          }}
        />
        <button type="button" className={styles.linkButton} onClick={onBack}>
          {t.changeEmail}
        </button>
      </div>
    </form>
  );
}

// "Forgot password": email → code and new password → signed in.
export function ForgotPassword({
  locale,
  available,
  whatsappLink,
}: {
  locale: Locale;
  available: boolean;
  whatsappLink?: string;
}) {
  const t = copy[locale];
  const base = `/${locale}`;
  const router = useRouter();
  const { syncAccount } = useStore();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<{ wait: number } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string>("");
  const emailId = useId();
  const passwordId = useId();

  const ask = async () => {
    const r = await post("/api/account/password/forgot", { email, locale });
    if (r.ok) return { ok: true, wait: 60 };
    setError(t.errors[r.data.code || ""] || t.errors.generic);
    if (r.data.code === "invalid") setBad("email");
    return { ok: false, wait: r.data.wait ?? null };
  };

  if (!available)
    return (
      <div className={`auth-panel ${styles.auth}`}>
        <p className={styles.callout}>{t.unavailable}</p>
        {whatsappLink && (
          <a
            className="button"
            href={whatsappLink}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.whatsapp}
          </a>
        )}
        <div className={styles.authLinks}>
          <Link href={`${base}/login`}>{t.backToLogin}</Link>
        </div>
      </div>
    );

  if (!sent)
    return (
      <div className={`auth-panel ${styles.auth}`}>
        <form
          className={styles.authForm}
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const value = email.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
              setBad("email");
              return setError(t.errors.email);
            }
            setBusy(true);
            setError("");
            const r = await ask();
            setBusy(false);
            // Asked again within the minute: the earlier code still works.
            if (r.ok || r.wait) {
              setError("");
              setSent({ wait: r.wait ?? 60 });
            }
          }}
        >
          <p className={styles.callout}>{t.forgotLead}</p>
          <div className={styles.field}>
            <label htmlFor={emailId}>{t.email}</label>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              dir="ltr"
              value={email}
              aria-invalid={bad === "email"}
              onChange={(e) => {
                setEmail(e.target.value);
                setBad("");
                setError("");
              }}
            />
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button" disabled={busy}>
            {t.sendCode}
          </button>
        </form>
        <div className={styles.authLinks}>
          <Link href={`${base}/login`}>{t.backToLogin}</Link>
        </div>
      </div>
    );

  return (
    <div className={`auth-panel ${styles.auth}`}>
      <form
        className={styles.authForm}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setNote("");
          if (code.length !== 6) {
            setBad("code");
            return setError(t.errors.code);
          }
          if (password.length < 8) {
            setBad("password");
            return setError(t.errors.password);
          }
          setBusy(true);
          setError("");
          const r = await post("/api/account/password/reset", {
            email: email.trim(),
            code,
            password,
          });
          if (r.ok) {
            await syncAccount();
            router.replace(`${base}/account`);
            router.refresh();
            return;
          }
          setBusy(false);
          // "invalid" with a password field problem means a weak password.
          const weak = r.data.fields?.password;
          setBad(weak ? "password" : "code");
          setError(
            weak
              ? t.errors.password
              : t.errors[r.data.code || ""] || t.errors.generic,
          );
        }}
      >
        <p className={styles.callout}>
          {t.sentTo}{" "}
          <strong dir="ltr" className={styles.codeEmail}>
            {email.trim()}
          </strong>
          <br />
          <small>{t.checkSpam}</small>
        </p>
        <CodeInput
          label={t.code}
          value={code}
          invalid={bad === "code"}
          onChange={(v) => {
            setCode(v);
            setBad("");
            setError("");
          }}
        />
        <div className={styles.field}>
          <label htmlFor={passwordId}>{t.newPassword}</label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            aria-invalid={bad === "password"}
            aria-describedby={`${passwordId}-hint`}
            onChange={(e) => {
              setPassword(e.target.value);
              setBad("");
              setError("");
            }}
          />
          <small id={`${passwordId}-hint`} className={styles.hint}>
            {t.passwordHint}
          </small>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {note && (
          <p className={styles.hint} role="status">
            {note}
          </p>
        )}
        <button className="button" disabled={busy}>
          {t.save}
        </button>
        <div className={styles.codeActions}>
          <ResendButton
            locale={locale}
            wait={sent.wait}
            onResend={async () => {
              setError("");
              const r = await ask();
              if (r.ok) {
                setCode("");
                setNote(t.resent);
              }
              return r.wait;
            }}
          />
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              setSent(null);
              setCode("");
              setPassword("");
              setError("");
              setNote("");
            }}
          >
            {t.changeEmail}
          </button>
        </div>
      </form>
    </div>
  );
}
