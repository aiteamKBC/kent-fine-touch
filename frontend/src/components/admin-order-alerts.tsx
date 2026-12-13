"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Bell,
  CreditCard,
  Mail,
  Monitor,
  ShoppingBag,
  Volume2,
  X,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import styles from "./admin-order-alerts.module.css";

// New-order alerts beyond the badge: a short chime and a system notification
// when the dashboard is in the background. Both are this browser's choice,
// kept on this device.

const SOUND_KEY = "kft-order-sound";
const NOTIFY_KEY = "kft-order-notify";
const CHANGED = "kft-order-alerts-changed";
const changed = () => window.dispatchEvent(new Event(CHANGED));
const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
};

const readSound = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
};
export function soundEnabled() {
  return readSound();
}
// The staff member's own on/off for system notifications. The browser's
// permission is asked once; after that this switch turns them on and off.
const readNotify = () => {
  try {
    return localStorage.getItem(NOTIFY_KEY) !== "off";
  } catch {
    return true;
  }
};

type Permission = NotificationPermission | "unsupported";
const readPermission = (): Permission =>
  typeof Notification === "undefined" ? "unsupported" : Notification.permission;

export function useAlertPreferences() {
  const sound = useSyncExternalStore(subscribe, readSound, () => true);
  const permission = useSyncExternalStore<Permission>(
    subscribe,
    readPermission,
    () => "default",
  );
  const notifyChoice = useSyncExternalStore(subscribe, readNotify, () => true);
  return {
    sound,
    permission,
    notify: permission === "granted" && notifyChoice,
    setSound(on: boolean) {
      try {
        localStorage.setItem(SOUND_KEY, on ? "on" : "off");
      } catch {}
      changed();
      if (on) playChime();
    },
    async setNotify(on: boolean) {
      if (on && readPermission() === "default")
        await Notification.requestPermission();
      try {
        localStorage.setItem(NOTIFY_KEY, on ? "on" : "off");
      } catch {}
      changed();
    },
  };
}

// Two soft notes from the Web Audio API: no audio file to load. Browsers
// keep audio silent until the page has been clicked once; the first click
// anywhere in the dashboard unlocks it.
let audio: AudioContext | null = null;
function context() {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  return audio;
}
export function unlockChime() {
  context();
}
export function playChime() {
  const ctx = context();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const [frequency, delay] of [
    [880, 0],
    [1318.5, 0.17],
  ]) {
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.type = "sine";
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.16, now + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.6);
    tone.connect(gain).connect(ctx.destination);
    tone.start(now + delay);
    tone.stop(now + delay + 0.65);
  }
}

// A system notification, only while the dashboard is not in front of the
// staff member (otherwise the in-page message is enough).
export function systemNotification(
  number: number,
  locale: Locale,
  onOpen: () => void,
) {
  notifySystem(
    locale === "ar" ? `طلب جديد #${number}` : `New order #${number}`,
    locale === "ar"
      ? "Kent Fine Touch · اضغط لفتح الطلب"
      : "Kent Fine Touch · Click to open the order",
    `kft-order-${number}`,
    onOpen,
  );
}

// Same rules for any alert (a new order, a Contact us message).
export function notifySystem(
  title: string,
  body: string,
  tag: string,
  onOpen: () => void,
) {
  if (readPermission() !== "granted" || !readNotify()) return;
  if (document.visibilityState === "visible" && document.hasFocus()) return;
  const note = new Notification(title, {
    body,
    icon: "/brand/logo-dark.png",
    tag,
  });
  note.onclick = () => {
    window.focus();
    onOpen();
    note.close();
  };
}

const copy = {
  ar: {
    button: "تنبيهات الطلبات",
    intro: "تصلك عند وصول طلب جديد.",
    sound: "صوت التنبيه",
    soundHint: "رنّة قصيرة مع كل طلب جديد.",
    test: "تجربة الصوت",
    system: "إشعارات المتصفح",
    systemHint:
      "تظهر لك حتى لو كانت اللوحة في الخلفية أو كنت تعمل على برنامج آخر.",
    denied: "الإشعارات محظورة في هذا المتصفح. اسمح بها من إعدادات الموقع.",
    unsupported: "هذا المتصفح لا يدعم الإشعارات.",
  },
  en: {
    button: "Order alerts",
    intro: "They reach you when a new order arrives.",
    sound: "Alert sound",
    soundHint: "A short chime with every new order.",
    test: "Play the sound",
    system: "Browser notifications",
    systemHint:
      "They appear even when the dashboard is in the background or you are using another program.",
    denied:
      "Notifications are blocked in this browser. Allow them in the site settings.",
    unsupported: "This browser does not support notifications.",
  },
};

