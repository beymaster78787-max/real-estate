import { NextRequest, NextResponse } from "next/server";
import {
  listInquiries,
  createInquiry,
  getSiteSettings,
} from "@/lib/data-service";
import {
  requireAdmin,
  checkRateLimit,
  getClientIp,
  sanitizeText,
  verifyTurnstileToken,
  sendInquiryNotificationEmail,
} from "@/lib/auth";
import { inquirySchema } from "@/lib/validation";
import { NotSavedError } from "@/lib/save-errors";

export async function GET(req: NextRequest) {
  const session = await requireAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const items = await listInquiries({
    status: searchParams.get("status"),
    q: searchParams.get("q"),
  });
  return NextResponse.json({ inquiries: items });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`inquiry:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many inquiry requests. Please wait a minute and try again.",
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = inquirySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Please check your details.",
        },
        { status: 400 }
      );
    }

    // Real visitors never see this field, so only automated form-fillers complete it.
    if (parsed.data.extraContact) {
      return NextResponse.json(
        { error: "Your message couldn't be sent. Please call or WhatsApp us instead." },
        { status: 400 }
      );
    }

    const turnstileOk = await verifyTurnstileToken(parsed.data.turnstileToken);
    if (!turnstileOk) {
      return NextResponse.json(
        { error: "Bot verification failed. Please retry." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const created = await createInquiry({
      name: sanitizeText(d.name),
      phone: sanitizeText(d.phone),
      email: d.email.trim().toLowerCase(),
      interestType: sanitizeText(d.interestType),
      propertyId: d.propertyId || null,
      propertyTitle: d.propertyTitle ? sanitizeText(d.propertyTitle) : null,
      selectedRef: d.selectedRef ? sanitizeText(d.selectedRef) : null,
      message: sanitizeText(d.message),
    });

    // Optional Resend Help Desk notification
    const settings = await getSiteSettings();
    void sendInquiryNotificationEmail({
      toEmail: settings.supportEmail,
      name: created.name,
      phone: created.phone,
      email: created.email,
      propertyTitle: created.propertyTitle,
      selectedRef: created.selectedRef,
      message: created.message,
    });

    return NextResponse.json({ inquiry: created }, { status: 201 });
  } catch (err) {
    if (err instanceof NotSavedError) {
      return NextResponse.json(
        {
          error:
            "We couldn't save your message right now. Please call or WhatsApp us instead.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to submit inquiry." },
      { status: 500 }
    );
  }
}
