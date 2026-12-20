import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Lock,
  ShieldCheck,
  Trash2,
  UserPen,
  UserPlus,
  X,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import {
  sectionKeys,
  sectionLabels,
  sectionsNeedingOrders,
  type Section,
} from "@/lib/permissions";
import { useLiveRefresh } from "./admin-orders";
import styles from "./admin-staff.module.css";
import { PasswordField } from "./staff-password-field";

// ---------- Types and words ----------
type StaffRole = "SUPER_ADMIN" | "ADMIN";
type Member = {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  role: StaffRole;
  // The sections this person can open (all of them for a Super Admin).
  sections: Section[];
  active: boolean;
  locked: boolean;
  lastLogin: string | null;
  joined: string | null;
  self: boolean;
};
type Invitation = {
  id: number;
  email: string;
  role: StaffRole;
  sections: Section[];
  invitedBy: string;
  createdAt: string;
  token: string;
};
type Problem = {
  error?: string;
  code?: string;
  fields?: Record<string, string[]>;
};

const roleNames: Record<StaffRole, [string, string]> = {
  SUPER_ADMIN: ["مدير عام", "Super Admin"],
  ADMIN: ["مدير", "Admin"],
};
const roleHelp: Record<StaffRole, [string, string]> = {
  ADMIN: [
    "يرى في لوحة الإدارة الأقسام التي تختارها له فقط.",
    "Sees only the administration sections you choose.",
  ],
  SUPER_ADMIN: [
    "كل صلاحيات المدير، إضافةً إلى إدارة الموظفين وحذف الطلبات والعملاء والإعدادات التقنية.",
    "Everything an Admin does, plus staff, deleting orders and customers, and technical settings.",
  ],
};
const roleName = (role: StaffRole, ar: boolean) => roleNames[role][ar ? 0 : 1];

// Messages for the codes Django returns.
function problemText(problem: Problem | null, ar: boolean) {
  const words: Record<string, [string, string]> = {
    self: [
      "لا يمكنك تغيير ذلك في حسابك.",
      "You can't change that on your own account.",
    ],
    last_super_admin: [
      "يجب أن يبقى مدير عام نشط واحد على الأقل. عيّن مديرًا عامًا آخر أولًا.",
      "The store needs at least one active Super Admin. Make someone else Super Admin first.",
    ],
    not_pending: [
      "لم تعد هذه الدعوة معلّقة.",
      "This invitation is no longer pending.",
    ],
    not_found: ["لم يعد هذا العنصر موجودًا.", "This item no longer exists."],
    no_sections: [
      "اختر قسمًا واحدًا على الأقل للمدير.",
      "Choose at least one section for the Admin.",
    ],
  };
  const known = problem?.code && words[problem.code];
  if (known) return known[ar ? 0 : 1];
  return ar
    ? "تعذر تنفيذ الإجراء. حاول مرة أخرى."
    : "The action failed. Try again.";
}

const fieldText = (problem: Problem | null, field: string) =>
  problem?.fields?.[field]?.join(" ") ?? "";

async function post(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = response
    ? await response.json().catch(() => ({}))
    : { code: "network" };
  return { ok: Boolean(response?.ok), data };
}

const dateText = (value: string | null, ar: boolean) =>
  value
    ? new Date(value).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : ar
      ? "لم يدخل بعد"
      : "Never";

// ---------- Sections an Admin may open ----------
// Order actions sit under Orders: they need it, and removing Orders removes them.
const sectionSummary = (role: StaffRole, sections: Section[], ar: boolean) =>
  role === "SUPER_ADMIN" || sections.length === sectionKeys.length
    ? ar
      ? "كل الأقسام"
      : "Every section"
    : sections.map((key) => sectionLabels[key]).join("، ");
const sameSections = (a: Section[], b: Section[]) =>
  a.length === b.length && a.every((key) => b.includes(key));

function SectionPicker({
  value,
  onChange,
  ar,
  error,
}: {
  value: Section[];
  onChange: (next: Section[]) => void;
  ar: boolean;
  error?: string;
}) {
  const errorId = useId();
  const toggle = (key: Section, on: boolean) => {
    const next = new Set(value);
    if (on) {
      next.add(key);
      if (sectionsNeedingOrders.includes(key)) next.add("orders");
    } else {
      next.delete(key);
      if (key === "orders")
        sectionsNeedingOrders.forEach((sub) => next.delete(sub));
    }
    onChange(sectionKeys.filter((k) => next.has(k)));
  };
  const all = value.length === sectionKeys.length;
  return (
    <fieldset
      className={styles.sections}
      aria-describedby={error ? errorId : undefined}
    >
      <legend>
        {ar ? "الأقسام التي يراها" : "Sections they can open"}
        <button
          type="button"
          className={styles.selectAll}
          onClick={() => onChange(all ? [] : [...sectionKeys])}
        >
          {all
            ? ar
              ? "إلغاء الكل"
              : "Clear all"
            : ar
              ? "تحديد الكل"
              : "Select all"}
        </button>
      </legend>
      {sectionKeys.map((key) => {
        const sub = sectionsNeedingOrders.includes(key);
        return (
          <label
            key={key}
            className={`${styles.sectionOption} ${sub ? styles.subSection : ""}`}
          >
            <input
              type="checkbox"
              checked={value.includes(key)}
              onChange={(e) => toggle(key, e.target.checked)}
            />
            {sectionLabels[key]}
          </label>
        );
      })}
      {error && (
        <span id={errorId} className={styles.fieldError} role="alert">
          {error}
        </span>
      )}
    </fieldset>
  );
}

