import { staffAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { publicUploadReferenced } from "@/lib/data";
import { contentTypes, mediaStorage } from "@/lib/media/storage";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });

// Serves staff-uploaded product media.
// - Only server-generated names are accepted (no paths, no other files).
// - Anyone may load an image used by a visible (Active) product.
// - Images of Hidden products, and uploads not yet saved to a product, are
//   visible to signed-in staff only.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const match = /^[a-f0-9]{64}\.(jpg|png|webp)$/.exec(name);
  if (!match) return notFound();
  const url = `/uploads/${name}`;
  const isPublic = await publicUploadReferenced(url);
  if (!isPublic && !can(await staffAccess(), "products:read"))
    return notFound();
  // Live site: the browser loads the file straight from Supabase Storage.
  const direct = mediaStorage().publicUrl(name);
  if (direct)
    return new Response(null, {
      status: 302,
      headers: {
        Location: direct,
        "Cache-Control": isPublic
          ? "public, max-age=86400"
          : "private, no-store",
      },
    });
  const bytes = await mediaStorage().get(name);
  if (!bytes) return notFound();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": contentTypes[match[1]],
      "Content-Length": String(bytes.length),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      // Names are content hashes, so a public file never changes.
      "Cache-Control": isPublic
        ? "public, max-age=31536000, immutable"
        : "private, no-store",
    },
  });
}
