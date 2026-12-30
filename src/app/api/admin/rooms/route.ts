import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { unitRoomCreateSchema } from "@/lib/validation";
import { createUnitRoom } from "@/lib/data-service";
import { saveErrorResponse } from "@/lib/save-errors";

export async function POST(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = unitRoomCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid room payload" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const room = await createUnitRoom({
      ...d,
      unitNumber: sanitizeText(d.unitNumber),
      roomName: sanitizeText(d.roomName),
      dimensions: sanitizeText(d.dimensions),
      description: sanitizeText(d.description),
    });
    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    return saveErrorResponse(err, "Failed to create room");
  }
}
