import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/auth";
import { staffCookie } from "@/lib/backend";
export const dynamic = "force-dynamic";

// Ends the staff session (and any development preview session).
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(staffCookie);
  response.cookies.delete("kent-preview");
  return response;
}
