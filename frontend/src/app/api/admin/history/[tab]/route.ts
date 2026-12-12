import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/auth";
import { backend, BackendError } from "@/lib/backend";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

const tabs = ["transactions", "customers", "products"] as const;
type Tab = (typeof tabs)[number];
const passthrough = ["from", "to", "q", "sort", "category", "sold", "page"];

type Row = Record<string, unknown>;
const title = (r: Row) => (r.title as { ar: string }).ar;
// Columns of the Excel (CSV) export for each tab, in Arabic.
const columns: Record<Tab, [string, (r: Row) => unknown][]> = {
  transactions: [
    ["التاريخ", (r) => String(r.placedAt).slice(0, 10)],
    ["رقم الطلب", (r) => r.order],
    ["العميل", (r) => r.customer],
    ["الموبايل", (r) => r.phone],
    ["المنتج", title],
    ["الخيارات", (r) => (r.options as string[]).join(" / ")],
    ["الكمية", (r) => r.quantity],
    ["سعر القطعة", (r) => r.unitPrice],
    ["رسوم التخصيص", (r) => r.customizationCharge],
    ["الإجمالي", (r) => r.lineTotal],
    ["الحالة", (r) => r.status],
    ["محتسب", (r) => (r.counted ? "نعم" : "لا")],
  ],
  customers: [
    ["العميل", (r) => r.name],
    ["البريد", (r) => r.email],
    ["الموبايل", (r) => r.phone],
    ["الطلبات", (r) => r.orders],
    ["القطع", (r) => r.units],
    ["إجمالي المشتريات", (r) => r.spent],
    ["أول طلب", (r) => String(r.firstOrderAt ?? "").slice(0, 10)],
    ["آخر طلب", (r) => String(r.lastOrderAt ?? "").slice(0, 10)],
    ["نشط", (r) => (r.active ? "نعم" : "لا")],
    [
      "المنتجات",
      (r) =>
        (r.products as { title: { ar: string }; units: number }[])
          .map((p) => `${p.title.ar} × ${p.units}`)
          .join(" | "),
    ],
  ],
  products: [
    ["المنتج", title],
    ["الفئة", (r) => r.category],
    ["الحالة", (r) => r.status],
    ["القطع المباعة", (r) => r.units],
    ["الطلبات", (r) => r.orders],
    ["العملاء", (r) => r.customers],
    ["الإيراد", (r) => r.revenue],
    ["آخر بيع", (r) => String(r.lastSoldAt ?? "").slice(0, 10)],
    ["المخزون", (r) => r.stock ?? "غير متتبع"],
    ["يكفي (يوم)", (r) => r.stockCoverDays ?? ""],
  ],
};
const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  // Quote everything; neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

// Sales history for staff with reports:read (customers also need
// customers:read). `?format=csv` downloads every row as an Excel-ready CSV.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ tab: string }> },
) {
  const { tab } = await params;
  const role = await staffAccess();
  if (
    !(tabs as readonly string[]).includes(tab) ||
    !can(role, "reports:read") ||
    (tab === "customers" && !can(role, "customers:read"))
  )
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  const url = new URL(request.url);
  const query = new URLSearchParams();
  for (const key of passthrough) {
    const value = url.searchParams.get(key);
    if (value) query.set(key, value.slice(0, 100));
  }
  const csv = url.searchParams.get("format") === "csv";
  if (csv) query.set("all", "1");
  try {
    const { data } = await backend<{ rows: Row[] }>(`history/${tab}?${query}`, {
      role,
    });
    if (!csv)
      return NextResponse.json(data, {
        headers: { "Cache-Control": "no-store" },
      });
    const spec = columns[tab as Tab];
    const lines = [
      spec.map(([name]) => cell(name)).join(","),
      ...data!.rows.map((r) => spec.map(([, get]) => cell(get(r))).join(",")),
    ];
    const name = `kent-history-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    // UTF-8 BOM so Excel shows Arabic correctly.
    return new NextResponse(`﻿${lines.join("\r\n")}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
