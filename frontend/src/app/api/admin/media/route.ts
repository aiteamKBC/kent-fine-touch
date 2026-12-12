import { NextResponse } from "next/server";
import { staffAccess, sameOrigin } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { maxUploadBytes } from "@/lib/media/images";
import { storeUpload, UploadError } from "@/lib/media/upload";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const messages: Record<UploadError["code"], string> = {
  size: "The image must be 10 MB or smaller. / يجب ألا يتجاوز حجم الصورة 10 ميجابايت.",
  type: "Only JPG, PNG, WebP and HEIC images are accepted. / الصيغ المقبولة: JPG وPNG وWebP وHEIC فقط.",
  corrupt:
    "The file is damaged or is not a real image. / الملف تالف أو ليس صورة حقيقية.",
  dimensions: "The image dimensions are too large. / أبعاد الصورة كبيرة جدًا.",
};
const error = (message: string, status: number, code?: string) =>
  NextResponse.json({ error: message, code }, { status });

// One image per request, so the browser can report progress per file.
// Staff with products:write only (SUPER_ADMIN and ADMIN), same origin only.
export async function POST(request: Request) {
  const role = await staffAccess();
  if (!role || !can(role, "products:write") || !sameOrigin(request))
    return error("Unauthorized / غير مصرح", 403);
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxUploadBytes + 64 * 1024)
    return error(messages.size, 413, "size");
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return error("Invalid upload / طلب رفع غير صالح", 400);
  }
  if (!file || typeof file === "string")
    return error("No image was sent / لم يتم إرسال صورة", 400);
  if (file.size > maxUploadBytes) return error(messages.size, 413, "size");
  try {
    const stored = await storeUpload(Buffer.from(await file.arrayBuffer()));
    return NextResponse.json(stored, {
      status: stored.deduplicated ? 200 : 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof UploadError)
      return error(messages[e.code], e.code === "size" ? 413 : 415, e.code);
    throw e;
  }
}
