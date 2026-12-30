"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Compass, Maximize2 } from "lucide-react";
import type { ApartmentFloorDTO } from "@/lib/types";
import { formatCurrency, statusColorClasses, statusLabel } from "@/lib/format";
import { layoutRooms, type PlacedRoom, type RoomKind } from "@/lib/tour3d";
import {
  Block,
  HorizonFog,
  SceneCanvas,
  SceneHint,
  STATUS_HEX,
  StatusLegend,
  Trees,
  onTap,
  type CameraView,
  type SceneLabel,
} from "./parts";

const STOREY = 3.3;
const BUILDING_W = 22;
const BUILDING_D = 12;

const GARDEN = [
  [-15, 5], [-17, -2], [-14, -8], [15, 6], [17, -1], [14, -8], [-9, 10], [9, 10], [-18, 9], [18, 11],
].map(([x, z], i) => ({ x, z, scale: 1.2 + (i % 3) * 0.3 }));

function Storey({
  floor,
  index,
  isTop,
  hovered,
  onHover,
  onSelect,
}: {
  floor: ApartmentFloorDTO;
  index: number;
  isTop: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onSelect: () => void;
}) {
  const w = isTop ? BUILDING_W * 0.78 : BUILDING_W;
  const columns = 7;
  return (
    <group
      position={[0, index * STOREY, hovered ? 0.7 : 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(floor.id);
      }}
      onPointerOut={() => onHover(null)}
      onClick={onTap(onSelect)}
    >
      <Block at={[0, 0.15, 0.5]} size={[BUILDING_W + 1.6, 0.3, BUILDING_D + 1.6]} color="#d9d2c5" />
      <Block at={[0, 1.8, -BUILDING_D / 2 + 0.8]} size={[w - 0.4, 2.9, 0.2]} color="#d3a469" glow={hovered ? 0.8 : 0.55} />
      <Block at={[0, 3.16, 0]} size={[w - 0.6, 0.06, BUILDING_D - 1.6]} color="#ffdca6" glow={hovered ? 0.9 : 0.55} />
      {[-1, 0, 1].map((bay) => (
        <group key={bay} position={[(bay * w) / 3, 0.3, 0]}>
          {bay < 1 && (
            <Block at={[w / 6, 1.45, -0.8]} size={[0.16, 2.8, BUILDING_D - 3]} color="#e8dfcf" glow={0.12} />
          )}
          <Block at={[-0.6, 0.35, 1.2]} size={[2.8, 0.55, 1.1]} color="#e6dfd2" />
          <Block at={[-0.6, 0.75, 0.75]} size={[2.8, 0.5, 0.25]} color="#e6dfd2" />
          <Block at={[-0.6, 0.25, 2.9]} size={[1.5, 0.35, 0.8]} color="#8a6543" />
          <Block at={[1.6, 1, -4.2]} size={[1.6, 1.9, 0.5]} color="#8a6543" />
        </group>
      ))}
      <Block at={[0, 1.8, 0]} size={[w, 2.9, BUILDING_D - 1]} color="#ffe2b5" opacity={0.14} />
      {[-1, 1].map((s) => (
        <Block key={s} at={[s * (w / 2 - 0.15), 1.8, -0.6]} size={[0.2, 2.88, BUILDING_D - 2.4]} color="#d8c7ab" glow={0.2} />
      ))}
      {Array.from({ length: columns }, (_, i) => (
        <Block
          key={i}
          at={[-w / 2 + (w / (columns - 1)) * i, 1.8, BUILDING_D / 2 - 0.45]}
          size={[0.22, 2.9, 0.22]}
          color="#4a3a2a"
        />
      ))}
      <Block at={[0, 0.8, BUILDING_D / 2 + 1.1]} size={[BUILDING_W + 1.2, 1, 0.06]} color="#cfe6f2" opacity={0.35} />
      <Block
        at={[0, 0.15, BUILDING_D / 2 + 1.32]}
        size={[BUILDING_W + 1.6, 0.3, 0.05]}
        color={hovered ? "#F5D38E" : STATUS_HEX[floor.status]}
        glow={0.5}
      />
    </group>
  );
}

