import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/auth";
import { backend, BackendError, setStaffCookie } from "@/lib/backend";
export const dynamic = "force-dynamic";

// Staff sign-in for the store administration. The password goes to the
// backend only; the browser receives an HttpOnly signed session cookie.
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return NextResponse.json(
      { error: "Forbidden / غير مسموح" },
      { status: 403 },
    );
  const body = await request.json().catch(() => ({}));
  try {
    const { data } = await backend<{
      staff: { id: number; role: string };
      session: string;
    }>("staff/login", {
      method: "POST",
      body: { username: body.username, password: body.password },
    });
    const response = NextResponse.json({ ok: true });
    setStaffCookie(response, data!.staff.id, data!.session);
    // A real account replaces any development preview session.
    response.cookies.delete("kent-preview");
    return response;
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json(e.body, { status: e.status });
    throw e;
  }
}
