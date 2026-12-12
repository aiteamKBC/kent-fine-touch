import { NextResponse } from "next/server";
import { currentStaff, sameOrigin } from "@/lib/auth";
import { backend, BackendError, setStaffCookie } from "@/lib/backend";
export const dynamic = "force-dynamic";

// The signed-in staff member changes their own password. Django returns the
// new session key: this browser stays signed in, other sessions end.
export async function POST(request: Request) {
  const staff = await currentStaff();
  if (!staff || !sameOrigin(request))
    return NextResponse.json(
      { error: "Unauthorized / غير مصرح" },
      { status: 403 },
    );
  const body = await request.json().catch(() => ({}));
  try {
    const { data } = await backend<{ session: string }>("staff/me/password", {
      method: "POST",
      role: staff.role,
      body: { current: body.current, new: body.new },
    });
    const response = NextResponse.json({ ok: true });
    setStaffCookie(response, staff.id, data!.session);
    return response;
  } catch (e) {
    if (e instanceof BackendError)
      return NextResponse.json(e.body, { status: e.status });
    throw e;
  }
}
