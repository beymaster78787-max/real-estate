"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { ArrowLeft, Box } from "lucide-react";
import type { ApartmentFloorDTO, LandPlotItemDTO } from "@/lib/types";

const loading = () => (
  <p className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-slate-300">
    Loading 3D view...
  </p>
);
// Three.js is only downloaded when a visitor opens the 3D view.
const Apartment3D = dynamic(() => import("./Apartment3D"), { ssr: false, loading });
const Land3D = dynamic(() => import("./Land3D"), { ssr: false, loading });

export type Tour3DData =
  | { type: "apartment"; floors: ApartmentFloorDTO[] }
  | { type: "land"; plots: LandPlotItemDTO[]; overheadImageUrl: string };

interface Tour3DLauncherProps {
  propertySlug: string;
  propertyTitle: string;
  data: Tour3DData;
  className?: string;
}

function supportsWebGL(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-slate-300">
        The 3D view could not start on this device. Please go back and use the
        regular tour.
      </p>
    );
  }
}

export function Tour3DLauncher({
  propertySlug,
  propertyTitle,
  data,
  className = "",
}: Tour3DLauncherProps) {
  const [supported, setSupported] = useState(false);
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => setSupported(supportsWebGL()), []);

  const close = useCallback(() => {
    setOpen(false);
    openerRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      // Keep keyboard focus inside the full-screen view.
      const items = dialogRef.current.querySelectorAll<HTMLElement>("button, a[href]");
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialogRef.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  if (!supported) return null;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8923A] hover:bg-[#d9a248] text-slate-950 text-xs font-extrabold shadow-lg transition ${className}`}
      >
        <Box className="w-3.5 h-3.5" />
        3D View
      </button>

      {open &&
        createPortal(
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${propertyTitle} 3D view`}
            tabIndex={-1}
            className="fixed inset-0 z-[60] bg-[#040812] text-white font-sans select-none outline-none"
          >
            <SceneErrorBoundary>
              {data.type === "apartment" ? (
                <Apartment3D propertySlug={propertySlug} floors={data.floors} />
              ) : (
                <Land3D
                  propertySlug={propertySlug}
                  plots={data.plots}
                  overheadImageUrl={data.overheadImageUrl}
                />
              )}
            </SceneErrorBoundary>
            <div className="absolute top-4 left-4 right-4 z-40 flex items-center gap-3 pointer-events-none">
              <button
                type="button"
                onClick={close}
                className="pointer-events-auto shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-900 backdrop-blur-md border border-white/15 text-xs font-semibold text-white transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#E5B35C]" />
                Back to Tour
              </button>
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                {propertyTitle}
              </h2>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
