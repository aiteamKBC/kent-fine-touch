import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };
const denied = () =>
  NextResponse.json({ error: "Unauthorized / غير مصرح" }, { status: 403 });

export async function GET(_request: Request, { params }: Params) {
  const role = await staffAccess();
  const { number } = await params;
  if (!can(role, "orders:read") || !/^\d{1,9}$/.test(number)) return denied();
  return forward(() => backend(`orders/${number}`, { role }));
}

export async function POST(request: Request, { params }: Params) {
  const role = await staffAccess();
  const { number } = await params;
  if (!role || !sameOrigin(request) || !/^\d{1,9}$/.test(number))
    return denied();
  const body = await request.json().catch(() => null);
  if (body?.action === "delete" && can(role, "orders:delete"))
    return forward(() =>
      backend(`orders/${number}/delete`, {
        method: "POST",
        role,
        body: { confirm: body.confirm },
      }),
    );
  if (
    body?.action === "archive" &&
    typeof body.archive === "boolean" &&
    can(role, "orders:delete")
  )
    return forward(() =>
      backend(`orders/${number}/archive`, {
        method: "POST",
        role,
        body: { archive: body.archive },
      }),
    );
  if (body?.action === "status" && can(role, "orders:write"))
    return forward(() =>
      backend(`orders/${number}/status`, {
        method: "POST",
        role,
        body: { status: body.status, note: body.note, version: body.version },
      }),
    );
  if (body?.action === "paid" && can(role, "payments:write"))
    return forward(() =>
      backend(`orders/${number}/paid`, {
        method: "POST",
        role,
        body: { reference: body.reference, version: body.version },
      }),
    );
  return denied();
}
