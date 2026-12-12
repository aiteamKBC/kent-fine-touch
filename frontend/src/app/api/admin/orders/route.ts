import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const role = await staffAccess();
  if (!can(role, "orders:read"))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  const query = new URL(request.url).searchParams;
  const params = new URLSearchParams();
  for (const key of ["status", "q", "page", "archived"]) {
    const value = query.get(key);
    if (value) params.set(key, value.slice(0, 100));
  }
  return forward(() => backend(`orders?${params}`, { role }));
}