export const inviteLink = (token: string) =>
  `${window.location.origin}/kent_admin/invite/${token}`;

// ---------- A small message at the top that closes itself ----------
function Popup({ text, onDone }: { text: string; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const timer = window.setTimeout(() => done.current(), 2500);
    return () => window.clearTimeout(timer);
  }, [text]);
  return (
    <div className={styles.popup} role="status">
      <CheckCircle2 size={17} aria-hidden="true" />
      {text}
    </div>
  );
}

// ---------- Dialog frame ----------
function Dialog({
  title,
  icon,
  description,
  describedBy,
  className,
  onClose,
  busy = false,
  closeLabel = "إغلاق",
  children,
}: {
  closeLabel?: string;
  title: string;
  icon?: React.ReactNode;
  description?: string;
  describedBy?: string;
  className?: string;
  onClose: () => void;
  busy?: boolean;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={className ? `${styles.dialog} ${className}` : styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : describedBy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className={styles.dialogHead}>
        <h2 id={titleId}>
          {icon}
          {title}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={closeLabel}
          disabled={busy}
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {description && (
        <p id={descriptionId} className={styles.dialogText}>
          {description}
        </p>
      )}
      {children}
    </dialog>
  );
}

// ---------- The section ----------
export function AdminStaff({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const [data, setData] = useState<{
    members: Member[];
    invitations: Invitation[];
  } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [popup, setPopup] = useState("");
  const [inviting, setInviting] = useState(false);
  const [managing, setManaging] = useState<number | null>(null);
  const [revoking, setRevoking] = useState<Invitation | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/staff", {
      cache: "no-store",
    }).catch(() => null);
    const loaded = response?.ok
      ? await response.json().catch(() => null)
      : null;
    if (!loaded) {
      setLoadError(true);
      return;
    }
    setLoadError(false);
    setData(loaded);
  }, []);
  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);
  // An accepted invitation shows up in the list by itself.
  useLiveRefresh(load, 10000);

  const managed = data?.members.find((m) => m.id === managing) ?? null;
  const activeCount = data?.members.filter((m) => m.active).length ?? 0;

  return (
    <div className="admin-content">
      <div className={styles.head}>
        <div>
          <h1>{ar ? "إدارة الموظفين" : "Staff"}</h1>
          <p className="muted small">
            {ar
              ? "ادعُ أعضاء الفريق وحدّد صلاحياتهم. هذه الصفحة للمدير العام فقط."
              : "Invite your team and choose what they can do. Only Super Admins see this page."}
          </p>
        </div>
        <button
          type="button"
          className="button"
          onClick={() => setInviting(true)}
        >
          <UserPlus size={18} aria-hidden="true" />
          {ar ? "دعوة موظف" : "Invite staff member"}
        </button>
      </div>

      {loadError && !data && (
        <p className="error" role="alert">
          {ar ? "تعذر تحميل الموظفين." : "Staff could not be loaded."}
        </p>
      )}

      {data && data.invitations.length > 0 && (
        <section className={styles.block} aria-labelledby="staff-invitations">
          <h2 id="staff-invitations" className={styles.blockTitle}>
            {ar ? "دعوات لم تُقبل بعد" : "Pending invitations"}
            <span className={styles.count}>{data.invitations.length}</span>
          </h2>
          <ul className={styles.invitations}>
            {data.invitations.map((invitation) => (
              <InvitationRow
                key={invitation.id}
                invitation={invitation}
                ar={ar}
                onRevoke={() => setRevoking(invitation)}
              />
            ))}
          </ul>
        </section>
      )}

      {data && (
        <section className={styles.block} aria-labelledby="staff-members">
          <h2 id="staff-members" className={styles.blockTitle}>
            {ar ? "الموظفون" : "Team"}
            <span className={styles.count}>{activeCount}</span>
          </h2>
          <div className="table-container">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{ar ? "الموظف" : "Staff member"}</th>
                  <th>{ar ? "الدور والأقسام" : "Role and sections"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  <th>{ar ? "آخر دخول" : "Last sign-in"}</th>
                  <th>
                    <span className="sr-only">
                      {ar ? "الإجراءات" : "Actions"}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.id} className={m.active ? "" : styles.inactiveRow}>
                    <td>
                      <div className={styles.person}>
                        <span className={styles.initial} aria-hidden="true">
                          {m.name.trim().charAt(0).toUpperCase()}
                        </span>
                        <span>
                          <strong>
                            <bdi>{m.name}</bdi>
                            {m.self && (
                              <span className={styles.you}>
                                {ar ? "أنت" : "You"}
                              </span>
                            )}
                          </strong>
                          <span className="muted small" dir="ltr">
                            {m.email || m.username}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`${styles.role} ${m.role === "SUPER_ADMIN" ? styles.superRole : ""}`}
                      >
                        {m.role === "SUPER_ADMIN" && (
                          <ShieldCheck size={14} aria-hidden="true" />
                        )}
                        {roleName(m.role, ar)}
                      </span>
                      <span className={`muted small ${styles.access}`}>
                        {sectionSummary(m.role, m.sections, ar)}
                      </span>
                    </td>
                    <td>
                      <MemberStatus member={m} ar={ar} />
                    </td>
                    <td className="small">{dateText(m.lastLogin, ar)}</td>
                    <td className={styles.rowAction}>
                      {m.self ? (
                        <span className="muted small">
                          {ar ? "حسابك" : "Your account"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={`button secondary ${styles.compact}`}
                          aria-label={
                            ar ? `إدارة حساب ${m.name}` : `Manage ${m.name}`
                          }
                          onClick={() => setManaging(m.id)}
                        >
                          {ar ? "إدارة" : "Manage"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {inviting && (
        <InviteDialog
          ar={ar}
          onClose={() => setInviting(false)}
          onCreated={() => load()}
        />
      )}
      {managed && (
        <ManageDialog
          key={managed.id}
          member={managed}
          ar={ar}
          onClose={() => setManaging(null)}
          onDeleted={(message) => {
            setManaging(null);
            setData(
              (current) =>
                current && {
                  ...current,
                  members: current.members.filter((m) => m.id !== managed.id),
                },
            );
            setPopup(message);
            load();
          }}
          onChanged={(member, message) => {
            setData(
              (current) =>
                current && {
                  ...current,
                  members: current.members.map((m) =>
                    m.id === member.id ? member : m,
                  ),
                },
            );
            setPopup(message);
            load();
          }}
        />
      )}
      {revoking && (
        <RevokeDialog
          invitation={revoking}
          ar={ar}
          onClose={() => setRevoking(null)}
          onRevoked={() => {
            setRevoking(null);
            setPopup(ar ? "أُلغيت الدعوة." : "Invitation cancelled.");
            load();
          }}
        />
      )}
      {popup && <Popup text={popup} onDone={() => setPopup("")} />}
    </div>
  );
}

function MemberStatus({ member, ar }: { member: Member; ar: boolean }) {
  if (!member.active)
    return (
      <span className={`${styles.state} ${styles.stateOff}`}>
        {ar ? "موقوف" : "Deactivated"}
      </span>
    );
  if (member.locked)
    return (
      <span className={`${styles.state} ${styles.stateLocked}`}>
        <Lock size={13} aria-hidden="true" />
        {ar ? "مقفل مؤقتًا" : "Locked"}
      </span>
    );
  return (
    <span className={`${styles.state} ${styles.stateOn}`}>
      {ar ? "نشط" : "Active"}
    </span>
  );
}

// ---------- Copying a link ----------
function useCopy() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async (text: string, field?: HTMLInputElement | null) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // No clipboard access: select the link so it can be copied by hand.
      field?.focus();
      field?.select();
    }
  };
  return { copied, copy };
}

function InvitationRow({
  invitation,
  ar,
  onRevoke,
}: {
  invitation: Invitation;
  ar: boolean;
  onRevoke: () => void;
}) {
  const { copied, copy } = useCopy();
  return (
    <li className={styles.invitation}>
      <span className={styles.inviteIcon} aria-hidden="true">
        <Link2 size={17} />
      </span>
      <span className={styles.inviteWho}>
        <strong dir="ltr">{invitation.email}</strong>
        <span className="muted small">
          {roleName(invitation.role, ar)}
          {invitation.role === "ADMIN" &&
            ` (${sectionSummary(invitation.role, invitation.sections, ar)})`}{" "}
          ·{" "}
          {ar
            ? `أُرسلت ${dateText(invitation.createdAt, ar)}${invitation.invitedBy ? ` بواسطة ${invitation.invitedBy}` : ""}`
            : `Sent ${dateText(invitation.createdAt, ar)}${invitation.invitedBy ? ` by ${invitation.invitedBy}` : ""}`}
        </span>
      </span>
      <span className={styles.inviteActions}>
        <button
          type="button"
          className={`button secondary ${styles.compact}`}
          aria-label={
            ar
              ? `نسخ رابط دعوة ${invitation.email}`
              : `Copy the invitation link for ${invitation.email}`
          }
          onClick={() => copy(inviteLink(invitation.token))}
        >
          {copied ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
          {copied
            ? ar
              ? "تم النسخ"
              : "Copied"
            : ar
              ? "نسخ الرابط"
              : "Copy link"}
        </button>
        <button
          type="button"
          className={styles.textDanger}
          aria-label={
            ar
              ? `إلغاء دعوة ${invitation.email}`
              : `Cancel the invitation for ${invitation.email}`
          }
          onClick={onRevoke}
        >
          {ar ? "إلغاء الدعوة" : "Cancel"}
        </button>
      </span>
    </li>
  );
}

// ---------- Inviting ----------
function InviteDialog({
  ar,
  onClose,
  onCreated,
}: {
  ar: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [role, setRole] = useState<StaffRole>("ADMIN");
  const [sections, setSections] = useState<Section[]>([...sectionKeys]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [created, setCreated] = useState<Invitation | null>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const { copied, copy } = useCopy();
  const emailError = fieldText(problem, "email");

  if (created) {
    const link = inviteLink(created.token);
    return (
      <Dialog
        closeLabel={ar ? "إغلاق" : "Close"}
        title={ar ? "رابط الدعوة جاهز" : "The invitation link is ready"}
        description={
          ar
            ? `أرسل هذا الرابط إلى ${created.email} عبر واتساب أو أي وسيلة آمنة. عند فتحه يكتب اسمه ويختار كلمة المرور بنفسه.`
            : `Send this link to ${created.email} on WhatsApp or another safe channel. They choose their own name and password.`
        }
        onClose={onClose}
      >
        <div className={styles.linkBox}>
          <input
            ref={linkField}
            readOnly
            value={link}
            dir="ltr"
            aria-label={ar ? "رابط الدعوة" : "Invitation link"}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button
            type="button"
            className="button"
            onClick={() => copy(link, linkField.current)}
          >
            {copied ? (
              <Check size={17} aria-hidden="true" />
            ) : (
              <Copy size={17} aria-hidden="true" />
            )}
            {copied
              ? ar
                ? "تم النسخ"
                : "Copied"
              : ar
                ? "نسخ الرابط"
                : "Copy link"}
          </button>
        </div>
        <ul className={styles.facts}>
          <li>
            {ar
              ? "يعمل الرابط مرة واحدة فقط، ثم يتوقف."
              : "The link works once, then stops."}
          </li>
          <li>
            {ar
              ? "يبقى في «دعوات لم تُقبل بعد»، ويمكنك نسخه مرة أخرى أو إلغاؤه في أي وقت."
              : "It stays under Pending invitations: copy it again or cancel it at any time."}
          </li>
        </ul>
        <div className={styles.dialogActions}>
          <button type="button" className="button secondary" onClick={onClose}>
            {ar ? "تم" : "Done"}
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      closeLabel={ar ? "إغلاق" : "Close"}
      title={ar ? "دعوة موظف" : "Invite a staff member"}
      description={
        ar
          ? "سننشئ رابطًا خاصًا ترسله إليه، فينشئ حسابه بنفسه."
          : "We'll create a private link for them to set up their own account."
      }
      onClose={onClose}
      busy={busy}
    >
      <form
        className={styles.form}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const email = String(new FormData(form).get("email") || "").trim();
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setProblem({
              fields: {
                email: [
                  ar
                    ? "اكتب بريدًا إلكترونيًا صحيحًا."
                    : "Enter a valid email address.",
                ],
              },
            });
            form.querySelector<HTMLInputElement>("input[name=email]")?.focus();
            return;
          }
          if (role === "ADMIN" && !sections.length) {
            setProblem({ code: "no_sections" });
            return;
          }
          setBusy(true);
          setProblem(null);
          const result = await post("/api/admin/staff", {
            email,
            role,
            ...(role === "ADMIN" && { sections }),
          });
          setBusy(false);
          if (result.ok) {
            setCreated(result.data.invitation);
            onCreated();
          } else {
            setProblem(result.data);
            form.querySelector<HTMLInputElement>("input[name=email]")?.focus();
          }
        }}
      >
        <div className={styles.field}>
          <label htmlFor="invite-email">
            {ar ? "البريد الإلكتروني للموظف" : "Staff member's email"}
          </label>
          <input
            id="invite-email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="off"
            required
            autoFocus
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "invite-email-error" : undefined}
          />
          {emailError && (
            <span id="invite-email-error" className={styles.fieldError}>
              {emailError}
            </span>
          )}
        </div>
        <fieldset className={styles.roles}>
          <legend>{ar ? "الدور" : "Role"}</legend>
          {(["ADMIN", "SUPER_ADMIN"] as const).map((key) => (
            <label
              key={key}
              className={`${styles.roleOption} ${role === key ? styles.roleChosen : ""}`}
            >
              <input
                type="radio"
                name="role"
                value={key}
                checked={role === key}
                onChange={() => setRole(key)}
              />
              <span>
                <strong>{roleName(key, ar)}</strong>
                <span className="muted small">{roleHelp[key][ar ? 0 : 1]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {role === "ADMIN" && (
          <SectionPicker
            value={sections}
            onChange={setSections}
            ar={ar}
            error={
              problem?.code === "no_sections"
                ? problemText(problem, ar)
                : undefined
            }
          />
        )}
        {problem && !emailError && problem.code !== "no_sections" && (
          <p className="error" role="alert">
            {problemText(problem, ar)}
          </p>
        )}
        <div className={styles.dialogActions}>
          <button className="button" disabled={busy}>
            <Link2 size={17} aria-hidden="true" />
            {busy
              ? ar
                ? "جارٍ الإنشاء…"
                : "Creating…"
              : ar
                ? "إنشاء رابط الدعوة"
                : "Create invitation link"}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            {ar ? "رجوع" : "Back"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function RevokeDialog({
  invitation,
  ar,
  onClose,
  onRevoked,
}: {
  invitation: Invitation;
  ar: boolean;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  return (
    <Dialog
      closeLabel={ar ? "إغلاق" : "Close"}
      title={ar ? "إلغاء الدعوة؟" : "Cancel this invitation?"}
      description={
        ar
          ? `سيتوقف رابط دعوة ${invitation.email} فورًا. يمكنك إرسال دعوة جديدة لاحقًا.`
          : `The link sent to ${invitation.email} stops working at once. You can send a new one later.`
      }
      onClose={onClose}
      busy={busy}
    >
      {problem && (
        <p className="error" role="alert">
          {problemText(problem, ar)}
        </p>
      )}
      <div className={styles.dialogActions}>
        <button
          type="button"
          className={`button ${styles.dangerButton}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const result = await post(
              `/api/admin/staff/invitations/${invitation.id}`,
              { action: "revoke" },
            );
            setBusy(false);
            if (result.ok) onRevoked();
            else setProblem(result.data);
          }}
        >
          {ar ? "إلغاء الدعوة" : "Cancel invitation"}
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={onClose}
        >
          {ar ? "رجوع" : "Back"}
        </button>
      </div>
    </Dialog>
  );
}

// ---------- Managing one account ----------
function ManageDialog({
  member,
  ar,
  onClose,
  onChanged,
  onDeleted,
}: {
  member: Member;
  ar: boolean;
  onClose: () => void;
  onChanged: (member: Member, message: string) => void;
  onDeleted: (message: string) => void;
}) {
  const [role, setRole] = useState<StaffRole>(member.role);
  const [sections, setSections] = useState<Section[]>(member.sections);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [askDeactivate, setAskDeactivate] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const accessChanged =
    role !== member.role ||
    (role === "ADMIN" && !sameSections(sections, member.sections));

  async function act(body: Record<string, unknown>, message: string) {
    setBusy(true);
    setProblem(null);
    const result = await post(`/api/admin/staff/members/${member.id}`, body);
    setBusy(false);
    if (!result.ok) {
      setProblem(result.data);
      return false;
    }
    onChanged(result.data.member, message);
    return true;
  }

  return (
    <Dialog
      closeLabel={ar ? "إغلاق" : "Close"}
      title={ar ? `إدارة حساب ${member.name}` : `Manage ${member.name}`}
      onClose={onClose}
      busy={busy}
    >
      <p className={styles.dialogWho} dir="ltr">
        {member.email || member.username}
      </p>

      {member.active && member.locked && (
        <section className={`${styles.panel} ${styles.panelWarn}`}>
          <h3>{ar ? "الحساب مقفل مؤقتًا" : "Temporarily locked"}</h3>
          <p>
            {ar
              ? "أُدخلت كلمة مرور خاطئة 5 مرات، فأُقفل الدخول 15 دقيقة. يمكنك فتحه الآن."
              : "Five wrong passwords locked sign-in for 15 minutes. You can unlock it now."}
          </p>
          <button
            type="button"
            className={`button secondary ${styles.compact}`}
            disabled={busy}
            onClick={() =>
              act(
                { action: "unlock" },
                ar ? "فُتح الحساب." : "Account unlocked.",
              )
            }
          >
            {ar ? "فتح الحساب" : "Unlock"}
          </button>
        </section>
      )}

      {member.active && (
        <section className={styles.panel}>
          <h3>{ar ? "الدور والأقسام" : "Role and sections"}</h3>
          <fieldset className={styles.roles}>
            <legend className="sr-only">{ar ? "الدور" : "Role"}</legend>
            {(["ADMIN", "SUPER_ADMIN"] as const).map((key) => (
              <label
                key={key}
                className={`${styles.roleOption} ${role === key ? styles.roleChosen : ""}`}
              >
                <input
                  type="radio"
                  name={`role-${member.id}`}
                  value={key}
                  checked={role === key}
                  onChange={() => setRole(key)}
                />
                <span>
                  <strong>{roleName(key, ar)}</strong>
                  <span className="muted small">
                    {roleHelp[key][ar ? 0 : 1]}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          {role === "ADMIN" && (
            <SectionPicker value={sections} onChange={setSections} ar={ar} />
          )}
          {accessChanged && (
            <button
              type="button"
              className={`button ${styles.compact}`}
              disabled={busy}
              onClick={() => {
                if (role === "ADMIN" && !sections.length) {
                  setProblem({ code: "no_sections" });
                  return;
                }
                act(
                  {
                    action: "role",
                    role,
                    ...(role === "ADMIN" && { sections }),
                  },
                  role !== member.role
                    ? ar
                      ? `أصبح ${member.name} ${roleName(role, ar)}.`
                      : `${member.name} is now ${roleName(role, ar)}.`
                    : ar
                      ? `حُفظت أقسام ${member.name}.`
                      : `${member.name}'s sections were saved.`,
                );
              }}
            >
              {ar ? "حفظ التغييرات" : "Save changes"}
            </button>
          )}
        </section>
      )}

      {member.active && (
        <section className={styles.panel}>
          <h3>{ar ? "كلمة المرور" : "Password"}</h3>
          {!passwordOpen ? (
            <>
              <p>
                {ar
                  ? "إذا نسي الموظف كلمة المرور، عيّن له كلمة مرور جديدة وأرسلها إليه."
                  : "If they forgot their password, set a new one and send it to them."}
              </p>
              <button
                type="button"
                className={`button secondary ${styles.compact}`}
                onClick={() => setPasswordOpen(true)}
              >
                <KeyRound size={16} aria-hidden="true" />
                {ar ? "تعيين كلمة مرور جديدة" : "Set a new password"}
              </button>
            </>
          ) : (
            <form
              className={styles.form}
              noValidate
              onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const password = String(
                  new FormData(form).get("password") || "",
                );
                const ok = await act(
                  { action: "password", password },
                  ar ? "حُفظت كلمة المرور الجديدة." : "New password saved.",
                );
                if (ok) setPasswordOpen(false);
                else form.querySelector<HTMLInputElement>("input")?.focus();
              }}
            >
              <PasswordField
                label={ar ? "كلمة المرور الجديدة" : "New password"}
                name="password"
                autoComplete="new-password"
                error={fieldText(problem, "password")}
                hint={
                  ar
                    ? "8 أحرف على الأقل. سيخرج الموظف من الأجهزة المسجّل عليها ويدخل بكلمة المرور الجديدة."
                    : "At least 8 characters. They are signed out everywhere and use the new password."
                }
              />
              <div className={styles.inlineActions}>
                <button className={`button ${styles.compact}`} disabled={busy}>
                  {ar ? "حفظ كلمة المرور" : "Save password"}
                </button>
                <button
                  type="button"
                  className={`button secondary ${styles.compact}`}
                  disabled={busy}
                  onClick={() => {
                    setPasswordOpen(false);
                    setProblem(null);
                  }}
                >
                  {ar ? "رجوع" : "Back"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section
        className={`${styles.panel} ${member.active ? styles.panelDanger : ""}`}
      >
        <h3>
          {member.active
            ? ar
              ? "إيقاف الحساب"
              : "Deactivate"
            : ar
              ? "الحساب موقوف"
              : "Deactivated"}
        </h3>
        {member.active ? (
          askDeactivate ? (
            <>
              <p role="alert">
                {ar
                  ? `سيخرج ${member.name} من لوحة الإدارة فورًا ولن يتمكن من الدخول. يبقى سجل أعماله محفوظًا، ويمكنك إعادة تفعيل الحساب في أي وقت.`
                  : `${member.name} is signed out at once and can't sign in. Their history is kept, and you can reactivate the account at any time.`}
              </p>
              <div className={styles.inlineActions}>
                <button
                  type="button"
                  className={`button ${styles.compact} ${styles.dangerButton}`}
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await act(
                        { action: "deactivate" },
                        ar
                          ? `أُوقف حساب ${member.name}.`
                          : `${member.name} was deactivated.`,
                      )
                    )
                      setAskDeactivate(false);
                  }}
                >
                  {ar ? "تأكيد الإيقاف" : "Confirm"}
                </button>
                <button
                  type="button"
                  className={`button secondary ${styles.compact}`}
                  disabled={busy}
                  onClick={() => setAskDeactivate(false)}
                >
                  {ar ? "رجوع" : "Back"}
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {ar
                  ? "يمنعه من الدخول مع بقاء حسابه، فيمكنك إعادة تفعيله في أي وقت."
                  : "Stops them signing in but keeps the account, so you can reactivate it at any time."}
              </p>
              <button
                type="button"
                className={styles.textDanger}
                onClick={() => setAskDeactivate(true)}
              >
                {ar ? "إيقاف الحساب" : "Deactivate account"}
              </button>
            </>
          )
        ) : (
          <>
            <p>
              {ar
                ? "لا يستطيع هذا الموظف الدخول. أعد تفعيله ليعود بنفس بياناته ودوره."
                : "This person can't sign in. Reactivate to restore access with the same details and role."}
            </p>
            <button
              type="button"
              className={`button ${styles.compact}`}
              disabled={busy}
              onClick={() =>
                act(
                  { action: "activate" },
                  ar
                    ? `أُعيد تفعيل حساب ${member.name}.`
                    : `${member.name} was reactivated.`,
                )
              }
            >
              {ar ? "إعادة التفعيل" : "Reactivate"}
            </button>
          </>
        )}
      </section>

      <section className={`${styles.panel} ${styles.panelDanger}`}>
        <h3>{ar ? "حذف الحساب" : "Delete account"}</h3>
        {askDelete ? (
          <>
            <p role="alert">
              {ar
                ? `سيُحذف حساب ${member.name} نهائيًا ولا يمكن استرجاعه، ويخرج من لوحة الإدارة فورًا. يبقى اسمه وما فعله في سجل التعديلات. لإعادته لاحقًا أرسل له دعوة جديدة.`
                : `${member.name}'s account is removed for good and can't be restored; they are signed out at once. Their name and changes stay in the history. To bring them back, send a new invitation.`}
            </p>
            <div className={styles.inlineActions}>
              <button
                type="button"
                className={`button ${styles.compact} ${styles.dangerButton}`}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setProblem(null);
                  const result = await post(
                    `/api/admin/staff/members/${member.id}`,
                    { action: "delete" },
                  );
                  setBusy(false);
                  if (!result.ok) {
                    setProblem(result.data);
                    return;
                  }
                  onDeleted(
                    ar
                      ? `حُذف حساب ${member.name}.`
                      : `${member.name}'s account was deleted.`,
                  );
                }}
              >
                {ar ? "تأكيد الحذف" : "Delete for good"}
              </button>
              <button
                type="button"
                className={`button secondary ${styles.compact}`}
                disabled={busy}
                onClick={() => setAskDelete(false)}
              >
                {ar ? "رجوع" : "Back"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {ar
                ? "يحذف الحساب نهائيًا. إن كنت تريد منعه من الدخول فقط مع إمكانية إعادته، فاستخدم الإيقاف."
                : "Removes the account for good. To only stop them signing in, with the option to bring them back, deactivate instead."}
            </p>
            <button
              type="button"
              className={styles.textDanger}
              onClick={() => setAskDelete(true)}
            >
              <Trash2 size={15} aria-hidden="true" />
              {ar ? "حذف الحساب" : "Delete account"}
            </button>
          </>
        )}
      </section>

      {problem && !fieldText(problem, "password") && (
        <p className="error" role="alert">
          {problemText(problem, ar)}
        </p>
      )}
    </Dialog>
  );
}

// ---------- Editing one's own profile (top bar) ----------
export function OwnProfileDialog({
  ar,
  firstName,
  lastName,
  onClose,
  onPassword,
  onDone,
}: {
  ar: boolean;
  firstName: string;
  lastName: string;
  onClose: () => void;
  onPassword: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const firstError = fieldText(problem, "firstName");
  const lastError = fieldText(problem, "lastName");
  return (
    <Dialog
      className={styles.ownPasswordDialog}
      closeLabel={ar ? "إغلاق" : "Close"}
      title={ar ? "تعديل الملف الشخصي" : "Edit profile"}
      icon={
        <span className={styles.ownPasswordIcon} aria-hidden="true">
          <UserPen size={20} />
        </span>
      }
      onClose={onClose}
      busy={busy}
    >
      <form
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          setBusy(true);
          setProblem(null);
          const result = await post("/api/staff/profile", {
            firstName: values.get("firstName"),
            lastName: values.get("lastName"),
          });
          setBusy(false);
          if (result.ok) onDone();
          else setProblem(result.data);
        }}
      >
        <div className={`${styles.form} ${styles.ownPasswordFields}`}>
          <div className={styles.field}>
            <label htmlFor="profile-first">
              {ar ? "الاسم الأول" : "First name"}
            </label>
            <input
              id="profile-first"
              name="firstName"
              defaultValue={firstName}
              required
              maxLength={150}
              autoComplete="given-name"
              aria-invalid={firstError ? true : undefined}
              aria-describedby={firstError ? "profile-first-error" : undefined}
            />
            {firstError && (
              <span id="profile-first-error" className={styles.fieldError}>
                {firstError}
              </span>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="profile-last">
              {ar ? "اسم العائلة" : "Last name"}{" "}
              <span className="muted small">
                {ar ? "(اختياري)" : "(optional)"}
              </span>
            </label>
            <input
              id="profile-last"
              name="lastName"
              defaultValue={lastName}
              maxLength={150}
              autoComplete="family-name"
              aria-invalid={lastError ? true : undefined}
              aria-describedby={lastError ? "profile-last-error" : undefined}
            />
            {lastError && (
              <span id="profile-last-error" className={styles.fieldError}>
                {lastError}
              </span>
            )}
          </div>
          {problem && !problem.fields && (
            <p className="error" role="alert">
              {problemText(problem, ar)}
            </p>
          )}
          <p className={styles.ownPasswordNote}>
            <KeyRound size={17} aria-hidden="true" />
            <span>
              {ar ? "تريد تغيير كلمة المرور؟ " : "Want a new password? "}
              <button
                type="button"
                className={styles.textLink}
                disabled={busy}
                onClick={onPassword}
              >
                {ar ? "تغيير كلمة المرور" : "Change password"}
              </button>
            </span>
          </p>
        </div>
        <div className={styles.ownPasswordActions}>
          <button type="submit" className="button" disabled={busy}>
            {ar ? "حفظ" : "Save"}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            {ar ? "إلغاء" : "Cancel"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------- Changing one's own password (top bar) ----------
export function OwnPasswordDialog({
  ar,
  onClose,
  onDone,
}: {
  ar: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const sessionNoteId = useId();
  return (
    <Dialog
      className={styles.ownPasswordDialog}
      closeLabel={ar ? "إغلاق" : "Close"}
      title={ar ? "تغيير كلمة المرور" : "Change password"}
      icon={
        <span className={styles.ownPasswordIcon} aria-hidden="true">
          <Lock size={20} />
        </span>
      }
      describedBy={sessionNoteId}
      onClose={onClose}
      busy={busy}
    >
      <form
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const next = String(values.get("new") || "");
          if (next !== String(values.get("confirm") || "")) {
            setProblem({
              fields: {
                confirm: [
                  ar
                    ? "كلمتا المرور غير متطابقتين."
                    : "The passwords don't match.",
                ],
              },
            });
            return;
          }
          setBusy(true);
          setProblem(null);
          const result = await post("/api/staff/password", {
            current: values.get("current"),
            new: next,
          });
          setBusy(false);
          if (result.ok) onDone();
          else setProblem(result.data);
        }}
      >
        <div className={`${styles.form} ${styles.ownPasswordFields}`}>
          <PasswordField
            label={ar ? "كلمة المرور الحالية" : "Current password"}
            locale={ar ? "ar" : "en"}
            name="current"
            autoComplete="current-password"
            error={fieldText(problem, "current")}
          />
          <PasswordField
            label={ar ? "كلمة المرور الجديدة" : "New password"}
            locale={ar ? "ar" : "en"}
            name="new"
            autoComplete="new-password"
            error={fieldText(problem, "new")}
            hint={ar ? "8 أحرف على الأقل." : "At least 8 characters."}
          />
          <PasswordField
            label={ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}
            locale={ar ? "ar" : "en"}
            name="confirm"
            autoComplete="new-password"
            error={fieldText(problem, "confirm")}
          />
          {problem && !problem.fields && (
            <p className="error" role="alert">
              {problemText(problem, ar)}
            </p>
          )}
          <p className={styles.ownPasswordNote} id={sessionNoteId}>
            <ShieldCheck size={17} aria-hidden="true" />
            <span>
              {ar
                ? "ستظل مسجّلًا على هذا الجهاز، وسيتم تسجيل خروجك من الأجهزة الأخرى."
                : "You’ll stay signed in on this device. You’ll be signed out on other devices."}
            </span>
          </p>
        </div>
        <div className={styles.ownPasswordActions}>
          <button type="submit" className="button" disabled={busy}>
            {ar ? "حفظ كلمة المرور" : "Save password"}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            {ar ? "إلغاء" : "Cancel"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export { Popup as StaffPopup };
