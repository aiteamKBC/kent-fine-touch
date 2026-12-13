"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import styles from "./admin-staff.module.css";
import { PasswordField } from "./staff-password-field";

export type InviteState =
  | {
      kind: "open";
      email: string;
      role: "ADMIN" | "SUPER_ADMIN";
      invitedBy: string;
    }
  | { kind: "used" | "revoked" | "invalid" | "unavailable" };

const closed: Record<
  Exclude<InviteState["kind"], "open">,
  { title: string; text: string }
> = {
  used: {
    title: "استُخدم هذا الرابط بالفعل",
    text: "أُنشئ الحساب من هذه الدعوة. سجّل الدخول ببريدك الإلكتروني وكلمة المرور التي اخترتها.",
  },
  revoked: {
    title: "أُلغيت هذه الدعوة",
    text: "اطلب من المدير العام إرسال دعوة جديدة.",
  },
  invalid: {
    title: "رابط الدعوة غير صالح",
    text: "تأكد من نسخ الرابط كاملًا، أو اطلب من المدير العام إرسال دعوة جديدة.",
  },
  unavailable: {
    title: "تعذر فتح الدعوة الآن",
    text: "حاول مرة أخرى بعد قليل.",
  },
};

export function StaffInvite({
  token,
  state,
}: {
  token: string;
  state: InviteState;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [after, setAfter] = useState<InviteState["kind"] | null>(null);
  const kind = after ?? state.kind;

  if (kind !== "open" || state.kind !== "open") {
    const words = closed[kind as keyof typeof closed];
    return (
      <main className="preview-login">
        <img src="/brand/logo-dark.png" alt="Kent Fine Touch" />
        <h1 className={styles.inviteTitle}>{words.title}</h1>
        <p className={styles.inviteLead}>{words.text}</p>
        <Link className="button" href="/kent_admin">
          الذهاب إلى صفحة الدخول
        </Link>
      </main>
    );
  }

  const roleName = state.role === "SUPER_ADMIN" ? "مدير عام" : "مدير";
  return (
    <main className="preview-login">
      <img src="/brand/logo-dark.png" alt="Kent Fine Touch" />
      <div className={styles.inviteIntro}>
        <span className={styles.inviteBadge}>
          <ShieldCheck size={15} aria-hidden="true" />
          {roleName}
        </span>
        <h1 className={styles.inviteTitle}>انضم إلى لوحة إدارة المتجر</h1>
        <p className={styles.inviteLead}>
          {state.invitedBy ? `دعاك ${state.invitedBy}` : "دُعيت"} للانضمام بدور «
          {roleName}». اكتب اسمك واختر كلمة مرور لإنشاء حسابك.
        </p>
      </div>
      <form
        className={styles.form}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          const password = String(values.get("password") || "");
          const local: Record<string, string> = {};
          if (!String(values.get("firstName") || "").trim())
            local.firstName = "اكتب الاسم الأول.";
          if (password.length < 8) local.password = "اكتب 8 أحرف على الأقل.";
          if (password !== String(values.get("confirm") || ""))
            local.confirm = "كلمتا المرور غير متطابقتين.";
          setFields(local);
          setProblem("");
          if (Object.keys(local).length) {
            form
              .querySelector<HTMLInputElement>(
                `[name=${Object.keys(local)[0]}]`,
              )
              ?.focus();
            return;
          }
          setBusy(true);
          const response = await fetch(`/api/staff/invite/${token}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              firstName: values.get("firstName"),
              lastName: values.get("lastName"),
              password,
            }),
          }).catch(() => null);
          if (response?.ok) {
            // Signed in: open the administration.
            router.replace("/kent_admin");
            return;
          }
          setBusy(false);
          const data = response ? await response.json().catch(() => ({})) : {};
          if (data.code === "used" || data.code === "revoked") {
            setAfter(data.code);
            return;
          }
          if (data.code === "member") {
            setAfter("used");
            return;
          }
          if (data.fields) {
            const server: Record<string, string> = {};
            for (const [key, list] of Object.entries(data.fields))
              server[key] = (list as string[]).join(" ");
            setFields(server);
            form
              .querySelector<HTMLInputElement>(
                `[name=${Object.keys(server)[0]}]`,
              )
              ?.focus();
            return;
          }
          setProblem("تعذر إنشاء الحساب. حاول مرة أخرى.");
        }}
      >
        <div className={styles.field}>
          <label htmlFor="invite-email-shown">البريد الإلكتروني</label>
          <input
            id="invite-email-shown"
            value={state.email}
            readOnly
            dir="ltr"
            autoComplete="username"
            className={styles.readOnly}
          />
          <span className={styles.hint}>ستسجّل الدخول بهذا البريد لاحقًا.</span>
        </div>
        <div className={styles.nameRow}>
          <div className={styles.field}>
            <label htmlFor="invite-first">الاسم الأول</label>
            <input
              id="invite-first"
              name="firstName"
              required
              maxLength={150}
              autoComplete="given-name"
              aria-invalid={fields.firstName ? true : undefined}
              aria-describedby={
                fields.firstName ? "invite-first-error" : undefined
              }
            />
            {fields.firstName && (
              <span id="invite-first-error" className={styles.fieldError}>
                {fields.firstName}
              </span>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="invite-last">
              اسم العائلة <span className="muted small">(اختياري)</span>
            </label>
            <input
              id="invite-last"
              name="lastName"
              maxLength={150}
              autoComplete="family-name"
              aria-invalid={fields.lastName ? true : undefined}
            />
            {fields.lastName && (
              <span className={styles.fieldError}>{fields.lastName}</span>
            )}
          </div>
        </div>
        <PasswordField
          label="كلمة المرور"
          name="password"
          autoComplete="new-password"
          error={fields.password}
          hint="8 أحرف على الأقل، ولا تكون أرقامًا فقط أو كلمة شائعة."
        />
        <PasswordField
          label="تأكيد كلمة المرور"
          name="confirm"
          autoComplete="new-password"
          error={fields.confirm}
        />
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <button className="button" disabled={busy}>
          {busy ? "جارٍ إنشاء الحساب…" : "إنشاء الحساب والدخول"}
        </button>
      </form>
    </main>
  );
}
