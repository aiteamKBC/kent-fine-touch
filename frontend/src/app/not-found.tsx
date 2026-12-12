import Link from "next/link";
export default function NotFound() {
  return (
    <main className="empty-state">
      <h1>الصفحة غير متاحة</h1>
      <Link className="button" href="/ar">
        العودة للمتجر
      </Link>
    </main>
  );
}
