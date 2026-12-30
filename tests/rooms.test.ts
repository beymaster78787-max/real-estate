import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { buildDefaultApartmentFloors } from "../src/lib/seed-data";

test("each room on a floor has its own video, and the file exists", () => {
  for (const floor of buildDefaultApartmentFloors("p", 1)) {
    const videos = floor.rooms.map((r) => r.roomScrollVideoUrl!);
    assert.equal(new Set(videos).size, floor.rooms.length);
    for (const v of videos) assert.ok(existsSync(`public${v}`), v);
  }
});
