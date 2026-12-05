import { NextResponse } from "next/server";
import { previewRole } from "@/lib/auth";
import { can } from "@/lib/permissions";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ operation: string }> },
) {
  const { operation } = await params;
  const required: Record<string, string> = {
    orders: "orders:read",
    customers: "customers:read",
    reports: "reports:read",
    payments: "payments:write",
    staff: "staff:write",
    technical: "technical:write",
    design: "design:write",
  };
  if (!required[operation] || !can(await previewRole(), required[operation]))
    return NextResponse.json(
      { error: "Forbidden / غير مصرح" },
      { status: 403 },
    );
  return NextResponse.json({
    preview: true,
    message:
      "Integration pending. No customer, order or payment data is connected. / التكامل غير متصل بعد.",
  });
}
