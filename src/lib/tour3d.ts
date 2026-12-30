import { LandPlotItemDTO, UnitRoomDTO } from "./types";

/** Pure layout maths for the 3D tour views. Rects are centre-based, in scene units. */
export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export type RoomKind =
  | "living"
  | "kitchen"
  | "bedroom"
  | "bathroom"
  | "balcony"
  | "dining"
  | "other";

const METRES_PER_FOOT = 0.3;

export function rectsOverlap(a: Rect, b: Rect): boolean {
  const eps = 1e-6;
  return (
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 - eps &&
    Math.abs(a.z - b.z) < (a.d + b.d) / 2 - eps
  );
}

export function parseDimensions(
  text: string,
  areaSqFt: number
): { width: number; depth: number } {
  const [width, depth] = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (width > 0 && depth > 0) return { width, depth };
  const side = Math.sqrt(areaSqFt > 0 ? areaSqFt : 100);
  return { width: side, depth: side };
}

export function furnitureKind(roomName: string): RoomKind {
  const n = roomName.toLowerCase();
  if (/balcon|terrace|deck|patio|veranda/.test(n)) return "balcony";
  if (/bath|toilet|powder|wash/.test(n)) return "bathroom";
  if (/bed|suite/.test(n)) return "bedroom";
  if (/kitchen|pantry/.test(n)) return "kitchen";
  if (/dining/.test(n)) return "dining";
  if (/living|lounge|family|hall/.test(n)) return "living";
  return "other";
}

// --- Apartment floor ---

export interface PlacedRoom {
  room: UnitRoomDTO;
  rect: Rect;
  kind: RoomKind;
}

export interface FloorLayout {
  rooms: PlacedRoom[];
  width: number;
  depth: number;
}

/**
 * Rooms keep their real proportions. Their saved map position decides the row
 * and left-to-right order, so rooms can never overlap however pins are placed.
 */
export function layoutRooms(rooms: UnitRoomDTO[]): FloorLayout {
  const wall = 0.15;
  const items = rooms.map((room) => {
    const size = parseDimensions(room.dimensions, room.areaSqFt);
    const at = room.roomHotspotCoordsJson ?? room;
    return {
      room,
      kind: furnitureKind(room.roomName),
      w: size.width * METRES_PER_FOOT,
      d: size.depth * METRES_PER_FOOT,
      px: at.xPercent,
      py: at.yPercent,
    };
  });
  items.sort((a, b) => a.py - b.py);

  const rows: (typeof items)[] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    if (row && item.py - row[0].py < 12) row.push(item);
    else rows.push([item]);
  }

  const rowWidth = (row: typeof items) =>
    row.reduce((sum, r) => sum + r.w, 0) + wall * (row.length - 1);
  const width = Math.max(6, ...rows.map(rowWidth));
  const rowDepths = rows.map((row) => Math.max(...row.map((r) => r.d)));
  const depth = Math.max(
    5,
    rowDepths.reduce((a, b) => a + b, 0) + wall * Math.max(0, rows.length - 1)
  );

  const placed: PlacedRoom[] = [];
  let z = -depth / 2;
  rows.forEach((row, i) => {
    row.sort((a, b) => a.px - b.px);
    let left = -width / 2;
    let remaining = rowWidth(row);
    for (const r of row) {
      const wanted = (r.px / 100 - 0.5) * width - r.w / 2;
      const x = Math.min(Math.max(wanted, left), width / 2 - remaining);
      placed.push({
        room: r.room,
        kind: r.kind,
        rect: { x: x + r.w / 2, z: z + r.d / 2, w: r.w, d: r.d },
      });
      left = x + r.w + wall;
      remaining -= r.w + wall;
    }
    z += rowDepths[i] + wall;
  });

  return { rooms: placed, width, depth };
}

// --- Land plots ---

/** Scene size of the master layout image (16:9, like the overhead picture). */
export const LAND_WIDTH = 96;
export const LAND_DEPTH = 54;

export interface PlacedPlot {
  plot: LandPlotItemDTO;
  rect: Rect;
  /** True when the plot isn't marked on the overhead map, so its spot is only indicative. */
  approximate: boolean;
}

function percentToRect(x: number, y: number, w: number, h: number): Rect {
  return {
    x: ((x + w / 2) / 100 - 0.5) * LAND_WIDTH,
    z: ((y + h / 2) / 100 - 0.5) * LAND_DEPTH,
    w: (w / 100) * LAND_WIDTH,
    d: (h / 100) * LAND_DEPTH,
  };
}

/** Splits plots the same way everywhere: those drawn on the overhead image, and the rest. */
export function splitPlotsByMap(
  plots: LandPlotItemDTO[],
  overheadImageUrl: string
): { onMap: LandPlotItemDTO[]; offMap: LandPlotItemDTO[] } {
  const onMap = plots.filter((p) => p.targetImageUrl === overheadImageUrl);
  if (onMap.length === 0) return { onMap: plots, offMap: [] };
  return {
    onMap,
    offMap: plots.filter((p) => p.targetImageUrl !== overheadImageUrl),
  };
}

