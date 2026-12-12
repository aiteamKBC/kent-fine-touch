import { NextResponse } from "next/server";
import { currentStaff, sameOrigin } from "@/lib/auth";
import { setStaffCookie, staffSessionFromCookie } from "@/lib/backend";
export const dynamic = "force-dynamic";

// Keeps a staff member signed in while they use the dashboard: the 8 hours
// count from their last activity, not from sign-in. The session is checked
// with the backend first, so a changed password, a deactivated account or an
// expired cookie is never extended.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const session = await staffSessionFromCookie();
  const staff = session ? await currentStaff() : null;
  if (!session || !staff || staff.id !== session.id)
    return NextResponse.json({ renewed: false }, { status: 401 });
  const response = NextResponse.json({ renewed: true });
  setStaffCookie(response, session.id, session.session);
  return response;
}
