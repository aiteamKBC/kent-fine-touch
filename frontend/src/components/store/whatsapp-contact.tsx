"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/model";
import styles from "./whatsapp-contact.module.css";

// While the customer scrolls the button steps aside, so it never sits on
// top of what they are reading, and comes back once they stop.
function useScrolling() {
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      setScrolling(true);
      clearTimeout(timer);
      timer = setTimeout(() => setScrolling(false), 700);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);
  return scrolling;
}

export function FloatingWhatsApp({
  locale,
  href,
}: {
  locale: Locale;
  href: string;
}) {
  const scrolling = useScrolling();
  return (
    <div className={styles.dock}>
      <a
        className={`${styles.button}${scrolling ? ` ${styles.away}` : ""}`}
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
