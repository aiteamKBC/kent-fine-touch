import { publicCatalog } from "@/lib/data";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(
    { products: await publicCatalog() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
