import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "aurelia_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: "admin" | "editor";
  exp?: number;
}

function getJwtSecretBytes(): Uint8Array {
  // SESSION_SECRET is the older name for this setting and is still in use on Vercel.
  const envSecret =
    process.env.JWT_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return new TextEncoder().encode(envSecret);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET (or SESSION_SECRET) environment variable must be set (minimum 16 characters) in production."
    );
  }
  const g = globalThis as unknown as { __devJwtSecret?: Uint8Array };
  if (!g.__devJwtSecret) {
    g.__devJwtSecret = new TextEncoder().encode(
      crypto.randomBytes(32).toString("hex")
    );
  }
  return g.__devJwtSecret;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export function hashPasswordSync(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
    return bcrypt.compare(password, storedHash);
  }
  // Legacy salt:scrypt fallback support
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export async function signSessionToken(
  payload: Omit<SessionPayload, "exp">
): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecretBytes());
}

export async function verifySessionToken(
  token: string | undefined
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      (payload.role !== "admin" && payload.role !== "editor")
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "Administrator",
      role: payload.role,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  token: string,
  response?: NextResponse
): Promise<void> {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };

  if (response) {
    response.cookies.set(SESSION_COOKIE_NAME, token, options);
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, options);
}

export async function clearSessionCookie(
  response?: NextResponse
): Promise<void> {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: 0,
  };

  if (response) {
    response.cookies.set(SESSION_COOKIE_NAME, "", options);
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", options);
}

export async function getSession(
  req?: NextRequest
): Promise<SessionPayload | null> {
  let rawToken: string | undefined;
  if (req) {
    rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const cookieStore = await cookies();
    rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }
  return verifySessionToken(rawToken);
}

/**
 * RBAC check for protected /admin pages and /api/admin/* routes.
 * Returns the verified admin SessionPayload when authorized, or null otherwise.
 */
export async function requireAdmin(
  req?: NextRequest
): Promise<SessionPayload | null> {
  const session = await getSession(req);
  if (!session || session.role !== "admin") {
    return null;
  }
  return session;
}

/**
 * Optional Cloudflare Turnstile server-side verification hook.
 */
export async function verifyTurnstileToken(
  token?: string | null
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) {
    // Without the site key no widget is shown, so checking would lock everyone out.
    console.warn("Turnstile is off: NEXT_PUBLIC_TURNSTILE_SITE_KEY is missing");
    return true;
  }
  if (!token) return false;
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret, response: token }),
      }
    );
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

/**
 * Optional Resend email notification hook for new customer inquiries.
 */
export async function sendInquiryNotificationEmail(params: {
  toEmail: string;
  name: string;
  phone: string;
  email: string;
  propertyTitle?: string | null;
  selectedRef?: string | null;
  message: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail || !params.toEmail) return;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.toEmail],
        subject: `New Portfolio Inquiry${
          params.propertyTitle ? ` · ${params.propertyTitle}` : ""
        }`,
        text: [
          `Name: ${params.name}`,
          `Phone: ${params.phone}`,
          `Email: ${params.email}`,
          params.propertyTitle ? `Property: ${params.propertyTitle}` : null,
          params.selectedRef ? `Selection: ${params.selectedRef}` : null,
          "",
          params.message,
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    });
  } catch {
    // Non-blocking optional email hook
  }
}

const rateStore = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const entry = rateStore.get(key);
  if (!entry || now > entry.resetAt) {
    rateStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }
  if (entry.count >= maxRequests) {
    return { allowed: false, remaining: 0 };
  }
  entry.count += 1;
  return { allowed: true, remaining: maxRequests - entry.count };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "local";
}

export function sanitizeText(input: string): string {
  return input.replace(/[<>]/g, "").trim();
}
