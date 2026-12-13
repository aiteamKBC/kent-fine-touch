import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

// A new password set by staff for a customer who forgot theirs (checked
// here and in Django).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const role = await staffAccess();
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  if (
    !can(role, "customers:password") ||
    !sameOrigin(request) ||
    !/^[0-9a-f-]{36}$/.test(id)
  )
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  return forward(() =>
    backend(`customers/${id}/password`, {
      method: "POST",
      role,
      body: {
        password: typeof body.password === "string" ? body.password : "",
      },
    }),
  );
}
