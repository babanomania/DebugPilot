import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ deletedRows: [] as Array<{ id: string }>, lastWhereArgs: null as unknown }));

vi.mock("./db/client.js", () => ({
  db: {
    delete: () => ({
      where: (whereArgs: unknown) => {
        state.lastWhereArgs = whereArgs;
        return {
          returning: async () => state.deletedRows
        };
      }
    })
  }
}));

const { sweepOrphanReports } = await import("./orphanSweep.js");

describe("sweepOrphanReports", () => {
  it("returns the count of deleted rows", async () => {
    state.deletedRows = [{ id: "r1" }, { id: "r2" }];
    const count = await sweepOrphanReports(new Date("2026-01-01T00:20:00.000Z"));
    expect(count).toBe(2);
  });

  it("returns 0 when nothing is orphaned (negative case)", async () => {
    state.deletedRows = [];
    const count = await sweepOrphanReports(new Date("2026-01-01T00:20:00.000Z"));
    expect(count).toBe(0);
  });
});
