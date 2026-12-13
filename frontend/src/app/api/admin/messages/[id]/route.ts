import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function allowed(request: Request, { params }: Context) {
  const role = await staffAccess();
  const { id } = await params;
  if (!can(role, "customers:read") || !sameOrigin(request) || !/^\d+$/.test(id))
    return null;
  return { role, id };
}
const refused = () =>
  NextResponse.json({ error: "Unauthorized / غير مصرح" }, { status: 403 });

// Marks a message read or unread.
export async function PUT(request: Request, context: Context) {
  const ok = await allowed(request, context);
  if (!ok) return refused();
  const body = await request.json().catch(() => ({}));
  return forward(() =>
    backend(`messages/${ok.id}`, {
      method: "PUT",
      role: ok.role,
      body: { read: body.read === true },
    }),
  );
}

export async function DELETE(request: Request, context: Context) {
  const ok = await allowed(request, context);
  if (!ok) return refused();
  return forward(() =>
    backend(`messages/${ok.id}`, { method: "DELETE", role: ok.role }),
  );
}
