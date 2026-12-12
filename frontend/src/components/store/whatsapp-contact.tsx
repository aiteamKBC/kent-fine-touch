import Image from "next/image";
import type { Locale } from "@/lib/model";
import styles from "./whatsapp-contact.module.css";

export function FloatingWhatsApp({
  locale,
  href,
}: {
  locale: Locale;
  href: string;
}) {
  return (
    <div className={styles.dock}>
      <a
        className={styles.button}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={
          locale === "ar" ? "تواصل معنا عبر واتساب" : "Contact us on WhatsApp"
        }
      >
        <Image
          src="/brand/whatsapp-glyph.svg"
          width={26}
          height={26}
          alt=""
          unoptimized
        />
      </a>
    </div>
  );
}
