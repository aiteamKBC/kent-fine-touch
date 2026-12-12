import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { forward } from "@/lib/customer-session";
import { can } from "@/lib/permissions";
import {
  maxReviewBytes,
  ReviewFileError,
  storeReviewImage,
} from "@/lib/media/review-files";

export const runtime = "nodejs";
const forbidden = () =>
  NextResponse.json({ error: "Forbidden" }, { status: 403 });

export async function GET() {
  const role = await staffAccess();
  if (!can(role, "design:write")) return forbidden();
  return forward(() => backend("reviews", { role }));
}

// Multipart upload: the screenshot plus optional customer and product names.
export async function POST(request: Request) {
  const role = await staffAccess();
  if (!can(role, "design:write") || !sameOrigin(request)) return forbidden();
  const form = await request.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File))
    return NextResponse.json({ error: "image" }, { status: 400 });
  if (file.size > maxReviewBytes)
    return NextResponse.json({ error: "size" }, { status: 400 });
  let image: string;
  try {
    image = await storeReviewImage(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    if (e instanceof ReviewFileError)
      return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
  const text = (key: string) => String(form?.get(key) ?? "").slice(0, 150);
  return forward(
    () =>
      backend("reviews", {
        method: "POST",
        role,
        body: {
          image,
          customerName: text("customerName"),
          productName: text("productName"),
        },
      }),
    201,
  );
}

export async function PUT(request: Request) {
  const role = await staffAccess();
  if (!can(role, "design:write") || !sameOrigin(request)) return forbidden();
  const body = await request.json().catch(() => null);
  return forward(() =>
    backend("reviews/settings", { method: "PUT", role, body }),
  );
}