const FLOOR_COLOR: Record<RoomKind, string> = {
  living: "#c9a57a",
  bedroom: "#bd9468",
  dining: "#c9a57a",
  kitchen: "#dcd8cf",
  bathroom: "#cbd8dc",
  balcony: "#9a9184",
  other: "#c9b99f",
};

/** Simple furniture, sized as fractions of the room so it always fits. */
function Furniture({ kind, w, d }: { kind: RoomKind; w: number; d: number }) {
  const fabric = "#e6dfd2";
  const timber = "#8a6543";
  switch (kind) {
    case "living":
      return (
        <>
          <Block at={[0, 0.02, 0]} size={[w * 0.6, 0.04, d * 0.55]} color="#ece6da" />
          <Block at={[0, 0.25, d * 0.27]} size={[w * 0.5, 0.42, d * 0.17]} color={fabric} />
          <Block at={[0, 0.5, d * 0.35]} size={[w * 0.5, 0.45, d * 0.05]} color={fabric} />
          <Block at={[-w * 0.29, 0.25, d * 0.1]} size={[w * 0.12, 0.42, d * 0.3]} color={fabric} />
          <Block at={[0, 0.22, 0]} size={[w * 0.22, 0.3, d * 0.14]} color="#f5f2ec" />
          <Block at={[0, 0.25, -d * 0.4]} size={[w * 0.45, 0.4, d * 0.08]} color={timber} />
          <Block at={[0, 0.85, -d * 0.42]} size={[w * 0.32, 0.65, 0.06]} color="#111827" />
        </>
      );
    case "kitchen":
      return (
        <>
          <Block at={[0, 0.45, -d * 0.39]} size={[w * 0.9, 0.9, d * 0.18]} color={timber} />
          <Block at={[0, 0.92, -d * 0.39]} size={[w * 0.9, 0.06, d * 0.19]} color="#f5f2ec" />
          <Block at={[-w * 0.38, 0.8, d * 0.02]} size={[w * 0.18, 1.6, d * 0.22]} color="#9ca3af" />
          <Block at={[w * 0.08, 0.45, d * 0.1]} size={[w * 0.45, 0.9, d * 0.22]} color="#f5f2ec" />
          {[-0.05, 0.08, 0.21].map((x) => (
            <Block key={x} at={[w * x, 0.3, d * 0.3]} size={[0.3, 0.6, 0.3]} color={timber} />
          ))}
        </>
      );
    case "bedroom":
      return (
        <>
          <Block at={[0, 0.02, d * 0.02]} size={[w * 0.68, 0.04, d * 0.5]} color="#ece6da" />
          <Block at={[0, 0.7, -d * 0.44]} size={[w * 0.6, 1.2, 0.12]} color={timber} />
          <Block at={[0, 0.28, -d * 0.15]} size={[w * 0.42, 0.45, d * 0.52]} color={fabric} />
          <Block at={[0, 0.53, 0]} size={[w * 0.43, 0.08, d * 0.26]} color="#64748b" />
          {[-1, 1].map((s) => (
            <React.Fragment key={s}>
              <Block at={[s * w * 0.1, 0.57, -d * 0.35]} size={[w * 0.16, 0.14, d * 0.1]} color="#ffffff" />
              <Block at={[s * w * 0.28, 0.25, -d * 0.36]} size={[w * 0.09, 0.45, d * 0.1]} color={timber} />
            </React.Fragment>
          ))}
          <Block at={[w * 0.42, 0.9, d * 0.2]} size={[w * 0.12, 1.8, d * 0.4]} color="#a98560" />
        </>
      );
    case "bathroom":
      return (
        <>
          <Block at={[0, 0.3, -d * 0.35]} size={[w * 0.7, 0.55, d * 0.2]} color="#ffffff" />
          <Block at={[-w * 0.3, 0.45, d * 0.15]} size={[w * 0.22, 0.85, d * 0.25]} color={timber} />
          <Block at={[w * 0.3, 0.25, d * 0.15]} size={[w * 0.15, 0.45, d * 0.2]} color="#ffffff" />
        </>
      );
    case "balcony":
      return (
        <>
          {[-0.25, 0.05].map((x) => (
            <Block key={x} at={[w * x, 0.25, 0]} size={[w * 0.13, 0.4, d * 0.4]} color={fabric} />
          ))}
          <Block at={[-w * 0.1, 0.2, 0]} size={[w * 0.08, 0.35, d * 0.25]} color={timber} />
          <Trees spots={[{ x: w * 0.4, z: 0, scale: 0.5 }, { x: -w * 0.42, z: 0, scale: 0.45 }]} />
        </>
      );
    default:
      return (
        <>
          <Block at={[0, 0.4, 0]} size={[w * 0.4, 0.75, d * 0.3]} color={timber} />
          {[-1, 1].map((s) => (
            <Block key={s} at={[0, 0.25, s * d * 0.27]} size={[w * 0.16, 0.5, d * 0.12]} color={fabric} />
          ))}
        </>
      );
  }
}

