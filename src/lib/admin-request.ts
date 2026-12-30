/** fetch() that reports a lost connection as a failed response instead of throwing. */
export async function adminFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    return new Response(
      JSON.stringify({
        error: "Not saved: couldn't reach the server. Check your connection and try again.",
      }),
      { status: 503 }
    );
  }
}

export async function readSaveError(res: Response): Promise<string> {
  if (res.status === 401) {
    return "Not saved: your login has expired. Please sign in again.";
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error || "Your change was not saved. Please try again.";
}
