import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, sanitizeText } from "@/lib/auth";
import { inquiryUpdateSchema } from "@/lib/validation";
import { listInquiries, updateInquiry } from "@/lib/data-service";
import { saveErrorResponse } from "@/lib/save-errors";

const inquiryQuerySchema = z.object({
  status: z
    .enum(["all", "new", "in_progress", "follow_up", "resolved"])
    .optional(),
  q: z.string().max(160).optional(),
});

const inquiryBodyPatchSchema = inquiryUpdateSchema.extend({
  id: z.string().min(1).max(80),
});

export async function GET(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const parsedQuery = inquiryQuerySchema.safeParse({
    status: searchParams.get("status") || undefined,
    q: searchParams.get("q") || undefined,
  });

  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: "Invalid inquiry filter parameters" },
      { status: 400 }
    );
  }

  const inquiries = await listInquiries(parsedQuery.data);
  return NextResponse.json({ inquiries });
}

export async function PATCH(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = inquiryBodyPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid inquiry update" },
        { status: 400 }
      );
    }

    const updated = await updateInquiry(parsed.data.id, {
      status: parsed.data.status,
      adminNotes:
        parsed.data.adminNotes !== undefined && parsed.data.adminNotes !== null
          ? sanitizeText(parsed.data.adminNotes)
          : null,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Inquiry not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ inquiry: updated });
  } catch (err) {
    return saveErrorResponse(err, "Failed to update inquiry");
  }
}
