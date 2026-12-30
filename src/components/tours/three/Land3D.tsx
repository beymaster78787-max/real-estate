"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Compass, Maximize2 } from "lucide-react";
import type { LandPlotItemDTO } from "@/lib/types";
import { formatCurrency, statusColorClasses, statusLabel } from "@/lib/format";
import { layoutPlots, layoutStreets, rectsOverlap, type PlacedPlot, type Rect } from "@/lib/tour3d";
import {
  Block,
  SceneCanvas,
  SceneHint,
  STATUS_HEX,
  StatusLegend,
  Trees,
  onTap,
  type CameraView,
  type SceneLabel,
} from "./parts";

/** Sample villa in the local space of a plot; its entrance faces +z. */
function SampleHouse({ w, d }: { w: number; d: number }) {
  const hw = w * 0.58;
  const hd = d * 0.5;
  const z = -d * 0.1;
  const front = z + hd / 2;
  return (
    <group>
      <Block at={[0, 0.05, z]} size={[hw + 0.5, 0.1, hd + 0.5]} color="#cfc7b8" />
      <Block at={[0, 1, z]} size={[hw, 1.9, hd]} color="#f1ece2" />
      <Block at={[0, 2, z]} size={[hw + 0.4, 0.14, hd + 0.5]} color="#5a4735" />
      <Block at={[-hw * 0.16, 2.9, z - hd * 0.06]} size={[hw * 0.68, 1.7, hd * 0.82]} color="#e4dccd" />
      <Block at={[-hw * 0.16, 3.82, z - hd * 0.06]} size={[hw * 0.78, 0.14, hd * 0.96]} color="#5a4735" />
      <Block at={[hw * 0.12, 0.7, front + 0.03]} size={[hw * 0.13, 1.25, 0.08]} color="#7a5232" />
      <Block at={[-hw * 0.24, 0.95, front + 0.03]} size={[hw * 0.4, 0.95, 0.06]} color="#ffd9a0" glow={0.45} />
      <Block at={[hw * 0.35, 1, front + 0.03]} size={[hw * 0.18, 0.7, 0.06]} color="#ffd9a0" glow={0.45} />
      <Block at={[-hw * 0.16, 2.95, z + hd * 0.35 + 0.03]} size={[hw * 0.5, 0.85, 0.06]} color="#ffd9a0" glow={0.45} />
      <Block at={[hw * 0.12, 0.06, (front + d / 2) / 2]} size={[hw * 0.24, 0.06, d / 2 - front]} color="#b8afa0" />
      <Trees spots={[
        { x: -w * 0.38, z: d * 0.36, scale: 0.75 },
        { x: w * 0.38, z: d * 0.36, scale: 0.65 },
        { x: w * 0.4, z: -d * 0.36, scale: 0.8 },
      ]} />
    </group>
  );
}

/** The entrance faces the closest cross street, or the viewer when both sides have one. */
function facesFront(plot: Rect, roads: Rect[]): boolean {
  const streets = roads.filter((r) => r.w > r.d);
  const near = Math.min(...streets.filter((r) => r.z >= plot.z).map((r) => r.z - plot.z));
  const far = Math.min(...streets.filter((r) => r.z < plot.z).map((r) => plot.z - r.z));
  return near <= far + 3;
}

function Plot3D({
  placed,
  roads,
  active,
  selected,
  onHover,
  onSelect,
}: {
  placed: PlacedPlot;
  roads: Rect[];
  active: boolean;
  selected: boolean;
  onHover: (id: string | null) => void;
  onSelect: () => void;
}) {
  const { plot, rect } = placed;
  const color = STATUS_HEX[plot.status];
  const { w, d } = rect;
  return (
    <group
      position={[rect.x, 0, rect.z]}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(plot.id);
      }}
      onPointerOut={() => onHover(null)}
      onClick={onTap(onSelect)}
    >
      <Block at={[0, 0.12, 0]} size={[w, 0.24, d]} color={selected ? "#5d8a4e" : color} glow={active && !selected ? 0.35 : 0} />
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <Block at={[0, 0.3, s * (d / 2 - 0.08)]} size={[w, 0.2, 0.16]} color={selected ? color : "#f1ece2"} />
          <Block at={[s * (w / 2 - 0.08), 0.3, 0]} size={[0.16, 0.2, d]} color={selected ? color : "#f1ece2"} />
        </React.Fragment>
      ))}
      {selected && (
        <group position={[0, 0.24, 0]} rotation={[0, facesFront(rect, roads) ? 0 : Math.PI, 0]}>
          <SampleHouse w={w} d={d} />
        </group>
      )}
    </group>
  );
}

