import { reviewFiles, reviewImageName } from "@/lib/media/review-files";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Public review screenshots. Names are content hashes, so they never change.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const missing = new Response("Not found", { status: 404 });
  if (!reviewImageName.test(name)) return missing;
  // Live site: the browser loads the screenshot straight from Supabase.
  const direct = reviewFiles().publicUrl(name);
  if (direct)
    return new Response(null, {
      status: 302,
      headers: { Location: direct, "Cache-Control": "public, max-age=86400" },
    });
  const bytes = await reviewFiles().get(name);
  if (!bytes) return missing;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
