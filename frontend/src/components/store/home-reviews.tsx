"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import type { Locale } from "@/lib/model";
import styles from "./home-reviews.module.css";

export type StoreReview = {
  id: number;
  image: string;
  customerName: string;
  productName: string;
};

const copy = {
  ar: {
    eyebrow: "آراء حقيقية",
    title: "آراء عملائنا",
    body: "ما قاله عملاؤنا بعد استلام طلباتهم.",
    customer: "عميل كنت",
    open: "تكبير رأي",
    close: "إغلاق",
    previous: "الآراء السابقة",
    next: "الآراء التالية",
    viewerPrevious: "الرأي السابق",
    viewerNext: "الرأي التالي",
  },
  en: {
    eyebrow: "Genuine reviews",
    title: "What our customers say",
    body: "What customers told us after receiving their orders.",
    customer: "Kent customer",
    open: "Enlarge review",
    close: "Close",
    previous: "Previous reviews",
    next: "More reviews",
    viewerPrevious: "Previous review",
    viewerNext: "Next review",
  },
};

// Screenshots of genuine customer reviews, uploaded by staff. A scrolling row
// of cards; any card opens the full screenshot.
export function HomeReviews({
  locale,
  reviews,
}: {
  locale: Locale;
  reviews: StoreReview[];
}) {
  const t = copy[locale];
  const ar = locale === "ar";
  const track = useRef<HTMLUListElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [ends, setEnds] = useState({ start: true, end: false });

  useEffect(() => {
    const box = viewer.current;
    if (!box) return;
    if (open !== null && !box.open) box.showModal();
    if (open === null && box.open) box.close();
  }, [open]);

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const update = () => {
      const scrolled = Math.abs(row.scrollLeft);
      setEnds({
        start: scrolled < 4,
        end: scrolled + row.clientWidth >= row.scrollWidth - 4,
      });
    };
    update();
    row.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      row.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  // Forward is leftwards in Arabic.
  const scroll = (forward: boolean) => {
    const row = track.current;
    if (!row) return;
    const step = row.clientWidth * 0.9 * (forward ? 1 : -1) * (ar ? -1 : 1);
    row.scrollBy({ left: step, behavior: "smooth" });
  };

  const Back = ar ? ChevronRight : ChevronLeft;
  const Forward = ar ? ChevronLeft : ChevronRight;
  const current = open === null ? null : reviews[open];
  const move = (delta: number) =>
    setOpen((i) =>
      i === null ? i : (i + delta + reviews.length) % reviews.length,
    );

  return (
    <section
      id="reviews"
      className={`home-section container ${styles.section}`}
      aria-labelledby="home-reviews"
    >
      <div className={styles.heading}>
        <span>{t.eyebrow}</span>
        <h2 id="home-reviews">{t.title}</h2>
        <p>{t.body}</p>
      </div>
      <div
        className={`${styles.row} ${ends.start && ends.end ? styles.still : ""}`}
      >
        <button
          type="button"
          className={styles.arrow}
          aria-label={t.previous}
          disabled={ends.start}
          onClick={() => scroll(false)}
        >
          <Back size={20} aria-hidden="true" />
        </button>
        <ul className={styles.track} ref={track}>
          {reviews.map((review, index) => (
            <li key={review.id}>
              <button
                type="button"
                className={styles.card}
                aria-label={`${t.open}: ${review.customerName || t.customer}`}
                onClick={() => setOpen(index)}
              >
                <span className={styles.shot}>
                  {}
                  <img src={review.image} alt="" loading="lazy" />
                  <span className={styles.zoom} aria-hidden="true">
                    <Maximize2 size={13} />
                  </span>
                </span>
                <span className={styles.meta}>
                  <strong>{review.customerName || t.customer}</strong>
                  {review.productName && <small>{review.productName}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={styles.arrow}
          aria-label={t.next}
          disabled={ends.end}
          onClick={() => scroll(true)}
        >
          <Forward size={20} aria-hidden="true" />
        </button>
      </div>
      <dialog
        ref={viewer}
        className={styles.viewer}
        aria-label={current?.customerName || t.customer}
        onCancel={(e) => {
          e.preventDefault();
          setOpen(null);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(ar ? 1 : -1);
          if (e.key === "ArrowRight") move(ar ? -1 : 1);
        }}
      >
        {current && (
          <figure>
            {}
            <img
              src={current.image}
              alt={`${t.title}: ${current.customerName || t.customer}`}
            />
            <figcaption>
              <span className={styles.caption}>
                <strong>{current.customerName || t.customer}</strong>
                {current.productName && <span>{current.productName}</span>}
              </span>
              <button
                type="button"
                className={styles.viewerClose}
                aria-label={t.close}
                onClick={() => setOpen(null)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </figcaption>
            {reviews.length > 1 && (
              <div className={styles.viewerNav}>
                <button
                  type="button"
                  aria-label={t.viewerPrevious}
                  onClick={() => move(-1)}
                >
                  <Back size={20} aria-hidden="true" />
                </button>
                <span>
                  {(open ?? 0) + 1} / {reviews.length}
                </span>
                <button
                  type="button"
                  aria-label={t.viewerNext}
                  onClick={() => move(1)}
                >
                  <Forward size={20} aria-hidden="true" />
                </button>
              </div>
            )}
          </figure>
        )}
      </dialog>
    </section>
  );
}
