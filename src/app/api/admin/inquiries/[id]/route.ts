import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { inquiryUpdateSchema } from "@/lib/validation";
import { updateInquiry, deleteInquiry } from "@/lib/data-service";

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
    return NextResponse.json({ inquiry: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update inquiry" },
      { status: 500 }
    );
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
  await deleteInquiry(id);
  return NextResponse.json({ ok: true });
}
