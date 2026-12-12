import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const role = await staffAccess();
  const { id } = await params;
  if (!can(role, "design:write") || !sameOrigin(request) || !/^\d+$/.test(id))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null);
  return forward(() =>
    backend(`reviews/${id}/move`, { method: "POST", role, body }),
  );
}
