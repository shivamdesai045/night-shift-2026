import { describe, expect, it, vi } from "vitest";
import { UpdaterAgent } from "../src/agents/updater.js";
import { GatekeeperAgent } from "../src/agents/gatekeeper.js";
import type { DependencyCandidate, GuardVerdictRecord, StageRecord } from "../src/types.js";
import type { GitAdapter } from "../src/integrations/git-adapter.js";
import type { TirionAdapter } from "../src/integrations/tirion-adapter.js";
import type { SonarQubeAdapter } from "../src/integrations/sonar-adapter.js";
import type { GithubAdapter } from "../src/integrations/github-adapter.js";
import type { TestRunner } from "../src/agents/updater.js";

const candidate: DependencyCandidate = { name: "demo", currentVersion: "1.0.0", wantedVersion: "1.0.1", latestVersion: "1.0.1", dependencyType: "dependencies", risk: "patch", metadataUrls: [] };
const safe: GuardVerdictRecord = { verdict: "SAFE", reasons: [], checks: [], evaluatedAt: "2026-01-01T00:00:00Z" };

function stageRecorder(stages: StageRecord[]) { return { recordStage: async (record: StageRecord) => { stages.push(record); return {} as never; } }; }

describe("Updater and Gatekeeper", () => {
  it("updates one package, commits locally, and runs tests", async () => {
    const stages: StageRecord[] = [];
    const git: GitAdapter = { createBranch: vi.fn(), hasMeaningfulDiff: vi.fn().mockResolvedValue(true), commit: vi.fn().mockResolvedValue("commit-1"), revertBranch: vi.fn(), push: vi.fn() };
    const tirion: TirionAdapter = { update: vi.fn().mockResolvedValue({ exitCode: 0, stdout: "updated", stderr: "" }) };
    const tests: TestRunner = { run: vi.fn().mockResolvedValue({ passed: true, output: "tests passed" }) };
    const updater = new UpdaterAgent(stageRecorder(stages), git, tirion, tests, "main", () => "2026-01-01T00:00:00Z");
    const result = await updater.update("run-1", "C:/repo", candidate, safe);
    expect(result.branch).toBe("dependency-night-watch/demo/run-1");
    expect(git.createBranch).toHaveBeenCalledWith(result.branch, "main", "C:/repo");
    expect(git.commit).toHaveBeenCalledTimes(1);
    expect(stages.map((stage) => stage.stage)).toEqual(["branch_made", "tirion_done", "tests_passed"]);
  });

  it("refuses a non-SAFE package before branch creation", async () => {
    const git: GitAdapter = { createBranch: vi.fn(), hasMeaningfulDiff: vi.fn(), commit: vi.fn(), revertBranch: vi.fn(), push: vi.fn() };
    const updater = new UpdaterAgent(stageRecorder([]), git, {} as TirionAdapter, {} as TestRunner, "main");
    await expect(updater.update("run-1", "C:/repo", candidate, { ...safe, verdict: "CAUTION" })).rejects.toThrow("SAFE");
    expect(git.createBranch).not.toHaveBeenCalled();
  });

  it("reverts a failed SonarQube gate and never pushes", async () => {
    const stages: StageRecord[] = [];
    const sonar: SonarQubeAdapter = { analyze: vi.fn().mockResolvedValue("task-1"), waitForGate: vi.fn().mockResolvedValue({ passed: false, status: "ERROR", reason: "quality gate failed" }) };
    const git: GitAdapter = { createBranch: vi.fn(), hasMeaningfulDiff: vi.fn(), commit: vi.fn(), revertBranch: vi.fn().mockResolvedValue("revert-1"), push: vi.fn() };
    const github: GithubAdapter = { findExisting: vi.fn(), create: vi.fn() };
    const gatekeeper = new GatekeeperAgent(stageRecorder(stages), sonar, git, github, { allowExternalSideEffects: true, baseBranch: "main" }, () => "2026-01-01T00:00:00Z");
    await gatekeeper.gate("run-1", "C:/repo", candidate, "dependency-night-watch/demo/run-1", true);
    expect(git.revertBranch).toHaveBeenCalled();
    expect(git.push).not.toHaveBeenCalled();
    expect(stages.at(-1)?.stage).toBe("reverted");
  });

  it("does not push or open a real PR when external effects are disabled", async () => {
    const sonar: SonarQubeAdapter = { analyze: vi.fn().mockResolvedValue("task-1"), waitForGate: vi.fn().mockResolvedValue({ passed: true, status: "OK", reason: "passed" }) };
    const git: GitAdapter = { createBranch: vi.fn(), hasMeaningfulDiff: vi.fn(), commit: vi.fn(), revertBranch: vi.fn(), push: vi.fn() };
    const github: GithubAdapter = { findExisting: vi.fn(), create: vi.fn() };
    const gatekeeper = new GatekeeperAgent(stageRecorder([]), sonar, git, github, { allowExternalSideEffects: false, baseBranch: "main" });
    await expect(gatekeeper.gate("run-1", "C:/repo", candidate, "branch", true)).resolves.toBeUndefined();
    expect(git.push).not.toHaveBeenCalled();
    expect(github.create).not.toHaveBeenCalled();
  });
});
