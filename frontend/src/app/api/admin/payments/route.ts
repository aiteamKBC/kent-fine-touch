import { staffAccess } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";

export async function GET(request: Request) {
  const role = await staffAccess();
  if (!can(role, "payments:write"))
    return Response.json({ code: "forbidden" }, { status: 403 });
  const input = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const key of ["alerts", "q", "page"]) {
    const value = input.get(key);
    if (value) query.set(key, value);
  }
  return forward(() => backend(`payments?${query}`, { role }));
}
