import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RunLogger } from "../src/logging/run-logger.js";

describe("RunLogger", () => {
  it("writes timestamped redacted events and reports under tracked runs", async () => {
    const root = await mkdtemp(join(tmpdir(), "dependency-night-watch-runs-"));
    try {
      const logger = new RunLogger(root, "run-1", () => "2026-01-01T00:00:00.000Z");
      await logger.event("secret_test", { token: "abc", text: "Bearer xyz" });
      const reportPath = await logger.report({ status: "complete", cycles: 1, discovered: 1, guardCleared: ["safe"], caution: [], blocked: [], pullRequests: [], failures: [], note: "done" });
      const events = await readFile(join(root, "run-1", "events.jsonl"), "utf8");
      const report = await readFile(reportPath, "utf8");
      expect(events).toContain("[REDACTED]");
      expect(events).not.toContain("abc");
      expect(report).toContain("Dependency Night Watch report: run-1");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
