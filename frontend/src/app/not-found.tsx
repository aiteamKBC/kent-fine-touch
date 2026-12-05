import Link from "next/link";
export default function NotFound() {
  return (
    <main className="empty-state">
      <h1>الصفحة غير متاحة</h1>
      <p>Page not found</p>
      <Link className="button" href="/">
        العودة للمتجر · Back to store
      </Link>
    </main>
  );
}