export function OrderAlertsButton({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const { sound, permission, notify, setSound, setNotify } =
    useAlertPreferences();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const active = sound || notify;
  const blocked = permission === "denied" || permission === "unsupported";
  return (
    <div className={styles.wrap} ref={box}>
      <button
        type="button"
        className={`${styles.bell} ${open ? styles.open : ""}`}
        aria-label={t.button}
        title={t.button}
        aria-expanded={open}
        aria-controls="order-alerts-panel"
        onClick={() => setOpen(!open)}
      >
        <Bell size={18} strokeWidth={1.8} aria-hidden="true" />
        {active && <span className={styles.on} aria-hidden="true" />}
      </button>
      {open && (
        <div
          id="order-alerts-panel"
          className={styles.panel}
          role="dialog"
          aria-label={t.button}
        >
          <strong className={styles.title}>{t.button}</strong>
          <p className={styles.intro}>{t.intro}</p>
          <div className={styles.row}>
            <span className={styles.icon} aria-hidden="true">
              <Volume2 size={16} />
            </span>
            <div>
              <strong id="order-sound-label">{t.sound}</strong>
              <span>{t.soundHint}</span>
              <button type="button" className={styles.link} onClick={playChime}>
                {t.test}
              </button>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sound}
              aria-labelledby="order-sound-label"
              className={styles.switch}
              onClick={() => setSound(!sound)}
            />
          </div>
          <div className={styles.row}>
            <span className={styles.icon} aria-hidden="true">
              <Monitor size={16} />
            </span>
            <div>
              <strong id="order-notify-label">{t.system}</strong>
              <span>
                {permission === "denied"
                  ? t.denied
                  : permission === "unsupported"
                    ? t.unsupported
                    : t.systemHint}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notify}
              aria-labelledby="order-notify-label"
              className={styles.switch}
              disabled={blocked}
              onClick={() => setNotify(!notify)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function NewOrderToast({
  locale,
  number,
  payment,
  message,
  raised,
  onOpen,
  onClose,
}: {
  locale: Locale;
  number: number;
  payment?: "paid" | "review";
  // A Contact us message instead of an order: the sender's name.
  message?: string;
  // Another message is showing in the same corner: sit above it.
  raised: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const ar = locale === "ar";
  return (
    <div
      className={`${styles.toast} ${raised ? styles.raised : ""}`}
      role="status"
    >
      <span className={styles.toastIcon} aria-hidden="true">
        {message !== undefined ? (
          <Mail size={20} />
        ) : payment ? (
          <CreditCard size={20} />
        ) : (
          <ShoppingBag size={20} />
        )}
      </span>
      <div>
        <strong>
          {message !== undefined
            ? ar
              ? "رسالة جديدة"
              : "New message"
            : payment === "review"
              ? ar
                ? `دفعة تحتاج مراجعة للطلب #${number}`
                : `Payment needs review for order #${number}`
              : payment
                ? ar
                  ? `تم دفع الطلب #${number}`
                  : `Order #${number} was paid`
                : ar
                  ? `طلب جديد #${number}`
                  : `New order #${number}`}
        </strong>
        <span>
          {message !== undefined
            ? ar
              ? `من ${message}`
              : `From ${message}`
            : payment
              ? "Paymob"
              : ar
                ? "وصل الآن"
                : "Just arrived"}
        </span>
      </div>
      <button type="button" className={styles.toastOpen} onClick={onOpen}>
        {message !== undefined
          ? ar
            ? "فتح الرسائل"
            : "Open messages"
          : ar
            ? "فتح الطلب"
            : "Open order"}
      </button>
      <button
        type="button"
        className={styles.toastClose}
        aria-label={ar ? "إغلاق" : "Close"}
        onClick={onClose}
      >
        <X size={15} />
      </button>
    </div>
  );
}
