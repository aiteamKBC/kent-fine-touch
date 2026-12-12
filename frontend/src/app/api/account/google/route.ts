import { NextResponse } from "next/server";
import { backend } from "@/lib/backend";
export const dynamic = "force-dynamic";

// Whether the Google button should be shown at all.
export async function GET() {
  const configured = await backend<{ configured: boolean }>("customers/google")
    .then(({ data }) => Boolean(data?.configured))
    .catch(() => false);
  return NextResponse.json(
    { configured },
    { headers: { "Cache-Control": "no-store" } },
  );
}
