import {
  readVideo,
  videoName,
  videoPublicUrl,
  videoSize,
  videoTypes,
} from "@/lib/media/home-videos";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const chunk = 2 * 1024 * 1024;

// Public home page video with byte ranges, so browsers can stream and seek.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const match = videoName.exec(name);
  const missing = new Response("Not found", { status: 404 });
  if (!match) return missing;
  // Live site: the player streams straight from Supabase (which serves byte
  // ranges itself).
  const direct = videoPublicUrl(name);
  if (direct)
    return new Response(null, {
      status: 302,
      headers: { Location: direct, "Cache-Control": "public, max-age=86400" },
    });
  const size = await videoSize(name);
  if (size === null) return missing;
  const headers = {
    "Content-Type": videoTypes[match[1] as keyof typeof videoTypes],
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range) {
    const end = Math.min(size, chunk) - 1;
    if (end === size - 1)
      return new Response(new Uint8Array(await readVideo(name, 0, end)), {
        headers: { ...headers, "Content-Length": String(size) },
      });
  }
  let start = range?.[1] ? Number(range[1]) : 0;
  let end = range?.[2] ? Number(range[2]) : start + chunk - 1;
  if (range && !range[1] && range[2]) {
    start = Math.max(0, size - Number(range[2]));
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  if (start >= size || start > end)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${size}` },
    });
  const bytes = await readVideo(name, start, end);
  return new Response(new Uint8Array(bytes), {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(bytes.length),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    },
  });
}
