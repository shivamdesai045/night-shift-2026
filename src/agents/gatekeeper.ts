import type { AgentSpec } from "@future-agi/omega-core";
import type { DependencyCandidate } from "../types.js";
import { OmegaCheckpointStore } from "../state/omega-checkpoint-store.js";
import { packageKey } from "./scout.js";
import type { GithubAdapter, PullRequestResult } from "../integrations/github-adapter.js";
import type { GitAdapter } from "../integrations/git-adapter.js";
import type { SonarQubeAdapter } from "../integrations/sonar-adapter.js";

export const GATEKEEPER_AGENT_SPEC: AgentSpec = {
  id: "gatekeeper",
  name: "Gatekeeper",
  instructions: "Require passing tests and SonarQube quality gate before a pull request; otherwise revert and record why.",
  model: "echo",
  tools: []
};

export interface GatekeeperOptions {
  readonly allowExternalSideEffects: boolean;
  readonly baseBranch: string;
}

export class GatekeeperAgent {
  readonly agentId = GATEKEEPER_AGENT_SPEC.id;
  constructor(
    private readonly checkpoints: Pick<OmegaCheckpointStore, "recordStage">,
    private readonly sonar: SonarQubeAdapter,
    private readonly git: GitAdapter,
    private readonly github: GithubAdapter,
    private readonly options: GatekeeperOptions,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  async gate(runId: string, repositoryPath: string, candidate: DependencyCandidate, branch: string, testsPassed: boolean, resume?: { stage: string; taskId?: string }): Promise<PullRequestResult | undefined> {
    const key = packageKey(candidate);
    if (!testsPassed) return this.revert(runId, repositoryPath, key, branch, "tests failed");
    const stageOrder = ["queued", "guard_cleared", "branch_made", "tirion_done", "tests_passed", "sonar_passed", "pr_opened"];
    const atLeast = (stage: string) => stageOrder.indexOf(resume?.stage ?? "tests_passed") >= stageOrder.indexOf(stage);
    const taskId = resume?.taskId ?? (await this.sonar.analyze(repositoryPath));
    const gate = atLeast("sonar_passed") ? { passed: true, status: "RESTORED", reason: "SonarQube gate was already persisted" } : await this.sonar.waitForGate(taskId);
    if (!gate.passed) return this.revert(runId, repositoryPath, key, branch, `SonarQube ${gate.status}: ${gate.reason}`);
    if (!atLeast("sonar_passed")) await this.checkpoints.recordStage({ runId, packageKey: key, stage: "sonar_passed", at: this.now(), payload: { branch, taskId, status: gate.status } });
    if (!this.options.allowExternalSideEffects) return undefined;
    await this.git.push(branch, repositoryPath);
    const existing = await this.github.findExisting(branch, repositoryPath);
    const pullRequest = existing ?? await this.github.create(branch, `chore(deps): update ${candidate.name}`, `Dependency Night Watch update for ${candidate.name}.`, repositoryPath);
    await this.checkpoints.recordStage({ runId, packageKey: key, stage: "pr_opened", at: this.now(), payload: { branch, number: pullRequest.number, url: pullRequest.url } });
    return pullRequest;
  }

  private async revert(runId: string, repositoryPath: string, key: string, branch: string, reason: string): Promise<undefined> {
    const revertCommit = await this.git.revertBranch(branch, this.options.baseBranch, repositoryPath);
    await this.checkpoints.recordStage({ runId, packageKey: key, stage: "reverted", at: this.now(), payload: { branch, reason, revertCommit } });
    return undefined;
  }
}