function Room3D({
  placed,
  selected,
  onSelect,
}: {
  placed: PlacedRoom;
  selected: boolean;
  onSelect: () => void;
}) {
  const { rect, kind } = placed;
  const { w, d } = rect;
  const open = kind === "balcony";
  const h = open ? 0.9 : 1.35;
  const wall = open
    ? { color: "#cfe6f2", opacity: 0.35, t: 0.05 }
    : { color: "#f1ece2", opacity: 1, t: 0.12 };
  const door = Math.min(1.1, w * 0.35);
  const front = (w - door) / 2;
  const inset = wall.t / 2;

  return (
    <group position={[rect.x, 0, rect.z]} onClick={onTap(onSelect)}>
      <Block at={[0, -0.05, 0]} size={[w, 0.1, d]} color={FLOOR_COLOR[kind]} glow={selected ? 0.25 : 0} />
      <Block at={[0, h / 2, -d / 2 + inset]} size={[w, h, wall.t]} color={wall.color} opacity={wall.opacity} />
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <Block at={[s * (w / 2 - inset), h / 2, 0]} size={[wall.t, h, d]} color={wall.color} opacity={wall.opacity} />
          <Block
            at={[s * (door / 2 + front / 2), h / 2, d / 2 - inset]}
            size={[front, h, wall.t]}
            color={wall.color}
            opacity={wall.opacity}
          />
        </React.Fragment>
      ))}
      <Furniture kind={kind} w={w} d={d} />
    </group>
  );
}

