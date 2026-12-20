
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserPen,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./admin-account-menu.module.css";

type Props = {
  name: string;
  email: string;
  role: string;
  locale: "ar" | "en";
  onPassword: () => void;
  onProfile: () => void;
  onSignOut: () => void;
};

// The signed-in member in the top bar: one card that opens a menu with their
// details, "Edit profile", "Change password" and "Log out".
export function AdminAccountMenu({
  name,
  email,
  role,
  locale,
  onPassword,
  onProfile,
  onSignOut,
}: Props) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const ar = locale === "ar";
  const initial = name.trim().charAt(0).toUpperCase();
  // Points toward the end of the line: left in Arabic, right in English.
  const Next = ar ? ChevronLeft : ChevronRight;

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [
      ...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
        []),
    ];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(at + step + items.length) % items.length]?.focus();
  };

  const pick = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className={styles.wrap} ref={wrap} onKeyDown={onKey}>
      <button
        ref={trigger}
        type="button"
        className={`${styles.trigger} ${open ? styles.open : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${ar ? "قائمة الحساب" : "Account menu"}: ${name}`}
        onClick={() => setOpen((now) => !now)}
      >
        <span className="staff-avatar" aria-hidden="true">
          {initial}
        </span>
        <span className="staff-identity">
          <strong title={name}>
            <bdi>{name}</bdi>
          </strong>
          <span>{role}</span>
        </span>
        <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          className={styles.menu}
          role="menu"
          aria-label={ar ? "قائمة الحساب" : "Account menu"}
        >
          <div className={styles.head} aria-hidden="true">
            <span className={styles.headAvatar}>{initial}</span>
            <span className={styles.headText}>
              <strong>
                <bdi>{name}</bdi>
              </strong>
              {email && (
                <bdi className={styles.email} dir="ltr">
                  {email}
                </bdi>
              )}
              <span className={styles.role}>
                <ShieldCheck size={13} aria-hidden="true" />
                {role}
              </span>
            </span>
          </div>
          <div className={styles.list}>
            <button
              type="button"
              role="menuitem"
              className={styles.item}
              onClick={() => pick(onProfile)}
            >
              <span className={styles.tile}>
                <UserPen size={17} aria-hidden="true" />
              </span>
              <span className={styles.text}>
                <b>{ar ? "تعديل الملف الشخصي" : "Edit profile"}</b>
                <small aria-hidden="true">
                  {ar ? "غيّر اسمك وكلمة المرور" : "Change your name and password"}
                </small>
              </span>
              <Next className={styles.go} size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.item}
              onClick={() => pick(onPassword)}
            >
              <span className={styles.tile}>
                <KeyRound size={17} aria-hidden="true" />
              </span>
              <span className={styles.text}>
                <b>{ar ? "تغيير كلمة المرور" : "Change password"}</b>
                <small aria-hidden="true">
                  {ar ? "حدّث كلمة مرور حسابك" : "Update your account password"}
                </small>
              </span>
              <Next className={styles.go} size={16} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.foot}>
            <button
              type="button"
              role="menuitem"
              className={styles.signOut}
              onClick={() => pick(onSignOut)}
            >
              <LogOut size={17} aria-hidden="true" />
              {ar ? "تسجيل الخروج" : "Log out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
