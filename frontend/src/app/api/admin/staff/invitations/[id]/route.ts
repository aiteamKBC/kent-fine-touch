import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

// Cancels a pending invitation: Super Admin only.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const role = await staffAccess();
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  if (
    !can(role, "staff:write") ||
    !sameOrigin(request) ||
    !/^\d{1,12}$/.test(id) ||
    body.action !== "revoke"
  )
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  return forward(() =>
    backend(`staff/invitations/${id}/revoke`, { method: "POST", role }),
  );
}
