import { NextResponse } from "next/server";
import { isRole, sameOrigin, signRole } from "@/lib/auth";
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development" || !sameOrigin(request))
    return NextResponse.json(
      { error: "Unavailable / غير متاح" },
      { status: 403 },
    );
  const { role } = await request.json().catch(() => ({}));
  // Only SUPER_ADMIN and ADMIN exist; the removed EDITOR role is rejected.
  if (!isRole(role))
    return NextResponse.json(
      { error: "Invalid role / دور غير صالح" },
      { status: 400 },
    );
  const response = NextResponse.json({ ok: true });
  response.cookies.set("kent-preview", signRole(role), {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: 28800,
  });
  return response;
}
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const r = NextResponse.json({ ok: true });
  r.cookies.delete("kent-preview");
  return r;
}
