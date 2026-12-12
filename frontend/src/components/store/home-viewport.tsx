"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function HomeViewport({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const page = root.current;
    const header = page?.closest(".storefront")?.querySelector(".site-header");
    const hero = page?.querySelector(".home-hero");
    const categories = page?.querySelector(
      'section[aria-labelledby="home-categories"]',
    );
    // Only size the opening composition when these sections are adjacent.
    if (
      !page ||
      !header ||
      !hero ||
      !categories ||
      page.firstElementChild !== hero ||
      hero.nextElementSibling?.firstElementChild !== categories
    )
      return;

    const measure = () => {
      const height =
        header.getBoundingClientRect().height +
        hero.getBoundingClientRect().height;
      page.style.setProperty("--home-intro-height", `${height}px`);
    };
    measure();
    // Includes wrapped mobile copy, font loading and changes in viewport width.
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(hero);
    return () => {
      observer.disconnect();
      page.style.removeProperty("--home-intro-height");
    };
  }, []);

  return (
    <div ref={root} className="home-page">
      {children}
    </div>
  );
}
