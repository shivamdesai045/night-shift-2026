import { describe, expect, it, vi } from "vitest";
import { ScoutAgent } from "../src/agents/scout.js";
import type { NpmAdapter } from "../src/integrations/npm-adapter.js";
import type { StageRecord } from "../src/types.js";

describe("ScoutAgent", () => {
  it("normalizes, orders, and checkpoints outdated packages", async () => {
    const npm: NpmAdapter = {
      outdated: vi.fn().mockResolvedValue([
        { name: "major", current: "1.0.0", wanted: "1.0.0", latest: "2.0.0", dependencyType: "dependencies" },
        { name: "patch", current: "1.0.0", wanted: "1.0.1", latest: "1.0.1", dependencyType: "devDependencies" }
      ])
    };
    const stages: StageRecord[] = [];
    const scout = new ScoutAgent(npm, { recordStage: async (record) => { stages.push(record); return {} as never; } }, () => "2026-01-01T00:00:00.000Z");

    const result = await scout.discoverAndQueue("run-1", "C:/target");

    expect(result.map((candidate) => candidate.name)).toEqual(["patch", "major"]);
    expect(stages.map((stage) => stage.stage)).toEqual(["queued", "queued"]);
    expect(stages[0]?.packageKey).toBe("patch@1.0.0->1.0.1");
    expect(npm.outdated).toHaveBeenCalledWith("C:/target");
  });
});
