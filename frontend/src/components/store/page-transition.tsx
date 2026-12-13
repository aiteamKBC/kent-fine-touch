"use client";
import { ViewTransition } from "react";
import { usePathname } from "next/navigation";

// Soft fade between storefront pages. Keyed on the path, so moving to
// another page fades the old content out and the new one in, while
// refreshes and filter changes on the same page do not animate.
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition
      key={pathname}
      enter="page-in"
      exit="page-out"
      default="none"
    >
      <div className="page-transition">{children}</div>
    </ViewTransition>
  );
}

// Same product photo on the card and on its page, so the picture grows
// from the card into the product page.
export const productPhotoName = (id: string) => `product-photo-${id}`;
