import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { hotspotCreateSchema } from "@/lib/validation";
import { createHotspot } from "@/lib/data-service";
import { saveErrorResponse } from "@/lib/save-errors";

export async function POST(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = hotspotCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid hotspot payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const hotspot = await createHotspot({
      ...d,
      label: sanitizeText(d.label),
      floorOrPlotNum: sanitizeText(d.floorOrPlotNum),
      dimensions: sanitizeText(d.dimensions),
      description: sanitizeText(d.description),
    });

    return NextResponse.json({ hotspot }, { status: 201 });
  } catch (err) {
    return saveErrorResponse(err, "Failed to create hotspot");
  }
}
