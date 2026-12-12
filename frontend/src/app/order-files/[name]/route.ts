import { staffAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { orderFiles } from "@/lib/media/order-files";
import { contentTypes } from "@/lib/media/storage";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Customer files attached to orders: staff with orders:read only.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const match = /^[a-f0-9]{64}\.(jpg|png|webp)$/.exec(name);
  const missing = new Response("Not found", { status: 404 });
  if (!match || !can(await staffAccess(), "orders:read")) return missing;
  const bytes = await orderFiles().get(name);
  if (!bytes) return missing;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": contentTypes[match[1]],
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
