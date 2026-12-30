import { test } from "node:test";
import assert from "node:assert/strict";

// An address nothing listens on, set before the data layer loads so no real database is used.
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test?connect_timeout=2";
(process.env as Record<string, string>).NODE_ENV = "production";
console.error = () => {};

test("admin saves fail loudly when the database is unreachable", async () => {
  const db = await import("../src/lib/data-service");
  const { NotSavedError, saveErrorResponse } = await import("../src/lib/save-errors");
  const settings = await db.getSiteSettings();
  const floor = (await db.listProperties()).flatMap((p) => p.floors)[0];

  const attempts: Record<string, () => Promise<unknown>> = {
    updateFloor: () => db.updateApartmentFloor(floor.id, { label: "Changed" }),
    deleteFloor: () => db.deleteApartmentFloor(floor.id),
    updateRoom: () => db.updateUnitRoom(floor.rooms[0].id, { status: "sold" }),
    deleteRoom: () => db.deleteUnitRoom(floor.rooms[0].id),
    updateProperty: () => db.updatePropertyFields(floor.propertyId, { title: "Changed" }),
    deleteProperty: () => db.deleteProperty(floor.propertyId),
    updatePlot: () => db.updateLandPlot("any", { status: "sold" }),
    deletePlot: () => db.deleteLandPlot("any"),
    updateInquiry: () => db.updateInquiry("any", { status: "resolved" }),
    updateSettings: () => db.updateSiteSettings(settings),
  };
  for (const [name, attempt] of Object.entries(attempts)) {
    await assert.rejects(attempt, NotSavedError, name);
  }

  const after = (await db.listProperties()).flatMap((p) => p.floors)[0];
  assert.equal(after.label, floor.label, "a failed save must not appear to have worked");

  const res = saveErrorResponse(new NotSavedError(), "Failed");
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /not saved/i);
});
