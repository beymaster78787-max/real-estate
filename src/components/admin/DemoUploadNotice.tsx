"use client";

import React from "react";
import { Lock } from "lucide-react";

export function DemoUploadDisabledButton({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      title="Live file uploads are disabled in portfolio demo mode. Use static /demo/<filename> paths."
      className={`inline-flex items-center gap-1.5 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 font-semibold cursor-not-allowed select-none whitespace-nowrap ${
        compact ? "px-2.5 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
      }`}
    >
      <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
      <span>Disabled in portfolio demo mode</span>
    </button>
  );
}