export default function Land3D({
  propertySlug,
  plots,
  overheadImageUrl,
}: {
  propertySlug: string;
  plots: LandPlotItemDTO[];
  overheadImageUrl: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const placed = useMemo(() => layoutPlots(plots, overheadImageUrl), [plots, overheadImageUrl]);
  const streets = useMemo(() => layoutStreets(placed), [placed]);
  const selected = placed.find((p) => p.plot.id === selectedId) ?? null;
  const { bounds, park, roads } = streets;

  const trees = useMemo(() => {
    const spots: Array<{ x: number; z: number; scale: number }> = [];
    const blocked = [...roads, ...placed.map((p) => p.rect)];
    const add = (x: number, z: number) => {
      const spot = { x, z, w: 1.8, d: 1.8 };
      if (blocked.every((b) => !rectsOverlap(spot, b)))
        spots.push({ x, z, scale: 0.9 + ((spots.length * 7) % 5) * 0.12 });
    };
    for (let x = bounds.x - bounds.w / 2; x <= bounds.x + bounds.w / 2; x += 5) {
      add(x, bounds.z - bounds.d / 2 - 1.8);
      add(x, bounds.z + bounds.d / 2 + 1.8);
    }
    for (let z = bounds.z - bounds.d / 2 + 3; z < bounds.z + bounds.d / 2; z += 5) {
      add(bounds.x - bounds.w / 2 - 1.8, z);
      add(bounds.x + bounds.w / 2 + 1.8, z);
    }
    if (park) {
      for (let x = park.x - park.w / 2 + 2; x < park.x + park.w / 2 - 1; x += 4) {
        add(x, park.z - park.d / 2 + 1);
        add(x + 2, park.z + park.d / 2 - 1);
      }
    }
    return spots;
  }, [bounds, park, roads, placed]);

  const view = useMemo<CameraView>(() => {
    if (selected) {
      const { x, z } = selected.rect;
      return { position: [x + 12, 13, z + 20], target: [x, 1, z] };
    }
    return {
      position: [bounds.x + bounds.w * 0.05, bounds.w * 0.74, bounds.z + bounds.w * 0.8],
      target: [bounds.x, 0, bounds.z],
    };
  }, [selected, bounds]);

  const labels: SceneLabel[] = placed.map(({ plot, rect }) => ({
    id: plot.id,
    at: [rect.x, plot.id === selectedId ? 5.6 : 1.3, rect.z],
    text: plot.plotNumber,
    status: plot.status,
    active: plot.id === hoveredId || plot.id === selectedId,
    onClick: () => setSelectedId(plot.id),
    onHover: (on) => setHoveredId(on ? plot.id : null),
  }));

  return (
    <>
      <SceneCanvas
        labels={labels}
        view={view}
        maxDistance={Math.max(110, bounds.w * 1.5)}
        shadowSize={Math.max(bounds.w, bounds.d) * 0.62}
      >
        <Block at={[bounds.x, -0.55, bounds.z]} size={[bounds.w + 9, 1, bounds.d + 9]} color="#4f7a45" />
        {roads.map((r, i) => (
          <Block key={i} at={[r.x, -0.02, r.z]} size={[r.w, 0.08, r.d]} color="#6b7078" />
        ))}
        {park && (
          <group>
            <Block at={[park.x, 0, park.z]} size={[park.w, 0.1, park.d]} color="#69a05a" />
            <Block at={[park.x, 0.06, park.z]} size={[park.w * 0.9, 0.04, 0.8]} color="#cfc4ae" />
            <mesh position={[park.x, 0.15, park.z]} receiveShadow castShadow>
              <cylinderGeometry args={[Math.min(1.6, park.d * 0.35), Math.min(1.8, park.d * 0.4), 0.3, 32]} />
              <meshStandardMaterial color="#d9d2c5" />
            </mesh>
            <mesh position={[park.x, 0.31, park.z]}>
              <cylinderGeometry args={[Math.min(1.3, park.d * 0.28), Math.min(1.3, park.d * 0.28), 0.04, 32]} />
              <meshStandardMaterial color="#5fb3d4" roughness={0.1} />
            </mesh>
          </group>
        )}
        <Trees spots={trees} />
        {placed.map((p) => (
          <Plot3D
            key={p.plot.id}
            placed={p}
            roads={roads}
            active={p.plot.id === hoveredId}
            selected={p.plot.id === selectedId}
            onHover={setHoveredId}
            onSelect={() => setSelectedId(p.plot.id)}
          />
        ))}
      </SceneCanvas>

      <div className="absolute inset-x-4 bottom-4 z-30 flex flex-col items-center gap-3 pointer-events-none">
        {selected ? (
          <>
            <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-slate-950/85 backdrop-blur-xl border border-white/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-extrabold">{selected.plot.label}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border bg-white/95 ${statusColorClasses(
                      selected.plot.status
                    )}`}
                  >
                    {statusLabel(selected.plot.status)}
                  </span>
                  <span className="text-sm font-bold text-[#F3CA7E]">
                    {formatCurrency(selected.plot.totalPrice)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 mt-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <Maximize2 className="w-3.5 h-3.5 text-[#E5B35C]" />
                    {selected.plot.dimensions} ({selected.plot.areaSqFt} sq.ft.)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Compass className="w-3.5 h-3.5 text-[#E5B35C]" />
                    {selected.plot.facing} Facing
                  </span>
                </div>
              </div>
              <Link
                href={`/properties/${propertySlug}?plot=${encodeURIComponent(
                  selected.plot.plotNumber
                )}`}
                className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8923A] hover:bg-[#d9a248] text-slate-950 text-xs font-extrabold shadow-lg transition"
              >
                View Full Details
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="pointer-events-auto px-3 py-1.5 rounded-lg text-xs font-bold border bg-slate-950/80 text-white border-white/15 hover:bg-slate-900 transition"
            >
              Whole Layout
            </button>
          </>
        ) : (
          <StatusLegend />
        )}
        <SceneHint>
          {selected
            ? `Sample house for illustration only.${
                selected.approximate ? " This plot's position is indicative." : ""
              }`
            : "Drag to rotate, scroll or pinch to zoom, tap a plot for details. Layout is indicative."}
        </SceneHint>
      </div>
    </>
  );
}
