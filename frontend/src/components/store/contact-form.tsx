"use client";
import { useState } from "react";
import { CircleCheck, MessageSquareText, Send } from "lucide-react";
import type { Locale } from "@/lib/model";
import { clearInvalid, localizedInvalid } from "@/lib/form-validation";

const countries = {
  ar: [
    "مصر",
    "السعودية",
    "الإمارات",
    "الكويت",
    "قطر",
    "البحرين",
    "عُمان",
    "الأردن",
    "دولة أخرى",
  ],
  en: [
    "Egypt",
    "Saudi Arabia",
    "UAE",
    "Kuwait",
    "Qatar",
    "Bahrain",
    "Oman",
    "Jordan",
    "Other",
  ],
};

// Contact us form: the message goes to Admin › Messages.
export function ContactForm({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const t = ar
    ? {
        heading: "أرسل لنا رسالة",
        intro:
          "يسعدنا مساعدتك في اختيار تفاصيل مكتبك. اكتب رسالتك وسنتواصل معك في أقرب وقت.",
        name: "الاسم",
        email: "البريد الإلكتروني",
        phone: "رقم الموبايل",
        country: "الدولة",
        message: "رسالتك",
        send: "إرسال",
        sending: "جارٍ الإرسال…",
        sent: "تم إرسال رسالتك بنجاح، وسنتواصل معك قريبًا.",
        another: "إرسال رسالة أخرى",
        invalid: "يرجى مراجعة الحقول المظللة.",
        tooMany: "أرسلت عدة رسائل خلال وقت قصير. حاول مرة أخرى بعد قليل.",
        failed: "تعذّر إرسال الرسالة. حاول مرة أخرى بعد قليل.",
      }
    : {
        heading: "Send us a message",
        intro:
          "We are glad to help you choose the details of your workspace. Write to us and we will get back to you soon.",
        name: "Name",
        email: "Email",
        phone: "Mobile number",
        country: "Country",
        message: "Your message",
        send: "Send",
        sending: "Sending…",
        sent: "Your message was sent. We will get back to you soon.",
        another: "Send another message",
        invalid: "Please check the highlighted fields.",
        tooMany:
          "You sent several messages in a short time. Please try again shortly.",
        failed: "Could not send the message. Please try again shortly.",
      };
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [wrong, setWrong] = useState<string[]>([]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    setState("sending");
    setError("");
    setWrong([]);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.ok) {
        form.reset();
        setState("sent");
        return;
      }
      const body = await response.json().catch(() => ({}));
      if (response.status === 400 && body.fields) {
        setWrong(Object.keys(body.fields));
        setError(t.invalid);
      } else setError(response.status === 429 ? t.tooMany : t.failed);
    } catch {
      setError(t.failed);
    }
    setState("idle");
  };

  if (state === "sent")
    return (
      <div className="contact-form contact-sent" role="status">
        <CircleCheck size={40} aria-hidden="true" />
        <p>{t.sent}</p>
        <button
          type="button"
          className="button secondary"
          onClick={() => setState("idle")}
        >
          {t.another}
        </button>
      </div>
    );
  const required = <span aria-hidden="true"> *</span>;
  const invalid = (key: string) => (wrong.includes(key) ? true : undefined);
  return (
    <form
      className="contact-form"
      onSubmit={submit}
      onInvalid={(e) => localizedInvalid(e, locale)}
      onInput={clearInvalid}
    >
      <div className="contact-form-wide contact-form-head">
        <span aria-hidden="true">
          <MessageSquareText size={22} />
        </span>
        <div>
          <h2>{t.heading}</h2>
          <p>{t.intro}</p>
        </div>
      </div>
      <label>
        <span>
          {t.name}
          {required}
        </span>
        <input
          name="name"
          autoComplete="name"
          required
          maxLength={80}
          aria-invalid={invalid("name")}
        />
      </label>
      <label>
        <span>
          {t.email}
          {required}
        </span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          dir="ltr"
          required
          maxLength={120}
          aria-invalid={invalid("email")}
        />
      </label>
      <label>
        <span>
          {t.phone}
          {required}
        </span>
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          dir="ltr"
          required
          pattern="\+?[0-9 ]{8,16}"
          aria-invalid={invalid("phone")}
        />
      </label>
      <label>
        <span>
          {t.country}
          {required}
        </span>
        <select name="country" required defaultValue={countries[locale][0]}>
          {countries[locale].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="contact-form-wide">
        <span>
          {t.message}
          {required}
        </span>
        <textarea
          name="message"
          rows={4}
          required
          maxLength={1500}
          aria-invalid={invalid("message")}
        />
      </label>
      {/* Left empty by people; bots that fill it are ignored. */}
      <input
        className="contact-trap"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />
      <div className="contact-form-wide contact-form-actions">
        <button type="submit" className="button" disabled={state === "sending"}>
          <Send size={17} aria-hidden="true" />
          {state === "sending" ? t.sending : t.send}
        </button>
        {error && (
          <p className="contact-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
