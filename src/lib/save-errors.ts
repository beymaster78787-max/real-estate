import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

/** A change that was not stored. The message is safe to show to the person saving. */
export class NotSavedError extends Error {
  constructor(
    message = "Your change was not saved because the database can't be reached. Please try again in a moment.",
    readonly status = 503
  ) {
    super(message);
  }
}

/** Server memory is wiped on restart, so it only counts as saving during local development. */
export function assertMemorySavingAllowed(): void {
  if (process.env.NODE_ENV === "production") throw new NotSavedError();
}

/** Call from the catch of a database write. It only returns when saving to memory is acceptable. */
export function handleWriteError(err: unknown): void {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") {
      throw new NotSavedError(
        "Not saved: this item no longer exists. Refresh the page and try again.",
        404
      );
    }
    if (err.code === "P2002") {
      throw new NotSavedError(
        "Not saved: another item already uses the same page address or number.",
        409
      );
    }
  }
  console.error("Database write failed", err);
  assertMemorySavingAllowed();
}

export function saveErrorResponse(err: unknown, fallback: string) {
  const known = err instanceof NotSavedError;
  if (!known) console.error(fallback, err);
  return NextResponse.json(
    { error: known ? err.message : fallback },
    { status: known ? err.status : 500 }
  );
}
