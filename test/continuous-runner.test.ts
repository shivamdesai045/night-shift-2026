import { describe, expect, it, vi } from "vitest";
import { ContinuousRunner } from "../src/orchestration/continuous-runner.js";
import type { CycleSummary } from "../src/orchestration/continuous-runner.js";
import type { MorningReport, RunLogger } from "../src/logging/run-logger.js";

const summary: CycleSummary = { discovered: 1, guardCleared: ["safe"], caution: ["caution"], blocked: ["blocked"], pullRequests: ["pr-1"], failures: [] };

describe("ContinuousRunner", () => {
  it("runs bounded cycles, sleeps between them, and commits evidence", async () => {
    const events: string[] = [];
    const logger = { runId: "run-1", event: vi.fn(async (event: string) => { events.push(event); }), report: vi.fn() } as unknown as RunLogger;
    const sleep = vi.fn(async () => undefined);
    const commit = vi.fn(async () => undefined);
    const cycle = vi.fn(async () => summary);
    const report = vi.fn(async () => "runs/run-1/morning-report.md");
    const runner = new ContinuousRunner(cycle, logger, { intervalMs: 1, maxCycles: 2, sleep, commitEvidence: { commit } }, report);
    const result = await runner.run();
    expect(cycle).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledTimes(3);
    expect(report).toHaveBeenCalledOnce();
    expect(result.discovered).toBe(2);
    expect(events).toContain("continuous_started");
  });

  it("reports an honest partial status when stopped", async () => {
    let runner!: ContinuousRunner;
    const logger = { runId: "run-1", event: vi.fn(async () => undefined), report: vi.fn() } as unknown as RunLogger;
    const cycle = vi.fn(async () => { runner.stop(); return { ...summary, failures: ["stopped"] }; });
    const report = vi.fn(async (value: MorningReport) => { expect(value.status).toBe("partial"); return "report"; });
    runner = new ContinuousRunner(cycle, logger, { intervalMs: 1, maxCycles: 5 }, report);
    await runner.run();
    expect(cycle).toHaveBeenCalledOnce();
  });
});
