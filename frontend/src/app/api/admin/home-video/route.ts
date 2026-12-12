import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
import {
  maxVideoBytes,
  removeVideo,
  storeVideoStream,
  VideoFileError,
  videoName,
} from "@/lib/media/home-videos";

export const runtime = "nodejs";
const forbidden = () =>
  NextResponse.json({ error: "Forbidden" }, { status: 403 });

async function allowed(request?: Request) {
  const role = await staffAccess();
  if (!can(role, "design:write")) return null;
  if (request && !sameOrigin(request)) return null;
  return role;
}

// After the backend answers, deletes a replaced or removed file.
async function finish(response: NextResponse) {
  if (response.ok) {
    const data = await response.clone().json();
    if (
      typeof data?.removedVideo === "string" &&
      videoName.test(data.removedVideo)
    )
      await removeVideo(data.removedVideo);
  }
  return response;
}

export async function GET() {
  const role = await allowed();
  if (!role) return forbidden();
  return forward(() => backend("home-video", { role }));
}

// The raw video as the request body (streamed to disk); the heading comes in
// the X-Video-Title header, URI-encoded.
export async function POST(request: Request) {
  const role = await allowed(request);
  if (!role) return forbidden();
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxVideoBytes)
    return NextResponse.json({ error: "size" }, { status: 400 });
  if (!request.body)
    return NextResponse.json({ error: "video" }, { status: 400 });
  let video: string;
  try {
    video = await storeVideoStream(request.body);
  } catch (e) {
    if (e instanceof VideoFileError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
  let title = "";
  try {
    title = decodeURIComponent(request.headers.get("x-video-title") ?? "");
  } catch {}
  return finish(
    await forward(() =>
      backend("home-video", {
        method: "PUT",
        role,
        body: { video, title: title.slice(0, 120), enabled: true },
      }),
    ),
  );
}

export async function PUT(request: Request) {
  const role = await allowed(request);
  if (!role) return forbidden();
  const body = await request.json().catch(() => null);
  const { title, eyebrow, subtitle, enabled } = (body ?? {}) as {
    title?: unknown;
    eyebrow?: unknown;
    subtitle?: unknown;
    enabled?: unknown;
  };
  return forward(() =>
    backend("home-video", {
      method: "PUT",
      role,
      body: {
        ...(title !== undefined && { title }),
        ...(eyebrow !== undefined && { eyebrow }),
        ...(subtitle !== undefined && { subtitle }),
        ...(enabled !== undefined && { enabled }),
      },
    }),
  );
}

export async function DELETE(request: Request) {
  const role = await allowed(request);
  if (!role) return forbidden();
  return finish(
    await forward(() => backend("home-video", { method: "DELETE", role })),
  );
}
