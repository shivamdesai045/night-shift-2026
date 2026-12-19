import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryMemoryStore } from "@future-agi/omega-memory";
import { describe, expect, it } from "vitest";
import { OmegaCheckpointStore } from "../src/state/omega-checkpoint-store.js";

describe("OmegaCheckpointStore", () => {
  it("uses Omega's durable memory store for stage records", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dependency-night-watch-"));
    try {
      const memoryStore = new InMemoryMemoryStore();
      const store = new OmegaCheckpointStore({
        workflowStorePath: join(directory, "workflow-runs.json"),
        memoryStorePath: join(directory, "memory.json"),
        memoryStore
      });
      await store.recordStage({
        runId: "run-1",
        packageKey: "lodash@4.17.21->4.17.22",
        stage: "queued",
        at: "2026-01-01T00:00:00.000Z",
        payload: { risk: "patch" }
      });

      const restarted = new OmegaCheckpointStore({
        workflowStorePath: join(directory, "workflow-runs.json"),
        memoryStorePath: join(directory, "memory.json"),
        memoryStore
      });
      await expect(restarted.listStageRecords()).resolves.toEqual([
        {
          runId: "run-1",
          packageKey: "lodash@4.17.21->4.17.22",
          stage: "queued",
          at: "2026-01-01T00:00:00.000Z",
          payload: { risk: "patch" }
        }
      ]);
      expect(restarted.checkpointer.durability).toBe("sync");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("returns no workflow state before a thread has run", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dependency-night-watch-"));
    try {
      const store = new OmegaCheckpointStore({
        workflowStorePath: join(directory, "workflow-runs.json"),
        memoryStorePath: join(directory, "memory.json")
      });
      await expect(store.latestWorkflowState("thread-1")).resolves.toBeUndefined();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
