
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminSkeleton } from "./admin-skeleton";
import {
  Check,
  Copy,
  Mail,
  MailOpen,
  MessageCircle,
  Phone,
  Trash2,
} from "lucide-react";
import type { Locale } from "@/lib/model";
import styles from "./admin-messages.module.css";

type Message = {
  id: number;
  name: string;
  email: string;
  phone: string;
  country: string;
  message: string;
  read: boolean;
  createdAt: string;
};
type Payload = { messages: Message[]; unread: number };

// Unread Contact us messages for the sidebar badge, checked every 10
// seconds; `onNew` hears of each message that arrives after the page opened.
export function useUnreadMessages(
  enabled: boolean,
  refreshKey: number,
  onNew: (sender: string) => void,
) {
  const [unread, setUnread] = useState(0);
  const latest = useRef<number | null>(null);
  const heard = useRef(onNew);
  useEffect(() => {
    heard.current = onNew;
  });
  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    const poll = async () => {
      try {
        const response = await fetch("/api/admin/messages", {
          cache: "no-store",
          signal: abort.signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as Payload;
        if (abort.signal.aborted) return;
        setUnread(data.unread);
        const newest = data.messages[0];
        const top = newest?.id ?? 0;
        if (latest.current !== null && top > latest.current && newest)
          heard.current(newest.name);
        latest.current = Math.max(latest.current ?? 0, top);
      } catch {
        // Try again on the next poll.
      }
    };
    void poll();
    const timer = window.setInterval(poll, 10000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [enabled, refreshKey]);
  return enabled ? unread : 0;
}

// Copies a phone number or email; shows a tick for a moment after.
function CopyButton({
  value,
  label,
  done,
}: {
  value: string;
  label: string;
  done: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: nothing to do.
    }
  };
  return (
    <button
      type="button"
      className={styles.copy}
      onClick={() => void copy()}
      aria-label={copied ? done : label}
      title={copied ? done : label}
    >
      {copied ? (
        <Check size={14} aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
    </button>
  );
}

// An Egyptian mobile (01…) or an international number, for a wa.me link.
function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return /^01\d{9}$/.test(digits) ? `2${digits}` : digits;
}

export function AdminMessages({
  locale,
  refreshKey,
  onChange,
}: {
  locale: Locale;
  // Changes when a new message arrives: reload the list.
  refreshKey: number;
  onChange: () => void;
}) {
  const ar = locale === "ar";
  const t = ar
    ? {
        title: "الرسائل",
        lead: "الرسائل المرسلة من صفحة «تواصل معنا» في المتجر.",
        all: "الكل",
        unread: "غير مقروءة",
        new: "جديدة",
        empty: "لا توجد رسائل.",
        emptyUnread: "لا توجد رسائل غير مقروءة.",
        markRead: "تعليم كمقروءة",
        markUnread: "تعليم كغير مقروءة",
        whatsapp: "واتساب",
        call: "اتصال",
        email: "بريد",
        remove: "حذف",
        confirm: "حذف هذه الرسالة نهائيًا؟",
        failed: "تعذّر تحميل الرسائل. حاول مرة أخرى.",
        messageLabel: "رسالة العميل",
        copyPhone: "نسخ رقم الموبايل",
        copyEmail: "نسخ البريد الإلكتروني",
        copied: "تم النسخ",
      }
    : {
        title: "Messages",
        lead: "Messages sent from the store's Contact us page.",
        all: "All",
        unread: "Unread",
        new: "New",
        empty: "No messages.",
        emptyUnread: "No unread messages.",
        markRead: "Mark as read",
        markUnread: "Mark as unread",
        whatsapp: "WhatsApp",
        call: "Call",
        email: "Email",
        remove: "Delete",
        confirm: "Delete this message permanently?",
        failed: "Could not load messages. Please try again.",
        messageLabel: "Customer message",
        copyPhone: "Copy mobile number",
        copyEmail: "Copy email",
        copied: "Copied",
      };
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/messages", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error();
      setData(await response.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load, refreshKey]);

  const change = async (id: number, init: RequestInit) => {
    setBusy(id);
    try {
      const response = await fetch(`/api/admin/messages/${id}`, init);
      if (response.ok) {
        setData(await response.json());
        onChange();
      }
    } finally {
      setBusy(null);
    }
  };
  const setRead = (id: number, read: boolean) =>
    change(id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read }),
    });
  const remove = (id: number) => {
    if (window.confirm(t.confirm)) void change(id, { method: "DELETE" });
  };

  const shown = (data?.messages ?? []).filter((m) => !onlyUnread || !m.read);
  const date = new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <div className={`admin-content ${styles.page}`}>
      <header className={styles.head}>
        <h1>{t.title}</h1>
        <p className="muted small">{t.lead}</p>
      </header>
      <div className={styles.tabs} role="group" aria-label={t.title}>
        <button
          type="button"
          aria-pressed={!onlyUnread}
          onClick={() => setOnlyUnread(false)}
        >
          {t.all}
          <span>{data?.messages.length ?? 0}</span>
        </button>
        <button
          type="button"
          aria-pressed={onlyUnread}
          onClick={() => setOnlyUnread(true)}
        >
          {t.unread}
          <span>{data?.unread ?? 0}</span>
        </button>
      </div>
      {failed ? (
        <p className={styles.empty} role="alert">
          {t.failed}
        </p>
      ) : !data ? (
        <AdminSkeleton kind="rows" label={ar ? "جارٍ تحميل الرسائل…" : "Loading messages…"} />
      ) : shown.length === 0 ? (
        <p className={styles.empty}>
          <MailOpen size={30} aria-hidden="true" />
          {onlyUnread ? t.emptyUnread : t.empty}
        </p>
      ) : (
        <ul className={styles.list}>
          {shown.map((m) => (
            <li
              key={m.id}
              className={`${styles.card} ${m.read ? "" : styles.unread}`}
            >
              <div className={styles.top}>
                <span className={styles.avatar} aria-hidden="true">
                  {m.name.trim().charAt(0)}
                </span>
                <div className={styles.who}>
                  <strong>
                    {m.name}
                    {!m.read && <em className={styles.tag}>{t.new}</em>}
                  </strong>
                  <small>
                    {m.country} · {date.format(new Date(m.createdAt))}
                  </small>
                </div>
              </div>
              <div className={styles.contact}>
                <span>
                  <Phone size={14} aria-hidden="true" />
                  <bdi dir="ltr">{m.phone}</bdi>
                  <CopyButton
                    value={m.phone}
                    label={`${t.copyPhone}: ${m.name}`}
                    done={t.copied}
                  />
                </span>
                <span>
                  <Mail size={14} aria-hidden="true" />
                  <bdi dir="ltr">{m.email}</bdi>
                  <CopyButton
                    value={m.email}
                    label={`${t.copyEmail}: ${m.name}`}
                    done={t.copied}
                  />
                </span>
              </div>
              <div className={styles.text}>
                <span className={styles.textLabel}>{t.messageLabel}</span>
                <p>{m.message}</p>
              </div>
              <div className={styles.actions}>
                <a
                  className={styles.whatsapp}
                  href={`https://wa.me/${whatsappNumber(m.phone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  {t.whatsapp}
                </a>
                <a href={`tel:${m.phone.replace(/\s/g, "")}`}>
                  <Phone size={16} aria-hidden="true" />
                  {t.call}
                </a>
                <a href={`mailto:${m.email}`}>
                  <Mail size={16} aria-hidden="true" />
                  {t.email}
                </a>
                <span className={styles.spacer} />
                <button
                  type="button"
                  disabled={busy === m.id}
                  onClick={() => void setRead(m.id, !m.read)}
                >
                  {m.read ? (
                    <MailOpen size={16} aria-hidden="true" />
                  ) : (
                    <Check size={16} aria-hidden="true" />
                  )}
                  {m.read ? t.markUnread : t.markRead}
                </button>
                <button
                  type="button"
                  className={styles.danger}
                  disabled={busy === m.id}
                  onClick={() => remove(m.id)}
                  aria-label={`${t.remove}: ${m.name}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
