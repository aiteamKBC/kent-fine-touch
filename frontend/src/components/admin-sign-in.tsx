"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  LockKeyhole,
  Store,
  UserRound,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import styles from "./admin-sign-in.module.css";

const copy = {
  ar: {
    title: "مرحبًا بعودتك",
    subtitle: "سجّل دخولك للمتابعة",
    username: "اسم المستخدم أو البريد الإلكتروني",
    password: "كلمة المرور",
    reveal: "إظهار كلمة المرور",
    conceal: "إخفاء كلمة المرور",
    submit: "تسجيل الدخول",
    submitting: "جارٍ تسجيل الدخول…",
  },
  en: {
    title: "Welcome back",
    subtitle: "Sign in to continue",
    username: "Username or email",
    password: "Password",
    reveal: "Show password",
    conceal: "Hide password",
    submit: "Sign in",
    submitting: "Signing in…",
  },
};

export function AdminSignIn({
  locale,
  onLocaleChange,
  onSubmit,
  busy,
  signingIn,
  feedback,
  storeLabel,
}: {
  locale: Locale;
  onLocaleChange: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  signingIn: boolean;
  feedback: string;
  storeLabel: string;
}) {
  const [passwordShown, setPasswordShown] = useState(false);
  const t = copy[locale];
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <main className={styles.page}>
      <button
        className={styles.language}
        type="button"
        lang={locale === "ar" ? "en" : "ar"}
        onClick={onLocaleChange}
      >
        <Globe className={styles.icon} aria-hidden="true" />
        {locale === "ar" ? "English" : "العربية"}
      </button>

      <div className={styles.content}>
        <div className={styles.intro}>
          <Image
            className={styles.logo}
            src="/brand/logo-dark.png"
            alt="Kent Fine Touch"
            width={800}
            height={800}
            loading="eager"
            unoptimized
          />
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>

        <form
          className={`staff-login ${styles.form}`}
          onSubmit={onSubmit}
          aria-busy={signingIn}
        >
          <div className={styles.field}>
            <label htmlFor="staff-username">{t.username}</label>
            <div className={styles.inputWrap}>
              <input
                id="staff-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                dir="ltr"
                required
              />
              <span className={styles.fieldIcon} aria-hidden="true">
                <UserRound className={styles.icon} />
              </span>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="staff-password">{t.password}</label>
            <div className={styles.inputWrap}>
              <input
                id="staff-password"
                name="password"
                type={passwordShown ? "text" : "password"}
                autoComplete="current-password"
                dir="ltr"
                required
              />
              <span className={styles.fieldIcon} aria-hidden="true">
                <LockKeyhole className={styles.icon} />
              </span>
              <button
                className={styles.reveal}
                type="button"
                aria-controls="staff-password"
                aria-label={passwordShown ? t.conceal : t.reveal}
                aria-pressed={passwordShown}
                onClick={() => setPasswordShown(!passwordShown)}
              >
                {passwordShown ? (
                  <EyeOff className={styles.icon} aria-hidden="true" />
                ) : (
                  <Eye className={styles.icon} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {feedback && (
            <p className={styles.feedback} role="alert">
              {feedback}
            </p>
          )}
          <button className={styles.submit} type="submit" disabled={busy}>
            {signingIn ? t.submitting : t.submit}
            <Arrow className={styles.icon} aria-hidden="true" />
          </button>
        </form>

        <Link className={styles.store} href={`/${locale}`}>
          <Store className={styles.icon} aria-hidden="true" />
          <span>{storeLabel}</span>
        </Link>
      </div>
    </main>
  );
}
