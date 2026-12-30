import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { inquiryUpdateSchema } from "@/lib/validation";
import { updateInquiry, deleteInquiry } from "@/lib/data-service";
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
    const parsed = inquiryUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid inquiry update" },
        { status: 400 }
      );
    }
    const updated = await updateInquiry(id, {
      status: parsed.data.status,
      adminNotes:
        parsed.data.adminNotes !== undefined && parsed.data.adminNotes !== null
          ? sanitizeText(parsed.data.adminNotes)
          : null,
    });
    if (!updated) {
      return NextResponse.json({ error: "Inquiry not found" }, { status: 404 });
    }
    return NextResponse.json({ inquiry: updated });
  } catch (err) {
    return saveErrorResponse(err, "Failed to update inquiry");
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
    await deleteInquiry(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return saveErrorResponse(err, "Failed to delete");
  }
}
