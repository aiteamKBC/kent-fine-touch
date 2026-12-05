import { NextResponse, type NextRequest } from "next/server";
// Set root HTML language/direction on the server, including first visits without a locale cookie.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(
    "x-kent-locale",
    request.nextUrl.pathname.split("/")[1] === "en" ? "en" : "ar",
  );
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ["/ar/:path*", "/en/:path*"] };
