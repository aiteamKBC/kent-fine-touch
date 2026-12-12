import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

// Pending-order count for the admin's new-order alert.
export async function GET() {
  const role = await staffAccess();
  if (!can(role, "orders:read"))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  return forward(() => backend("orders/summary", { role }));
}
