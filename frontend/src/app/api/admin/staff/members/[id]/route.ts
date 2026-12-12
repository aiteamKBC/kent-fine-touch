import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

const actions = ["role", "deactivate", "activate", "unlock", "password"];

// Changes a staff account: Super Admin only (checked here and in Django,
// which also refuses changes to one's own account and removing the last
// active Super Admin).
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
    !actions.includes(body.action)
  )
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  return forward(() =>
    backend(`staff/members/${id}`, {
      method: "POST",
      role,
      body: {
        action: body.action,
        ...(body.action === "role" && {
          role: body.role,
          sections: body.sections,
        }),
        ...(body.action === "password" && { password: body.password }),
      },
    }),
  );
}
