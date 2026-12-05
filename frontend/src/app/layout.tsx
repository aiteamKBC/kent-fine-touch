import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import localFont from "next/font/local";
import "./globals.css";
const tajawalArabic = localFont({
  src: [
    { path: "./fonts/tajawal-arabic-400.woff2", weight: "400" },
    { path: "./fonts/tajawal-arabic-500.woff2", weight: "500" },
    { path: "./fonts/tajawal-arabic-700.woff2", weight: "700" },
  ],
  variable: "--font-tajawal-arabic",
  adjustFontFallback: false,
  display: "swap",
});
const tajawalLatin = localFont({
  src: [
    { path: "./fonts/tajawal-latin-400.woff2", weight: "400" },
    { path: "./fonts/tajawal-latin-500.woff2", weight: "500" },
    { path: "./fonts/tajawal-latin-700.woff2", weight: "700" },
  ],
  variable: "--font-tajawal-latin",
  adjustFontFallback: false,
  display: "swap",
});
export const metadata: Metadata = {
  title: {
    default: "Kent Fine Touch | لمسة تليق بمكتبك",
    template: "%s | Kent Fine Touch",
  },
  description: "أطقم مكتب وإكسسوارات وستاندات كريستال من كِنت فاين تاتش.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requested = (await headers()).get("x-kent-locale");
  const locale =
    (requested || (await cookies()).get("kent-locale")?.value) === "en"
      ? "en"
      : "ar";
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${tajawalArabic.variable} ${tajawalLatin.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
