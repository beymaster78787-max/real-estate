import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { floorCreateSchema } from "@/lib/validation";
import { createApartmentFloor } from "@/lib/data-service";
import { saveErrorResponse } from "@/lib/save-errors";

export async function POST(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = floorCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid floor payload" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const floor = await createApartmentFloor({
      ...d,
      label: sanitizeText(d.label),
    });
    return NextResponse.json({ floor }, { status: 201 });
  } catch (err) {
    return saveErrorResponse(err, "Failed to create floor");
  }
}
