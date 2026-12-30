import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { unitRoomPatchSchema } from "@/lib/validation";
import { updateUnitRoom, deleteUnitRoom } from "@/lib/data-service";
import { saveErrorResponse } from "@/lib/save-errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = unitRoomPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid room update" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    await updateUnitRoom(id, {
      ...d,
      ...(d.unitNumber ? { unitNumber: sanitizeText(d.unitNumber) } : {}),
      ...(d.roomName ? { roomName: sanitizeText(d.roomName) } : {}),
      ...(d.dimensions ? { dimensions: sanitizeText(d.dimensions) } : {}),
      ...(d.description !== undefined
        ? { description: sanitizeText(d.description) }
        : {}),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return saveErrorResponse(err, "Failed to update room");
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    await deleteUnitRoom(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return saveErrorResponse(err, "Failed to delete");
  }
}
