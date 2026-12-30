import test from "node:test";
import assert from "node:assert/strict";
import {
  furnitureKind,
  layoutPlots,
  layoutRooms,
  layoutStreets,
  parseDimensions,
  rectsOverlap,
} from "../src/lib/tour3d";
import {
  buildDefaultApartmentFloors,
  buildDefaultLandPlots,
  MEDIA_PATHS,
} from "../src/lib/seed-data";

const rooms = buildDefaultApartmentFloors("p", 1e7)[1].rooms;
const plots = buildDefaultLandPlots("p", 5000, "P");

function assertNoOverlap(items: Array<{ rect: Parameters<typeof rectsOverlap>[0] }>) {
  items.forEach((a, i) =>
    items.slice(i + 1).forEach((b, j) =>
      assert.ok(!rectsOverlap(a.rect, b.rect), `items ${i} and ${i + 1 + j} overlap`)
    )
  );
}

test("parseDimensions reads feet, plain numbers and falls back to area", () => {
  assert.deepEqual(parseDimensions("18' × 14'", 252), { width: 18, depth: 14 });
  assert.deepEqual(parseDimensions("12.5 x 10", 125), { width: 12.5, depth: 10 });
  assert.deepEqual(parseDimensions("Large", 100), { width: 10, depth: 10 });
  assert.deepEqual(parseDimensions("0 x 0", 0), { width: 10, depth: 10 });
});

test("rooms keep their size, stay inside the floor and never overlap", () => {
  const plan = layoutRooms(rooms);
  assert.equal(plan.rooms.length, rooms.length);
  assertNoOverlap(plan.rooms);
  const living = plan.rooms.find((r) => r.room.roomName === "Living Room")!;
  assert.ok(Math.abs(living.rect.w / living.rect.d - 18 / 14) < 0.001);
  for (const { rect } of plan.rooms) {
    assert.ok(Math.abs(rect.x) + rect.w / 2 <= plan.width / 2 + 1e-6);
    assert.ok(Math.abs(rect.z) + rect.d / 2 <= plan.depth / 2 + 1e-6);
  }
});

test("rooms stacked on the same spot are separated, and no rooms is safe", () => {
  assertNoOverlap(layoutRooms(rooms.map((r) => ({
    ...r,
    roomHotspotCoordsJson: { ...r.roomHotspotCoordsJson, xPercent: 50, yPercent: 50 },
  }))).rooms);
  assert.equal(layoutRooms([]).rooms.length, 0);
  assert.ok(layoutRooms([]).width > 0);
});

test("every plot is placed once without overlap, including off-map plots", () => {
  const placed = layoutPlots(plots, MEDIA_PATHS.landMasterplan);
  assert.equal(placed.length, 10);
  assertNoOverlap(placed);
  assert.deepEqual(
    placed.filter((p) => p.approximate).map((p) => p.plot.plotNumber),
    ["P-09", "P-10"]
  );
});

test("plots with no matching map image all use their own coordinates", () => {
  assert.ok(layoutPlots(plots.slice(0, 8), "/other.jpg").every((p) => !p.approximate));
  assert.deepEqual(layoutPlots([], "/x.jpg"), []);
});

test("streets never run through a plot", () => {
  const placed = layoutPlots(plots, MEDIA_PATHS.landMasterplan);
  const { roads, park } = layoutStreets(placed);
  assert.ok(roads.length >= 4);
  assert.ok(park);
  for (const strip of [...roads, park!])
    for (const p of placed) assert.ok(!rectsOverlap(strip, p.rect));
});

test("furniture follows the room name", () => {
  assert.equal(furnitureKind("Master Bedroom"), "bedroom");
  assert.equal(furnitureKind("Kitchen"), "kitchen");
  assert.equal(furnitureKind("Sky Terrace"), "balcony");
  assert.equal(furnitureKind("Powder Bath"), "bathroom");
  assert.equal(furnitureKind("Study"), "other");
});
