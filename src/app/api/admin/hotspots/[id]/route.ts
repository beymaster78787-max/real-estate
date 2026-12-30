import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { hotspotPatchSchema } from "@/lib/validation";
import { updateHotspot, deleteHotspot } from "@/lib/data-service";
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
    const parsed = hotspotPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid hotspot update" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    await updateHotspot(id, {
      ...d,
      ...(d.label ? { label: sanitizeText(d.label) } : {}),
      ...(d.floorOrPlotNum
        ? { floorOrPlotNum: sanitizeText(d.floorOrPlotNum) }
        : {}),
      ...(d.dimensions ? { dimensions: sanitizeText(d.dimensions) } : {}),
      ...(d.description !== undefined
        ? { description: sanitizeText(d.description) }
        : {}),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return saveErrorResponse(err, "Failed to update hotspot");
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
    await deleteHotspot(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return saveErrorResponse(err, "Failed to delete");
  }
}
