import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";

const forbidden = () =>
  NextResponse.json({ error: "Forbidden" }, { status: 403 });
const endpoint = "customer-service/settings";

export async function GET() {
  const role = await staffAccess();
  if (!can(role, "design:write")) return forbidden();
  return forward(() => backend(endpoint, { role }));
}

export async function PUT(request: Request) {
  const role = await staffAccess();
  if (!can(role, "design:write") || !sameOrigin(request)) return forbidden();
  const body = await request.json().catch(() => null);
  return forward(() => backend(endpoint, { method: "PUT", role, body }));
}