export default function Apartment3D({
  propertySlug,
  floors,
}: {
  propertySlug: string;
  floors: ApartmentFloorDTO[];
}) {
  const ascending = useMemo(
    () => [...floors].sort((a, b) => a.floorNumber - b.floorNumber),
    [floors]
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [floorId, setFloorId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);

  const floor = ascending.find((f) => f.id === floorId) ?? null;
  const plan = useMemo(() => (floor ? layoutRooms(floor.rooms) : null), [floor]);
  const selected = plan?.rooms.find((r) => r.room.id === roomId) ?? null;
  const height = Math.max(1, ascending.length) * STOREY;
  const reach = Math.max(height, BUILDING_W);

  const view = useMemo<CameraView>(() => {
    if (selected) {
      const { x, z, w, d } = selected.rect;
      const size = Math.max(w, d, 3);
      return { position: [x + size * 0.5, size * 1.3, z + size * 1.45], target: [x, 0.3, z] };
    }
    if (plan) {
      const size = Math.max(plan.width, plan.depth);
      return { position: [size * 0.35, size * 1.35, size * 1.15], target: [0, 0, 0] };
    }
    return {
      position: [reach * 0.75, height * 0.75 + 4, reach * 1.55],
      target: [0, height * 0.48, 0],
    };
  }, [selected, plan, height, reach]);

  const openFloor = (id: string | null) => {
    setFloorId(id);
    setRoomId(null);
    setHoveredId(null);
  };

  const labels: SceneLabel[] = plan
    ? plan.rooms.map(({ room, rect }) => ({
        id: room.id,
        at: [rect.x, 1.9, rect.z],
        text: room.roomName,
        status: room.status,
        active: room.id === roomId,
        onClick: () => setRoomId(room.id),
      }))
    : ascending.map((f, i) => ({
        id: f.id,
        at: [-BUILDING_W / 2 + 1.5, i * STOREY + 1.9, BUILDING_D / 2 + 1.2],
        text: `Floor ${f.floorNumber}`,
        status: f.status,
        active: hoveredId === f.id,
        onClick: () => openFloor(f.id),
        onHover: (on) => setHoveredId(on ? f.id : null),
      }));

  return (
    <>
      <SceneCanvas
        labels={labels}
        view={view}
        maxDistance={plan ? 40 : Math.max(80, height * 3)}
        shadowSize={plan ? 14 : Math.max(26, height)}
      >
        {plan ? (
          <group>
            <Block
              at={[0, -0.25, 0]}
              size={[plan.width + 0.8, 0.3, plan.depth + 0.8]}
              color="#a89d8c"
            />
            {plan.rooms.map((r) => (
              <Room3D
                key={r.room.id}
                placed={r}
                selected={r.room.id === roomId}
                onSelect={() => setRoomId(r.room.id)}
              />
            ))}
          </group>
        ) : (
          <>
            <HorizonFog />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
              <circleGeometry args={[90, 64]} />
              <meshStandardMaterial color="#3f5f3c" roughness={1} />
            </mesh>
            <Block at={[0, 0, 12]} size={[5, 0.06, 12]} color="#a39b8d" />
            <Trees spots={GARDEN} />
            {ascending.map((f, i) => (
              <Storey
                key={f.id}
                floor={f}
                index={i}
                isTop={ascending.length > 1 && i === ascending.length - 1}
                hovered={hoveredId === f.id}
                onHover={setHoveredId}
                onSelect={() => openFloor(f.id)}
              />
            ))}
            <Block at={[0, height + 0.15, 0.3]} size={[BUILDING_W * 0.84, 0.3, BUILDING_D + 0.6]} color="#4a4038" />
          </>
        )}
      </SceneCanvas>

      <div className="absolute inset-x-4 bottom-4 z-30 flex flex-col items-center gap-3 pointer-events-none">
        {selected && floor && (
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-slate-950/85 backdrop-blur-xl border border-white/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
                <span className="text-[#E5B35C] font-bold">
                  Floor {floor.floorNumber} · {selected.room.unitNumber}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Maximize2 className="w-3.5 h-3.5 text-[#E5B35C]" />
                  {selected.room.dimensions} ({selected.room.areaSqFt} sq.ft.)
                </span>
                <span className="inline-flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5 text-[#E5B35C]" />
                  {selected.room.facing}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <h3 className="text-lg font-extrabold">{selected.room.roomName}</h3>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border bg-white/95 ${statusColorClasses(
                    selected.room.status
                  )}`}
                >
                  {statusLabel(selected.room.status)}
                </span>
                <span className="text-xs text-slate-300">
                  Flat price {formatCurrency(selected.room.price)}
                </span>
              </div>
            </div>
            <Link
              href={`/properties/${propertySlug}?floor=${floor.floorNumber}&room=${encodeURIComponent(
                selected.room.roomName
              )}`}
              className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8923A] hover:bg-[#d9a248] text-slate-950 text-xs font-extrabold shadow-lg transition"
            >
              View Full Details
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {floor ? (
          <div className="pointer-events-auto flex flex-wrap justify-center items-center gap-1.5">
            <button
              type="button"
              onClick={() => (selected ? setRoomId(null) : openFloor(null))}
              className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-slate-950/80 text-white border-white/15 hover:bg-slate-900 transition"
            >
              {selected ? "Whole Floor" : "Whole Building"}
            </button>
            {[...ascending].reverse().map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => openFloor(f.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                  f.id === floor.id
                    ? "bg-[#C8923A] text-slate-950 border-[#C8923A]"
                    : "bg-slate-950/80 text-slate-300 border-white/10 hover:bg-slate-900"
                }`}
              >
                F{f.floorNumber}
              </button>
            ))}
          </div>
        ) : (
          <StatusLegend />
        )}
        <SceneHint>
          {floor
            ? "Tap a room to look inside. Only listed rooms are shown; positions and furniture are indicative."
            : "Drag to rotate, scroll or pinch to zoom, tap a floor to open it."}
        </SceneHint>
      </div>
    </>
  );
}
