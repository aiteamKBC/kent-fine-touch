import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

// Contact us messages for staff who can see customers.
export async function GET() {
  const role = await staffAccess();
  if (!can(role, "customers:read"))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  return forward(() => backend("messages", { role }));
}
