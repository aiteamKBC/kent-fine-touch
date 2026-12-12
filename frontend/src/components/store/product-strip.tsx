"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Locale } from "@/lib/model";

// A calm, static product strip: it never moves on its own (no autoplay, no
// animation). Visitors page through it with the arrow buttons, or by swiping
// on touch screens.
export function ProductStrip({
  locale,
  label,
  children,
}: {
  locale: Locale;
  label: string;
  children: React.ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const rtl = locale === "ar";

  const update = () => {
    const el = track.current;
    if (!el) return;
    // scrollLeft is negative in RTL; its magnitude is the distance travelled.
    const travelled = Math.abs(el.scrollLeft);
    setAtStart(travelled < 4);
    setAtEnd(travelled + el.clientWidth >= el.scrollWidth - 4);
  };

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const page = (forward: boolean) => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // One product per click: a card's width plus the gap between cards.
    const card = el.firstElementChild as HTMLElement | null;
    const step = card
      ? card.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)
      : el.clientWidth;
    const distance = step * (forward ? 1 : -1) * (rtl ? -1 : 1);
    el.scrollBy({ left: distance, behavior: reduce ? "auto" : "smooth" });
  };

  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  const t =
    locale === "ar"
      ? { prev: "المنتجات السابقة", next: "المنتجات التالية" }
      : { prev: "Previous products", next: "Next products" };

  return (
    <div className="product-strip" role="region" aria-label={label}>
      <button
        type="button"
        className="strip-arrow prev"
        onClick={() => page(false)}
        disabled={atStart}
        aria-label={t.prev}
      >
        <Prev size={22} aria-hidden="true" />
      </button>
      <div className="strip-track" ref={track} onScroll={update}>
        {children}
      </div>
      <button
        type="button"
        className="strip-arrow next"
        onClick={() => page(true)}
        disabled={atEnd}
        aria-label={t.next}
      >
        <Next size={22} aria-hidden="true" />
      </button>
    </div>
  );
}
