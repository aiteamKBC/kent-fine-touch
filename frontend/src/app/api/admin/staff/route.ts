import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

const forbidden = () =>
  NextResponse.json({ error: "Unauthorized / غير مصرح" }, { status: 403 });

// Staff management: Super Admin only (checked here and in Django).
export async function GET() {
  const role = await staffAccess();
  if (!can(role, "staff:write")) return forbidden();
  return forward(() => backend("staff", { role }));
}

// A new invitation: { email, role, sections } (sections: an Admin's).
export async function POST(request: Request) {
  const role = await staffAccess();
  if (!can(role, "staff:write") || !sameOrigin(request)) return forbidden();
  const body = await request.json().catch(() => ({}));
  return forward(() =>
    backend("staff/invitations", {
      method: "POST",
      role,
      body: { email: body.email, role: body.role, sections: body.sections },
    }),
  );
}
