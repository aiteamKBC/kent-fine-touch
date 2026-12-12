import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const role = await staffAccess();
  if (!can(role, "customers:read"))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 100);
  return forward(() =>
    backend(`customers${q ? `?${new URLSearchParams({ q })}` : ""}`, { role }),
  );
}
