import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
import { reviewFiles, reviewImageName } from "@/lib/media/review-files";

export const runtime = "nodejs";
const forbidden = () =>
  NextResponse.json({ error: "Forbidden" }, { status: 403 });
type Params = { params: Promise<{ id: string }> };

async function allowed(request: Request) {
  const role = await staffAccess();
  return can(role, "design:write") && sameOrigin(request) ? role : null;
}

export async function PUT(request: Request, { params }: Params) {
  const role = await allowed(request);
  const { id } = await params;
  if (!role || !/^\d+$/.test(id)) return forbidden();
  const body = await request.json().catch(() => null);
  return forward(() => backend(`reviews/${id}`, { method: "PUT", role, body }));
}

// Deletes the review, then its file once no other review uses it.
export async function DELETE(request: Request, { params }: Params) {
  const role = await allowed(request);
  const { id } = await params;
  if (!role || !/^\d+$/.test(id)) return forbidden();
  const response = await forward(() =>
    backend<{ removedImage?: string | null }>(`reviews/${id}`, {
      method: "DELETE",
      role,
    }),
  );
  if (response.ok) {
    const data = await response.clone().json();
    if (data?.removedImage && reviewImageName.test(data.removedImage))
      await reviewFiles().remove(data.removedImage);
  }
  return response;
}
