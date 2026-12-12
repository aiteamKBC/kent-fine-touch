import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/auth";
import { backend, BackendError, setStaffCookie } from "@/lib/backend";
import { validInviteToken } from "@/lib/staff-invite";
export const dynamic = "force-dynamic";

// Accepting an invitation: creates the staff account and signs it in. The
// link itself is the proof (one use, checked by Django).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  if (!sameOrigin(request))
    return NextResponse.json(
      { error: "Forbidden / غير مسموح" },
      { status: 403 },
    );
  if (!validInviteToken(token))
    return NextResponse.json(
      { error: "Invalid link / رابط غير صالح", code: "invalid" },
      { status: 404 },
    );
  const body = await request.json().catch(() => ({}));
  try {
    const { data } = await backend<{
      staff: { id: number };
      session: string;
    }>(`staff/invite/${token}/accept`, {
      method: "POST",
      body: {
        firstName: body.firstName,
        lastName: body.lastName,
        password: body.password,
      },
    });
    const response = NextResponse.json({ ok: true }, { status: 201 });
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
