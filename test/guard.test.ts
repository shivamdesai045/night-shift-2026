import { describe, expect, it, vi } from "vitest";
import { GuardAgent, aggregateVerdict, GUARD_AGENT_SPEC } from "../src/agents/guard.js";
import type { DependencyCandidate, StageRecord } from "../src/types.js";

const candidate: DependencyCandidate = {
  name: "safe-package",
  currentVersion: "1.0.0",
  wantedVersion: "1.0.1",
  latestVersion: "1.0.1",
  dependencyType: "dependencies",
  risk: "patch",
  metadataUrls: ["https://registry.npmjs.org/safe-package"]
};

describe("GuardAgent", () => {
  it("returns SAFE and persists guard_cleared only when every check passes", async () => {
    const stages: StageRecord[] = [];
    const guard = new GuardAgent({ recordStage: async (record) => { stages.push(record); return {} as never; } }, { allowlist: ["registry.npmjs.org"], blocklist: [] }, () => "2026-01-15T00:00:00Z");
    const result = await guard.evaluate("run-1", {
      candidate,
      urls: ["https://registry.npmjs.org/safe-package"],
      vulnerabilities: [],
      publishedAt: "2025-01-01T00:00:00Z",
      maintainers: ["same"],
      previousMaintainers: ["same"],
      scripts: {},
      fetchedTexts: ["ordinary changelog"],
      popularPackages: ["lodash"]
    });
    expect(result.verdict).toBe("SAFE");
    expect(stages.at(0)?.stage).toBe("guard_cleared");
  });

  it("defaults unavailable checks to CAUTION and records the skip", async () => {
    const stages: StageRecord[] = [];
    const guard = new GuardAgent({ recordStage: async (record) => { stages.push(record); return {} as never; } }, { allowlist: ["registry.npmjs.org"], blocklist: [] });
    const result = await guard.evaluate("run-1", { candidate, urls: [], popularPackages: [] });
    expect(result.verdict).toBe("CAUTION");
    expect(stages.at(0)?.stage).toBe("guard_skipped");
  });

  it("aggregates blocked before caution and safe", () => {
    expect(aggregateVerdict([{ check: "a", status: "pass", reasons: [], evidence: [] }])).toBe("SAFE");
    expect(aggregateVerdict([{ check: "a", status: "unavailable", reasons: ["missing"], evidence: [] }])).toBe("CAUTION");
    expect(aggregateVerdict([{ check: "a", status: "blocked", reasons: ["bad"], evidence: [] }])).toBe("BLOCKED");
    expect(GUARD_AGENT_SPEC.id).toBe("guard");
  });
});
