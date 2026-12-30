import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { landPlotCreateSchema } from "@/lib/validation";
import { createLandPlot } from "@/lib/data-service";
import { saveErrorResponse } from "@/lib/save-errors";

export async function POST(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = landPlotCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plot payload" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const plot = await createLandPlot({
      ...d,
      plotNumber: sanitizeText(d.plotNumber),
      label: sanitizeText(d.label),
      dimensions: sanitizeText(d.dimensions),
      description: sanitizeText(d.description),
    });
    return NextResponse.json({ plot }, { status: 201 });
  } catch (err) {
    return saveErrorResponse(err, "Failed to create plot");
  }
}
