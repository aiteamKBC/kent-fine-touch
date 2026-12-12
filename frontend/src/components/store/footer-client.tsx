import type { Locale } from "@/lib/model";

const copy = {
  ar: {
    title: "تواصل معنا",
    body: "نسعد بالرد على استفساراتك عبر واتساب.",
  },
  en: {
    title: "Get in touch",
    body: "We are happy to answer your questions on WhatsApp.",
  },
} as const;

// Footer column for the channels that really reach the team. There is no
// newsletter: no mailing service is configured, so nothing collects emails.
export function FooterContact({
  locale,
  children,
}: {
  locale: Locale;
  children?: React.ReactNode;
}) {
  const c = copy[locale];
  return (
    <div className="footer-newsletter">
      <h3>{c.title}</h3>
      <p>{c.body}</p>
      {children && <div className="footer-socials">{children}</div>}
    </div>
  );
}