export function layoutPlots(
  plots: LandPlotItemDTO[],
  overheadImageUrl: string
): PlacedPlot[] {
  const { onMap, offMap } = splitPlotsByMap(plots, overheadImageUrl);
  const placed: PlacedPlot[] = onMap.map((p) => ({
    plot: p,
    approximate: false,
    rect: percentToRect(p.xPercent, p.yPercent, p.widthPercent, p.heightPercent),
  }));
  if (offMap.length === 0) return placed;

  // Free spots that line up with existing rows and columns come first.
  const slots = onMap
    .flatMap((row) =>
      onMap.map((col) =>
        percentToRect(col.xPercent, row.yPercent, col.widthPercent, row.heightPercent)
      )
    )
    .sort((a, b) => b.z - a.z || a.x - b.x);

  offMap.forEach((plot) => {
    let rect = slots.find((s) => placed.every((p) => !rectsOverlap(s, p.rect)));
    if (!rect) {
      const bottom = Math.max(...placed.map((p) => p.rect.z + p.rect.d / 2));
      const base = placed[0].rect;
      rect = { x: 0, z: bottom + base.d / 2 + 2, w: base.w, d: base.d };
    }
    placed.push({ plot, rect, approximate: true });
  });
  return placed;
}

export interface StreetLayout {
  roads: Rect[];
  park: Rect | null;
  bounds: Rect;
}

/** Finds the empty bands between merged [start, end] intervals. */
function gapsBetween(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const gaps: Array<[number, number]> = [];
  let end = sorted[0]?.[1] ?? 0;
  for (const [s, e] of sorted.slice(1)) {
    if (s > end) gaps.push([end, s]);
    end = Math.max(end, e);
  }
  return gaps;
}

/** Roads only use space the plots leave free, so moving a plot in admin moves the roads. */
export function layoutStreets(placed: PlacedPlot[]): StreetLayout {
  const road = 3;
  const margin = 1;
  const rects = placed.map((p) => p.rect);
  const edge = (pick: (r: Rect) => number, fn: typeof Math.min, fallback: number) =>
    rects.length ? fn(...rects.map(pick)) : fallback;
  const x0 = edge((r) => r.x - r.w / 2, Math.min, -20) - margin;
  const x1 = edge((r) => r.x + r.w / 2, Math.max, 20) + margin;
  const z0 = edge((r) => r.z - r.d / 2, Math.min, -12) - margin;
  const z1 = edge((r) => r.z + r.d / 2, Math.max, 12) + margin;

  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const fullW = x1 - x0 + road * 2;
  const fullD = z1 - z0 + road * 2;
  const roads: Rect[] = [
    { x: cx, z: z0 - road / 2, w: fullW, d: road },
    { x: cx, z: z1 + road / 2, w: fullW, d: road },
    { x: x0 - road / 2, z: cz, w: road, d: fullD },
    { x: x1 + road / 2, z: cz, w: road, d: fullD },
  ];

  const xGaps = gapsBetween(rects.map((r) => [r.x - r.w / 2, r.x + r.w / 2]));
  const widest = xGaps.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  const avenue =
    widest && widest[1] - widest[0] >= road + margin
      ? { x: (widest[0] + widest[1]) / 2, z: cz, w: road, d: z1 - z0 }
      : null;

  let park: Rect | null = null;
  const zGaps = gapsBetween(rects.map((r) => [r.z - r.d / 2, r.z + r.d / 2]));
  for (const [a, b] of zGaps) {
    const size = b - a;
    if (size < road + margin) continue;
    if (size >= road * 2 + 5 && !park) {
      roads.push({ x: cx, z: a + 0.5 + road / 2, w: x1 - x0, d: road });
      roads.push({ x: cx, z: b - 0.5 - road / 2, w: x1 - x0, d: road });
      park = { x: cx, z: (a + b) / 2, w: x1 - x0 - 2, d: size - road * 2 - 2 };
    } else {
      roads.push({ x: cx, z: (a + b) / 2, w: x1 - x0, d: road });
    }
  }
  if (avenue) {
    // The avenue stops at the park instead of cutting through it.
    if (park) {
      const top = park.z - park.d / 2;
      const bottom = park.z + park.d / 2;
      roads.push({ x: avenue.x, z: (z0 + top) / 2, w: road, d: top - z0 });
      roads.push({ x: avenue.x, z: (bottom + z1) / 2, w: road, d: z1 - bottom });
    } else {
      roads.push(avenue);
    }
  }
  return { roads, park, bounds: { x: cx, z: cz, w: fullW, d: fullD } };
}
