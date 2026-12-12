import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/auth";
import { isOperation, operationScope } from "@/lib/permissions";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ operation: string }> },
) {
  const { operation } = await params;
  const scope = isOperation(operation)
    ? operationScope(await staffAccess(), operation)
    : null;
  if (!scope)
    return NextResponse.json(
      { error: "Forbidden / غير مصرح" },
      { status: 403 },
    );
  return NextResponse.json({
    preview: true,
    scope,
    ...(scope === "limited" && {
      restrictions: ["grant:SUPER_ADMIN", "technical:secrets"],
    }),
    message:
      "Integration pending. No customer, order or payment data is connected. / التكامل غير متصل بعد.",
  });
}
