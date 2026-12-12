import { NextResponse, type NextRequest } from "next/server";

// Keep existing product, catalog and account links usable after retiring English.
export function proxy(request: NextRequest) {
  const destination = request.nextUrl.clone();
  destination.pathname = `/ar${destination.pathname.slice("/en".length)}`;
  return NextResponse.redirect(destination, 308);
}

export const config = { matcher: "/en/:path*" };
