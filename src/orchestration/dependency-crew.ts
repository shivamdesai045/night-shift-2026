import { checkUrl } from "../safety/url-policy-check.js";
import { packageKey, ScoutAgent } from "../agents/scout.js";
import { GuardAgent } from "../agents/guard.js";
import { UpdaterAgent } from "../agents/updater.js";
import { GatekeeperAgent } from "../agents/gatekeeper.js";
import type { DependencyCandidate, GuardVerdictRecord, StageRecord } from "../types.js";
import type { NpmAdapter } from "../integrations/npm-adapter.js";
import type { GitAdapter } from "../integrations/git-adapter.js";
import type { TirionAdapter } from "../integrations/tirion-adapter.js";
import type { TestRunner } from "../agents/updater.js";
import type { SonarQubeAdapter } from "../integrations/sonar-adapter.js";
import type { GithubAdapter } from "../integrations/github-adapter.js";
import { OmegaCheckpointStore } from "../state/omega-checkpoint-store.js";
import { createDependencyNightWatchCrew } from "./crew.js";
import type { CycleSummary } from "./continuous-runner.js";

export interface DependencyCrewOptions {
  readonly runId: string;
  readonly repositoryPath: string;
  readonly baseBranch: string;
  readonly allowlist: readonly string[];
  readonly blocklist: readonly string[];
  readonly allowExternalSideEffects: boolean;
  readonly rescout?: boolean;
}

export class DependencyCrewRuntime {
  private readonly flow = createDependencyNightWatchCrew();
  private readonly scout: ScoutAgent;
  private guard: GuardAgent;
  private updater: UpdaterAgent;
  private gatekeeper: GatekeeperAgent;
  private readonly npm: NpmAdapter;
  private readonly git: GitAdapter;
  private readonly tirion: TirionAdapter;
  private readonly tests: TestRunner;
  private readonly sonar: SonarQubeAdapter;
  private readonly github: GithubAdapter;

  constructor(
    private readonly store: OmegaCheckpointStore,
    npm: NpmAdapter,
    git: GitAdapter,
    tirion: TirionAdapter,
    tests: TestRunner,
    sonar: SonarQubeAdapter,
    github: GithubAdapter,
    private readonly now: () => string = () => new Date().toISOString()
  ) {
    this.npm = npm;
    this.git = git;
    this.tirion = tirion;
    this.tests = tests;
    this.sonar = sonar;
    this.github = github;
    this.scout = new ScoutAgent(npm, store);
    this.guard = new GuardAgent(store, { allowlist: allowlistFallback(), blocklist: [] });
    this.updater = new UpdaterAgent(store, git, tirion, tests, "main");
    this.gatekeeper = new GatekeeperAgent(store, sonar, git, github, { allowExternalSideEffects: false, baseBranch: "main" });
  }

  configure(policy: { allowlist: readonly string[]; blocklist: readonly string[]; baseBranch: string; allowExternalSideEffects: boolean }): void {
    // The agent instances are intentionally constructed with immutable adapters; runtime policy is applied by the factory below.
    this.policy = policy;
    this.updater = new UpdaterAgent(this.store, this.git, this.tirion, this.tests, policy.baseBranch);
    this.gatekeeper = new GatekeeperAgent(this.store, this.sonar, this.git, this.github, { allowExternalSideEffects: policy.allowExternalSideEffects, baseBranch: policy.baseBranch });
    this.guard = new GuardAgent(this.store, { allowlist: policy.allowlist, blocklist: policy.blocklist });
  }

  private policy: { allowlist: readonly string[]; blocklist: readonly string[]; baseBranch: string; allowExternalSideEffects: boolean } = { allowlist: ["registry.npmjs.org", "api.osv.dev", "github.com"], blocklist: [], baseBranch: "main", allowExternalSideEffects: false };
  async run(options: DependencyCrewOptions): Promise<CycleSummary> {
    this.configure({ allowlist: options.allowlist, blocklist: options.blocklist, baseBranch: options.baseBranch, allowExternalSideEffects: options.allowExternalSideEffects });
    const threadId = `dependency-night-watch:${options.runId}`;
    const workflowState = await this.store.latestWorkflowState(threadId);
    if (!workflowState || workflowState.status !== "succeeded") {
      await this.flow.app.runWorkflow(this.flow.workflow, JSON.stringify({ runId: options.runId, repositoryPath: options.repositoryPath }), {
        threadId,
        checkpointer: this.store.checkpointer,
        maxSupersteps: 4
      });
    }

    const existingRecords = await this.store.listStageRecords(options.runId);
    const candidates = options.rescout || existingRecords.length === 0 ? await this.scout.discoverAndQueue(options.runId, options.repositoryPath) : candidatesFromRecords(existingRecords);
    const records = await this.store.listStageRecords(options.runId);
    const summaries: CycleSummary = { discovered: candidates.length, guardCleared: [], caution: [], blocked: [], pullRequests: [], failures: [] };
    for (const candidate of candidates) {
      const history = recordsFor(records, packageKey(candidate));
      const latest = highestStage(history);
      if (latest && ["pr_opened", "reverted", "failed", "blocked", "guard_skipped", "not_actionable"].includes(latest.stage)) {
        if (latest.stage === "blocked") summaries.blocked.push(candidate.name);
        if (latest.stage === "guard_skipped") summaries.caution.push(candidate.name);
        continue;
      }
      try {
        const guardRecord = await this.guardCandidate(options, candidate, history);
        if (guardRecord.verdict !== "SAFE") {
          (guardRecord.verdict === "BLOCKED" ? summaries.blocked : summaries.caution).push(candidate.name);
          continue;
        }
        summaries.guardCleared.push(candidate.name);
        const current = highestStage((await this.store.listStageRecords(options.runId)).filter((item) => item.packageKey === packageKey(candidate)));
        const payload = current?.payload ?? {};
        const update = await this.updater.update(options.runId, options.repositoryPath, candidate, guardRecord, {
          stage: current?.stage ?? "guard_cleared",
          branch: typeof payload.branch === "string" ? payload.branch : undefined,
          updateCommit: typeof payload.updateCommit === "string" ? payload.updateCommit : undefined,
          testOutput: typeof payload.output === "string" ? payload.output : undefined
        });
        const gate = await this.gatekeeper.gate(options.runId, options.repositoryPath, candidate, update.branch, true, { stage: highestStage((await this.store.listStageRecords(options.runId)).filter((item) => item.packageKey === packageKey(candidate)))?.stage ?? "tests_passed" });
        if (gate) summaries.pullRequests.push(gate.url);
      } catch (error) {
        summaries.failures.push(`${candidate.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return summaries;
  }

  private async guardCandidate(options: DependencyCrewOptions, candidate: DependencyCandidate, history: readonly StageRecord[]): Promise<GuardVerdictRecord> {
    const prior = history.find((item) => item.stage === "guard_cleared" || item.stage === "guard_skipped" || item.stage === "blocked");
    if (prior && prior.payload.guard && typeof prior.payload.guard === "object") return prior.payload.guard as GuardVerdictRecord;
    const url = `https://registry.npmjs.org/${encodeURIComponent(candidate.name)}`;
    const urlChecks = checkUrl(url, options.allowlist, options.blocklist);
    if (urlChecks.some((check) => check.status === "blocked")) return this.guard.evaluate(options.runId, { candidate, urls: [url], popularPackages: [] });
    const metadata = await this.npm.metadata?.(candidate.name, options.repositoryPath);
    return this.guard.evaluate(options.runId, { candidate, urls: [url], popularPackages: [], ...metadata });
  }
}

function recordsFor(records: readonly StageRecord[], key: string): StageRecord[] { return records.filter((record) => record.packageKey === key); }
function highestStage(records: readonly StageRecord[]): StageRecord | undefined {
  const order = ["queued", "guard_skipped", "blocked", "guard_cleared", "branch_made", "tirion_done", "tests_passed", "sonar_passed", "pr_opened", "reverted", "failed", "not_actionable"];
  return [...records].sort((left, right) => order.indexOf(right.stage) - order.indexOf(left.stage)).at(0);
}
function candidatesFromRecords(records: readonly StageRecord[]): DependencyCandidate[] {
  const values = new Map<string, DependencyCandidate>();
  for (const record of records) if (record.stage === "queued" && record.payload.candidate && typeof record.payload.candidate === "object") values.set(record.packageKey, record.payload.candidate as DependencyCandidate);
  return [...values.values()];
}
function allowlistFallback(): readonly string[] { return ["registry.npmjs.org", "api.osv.dev", "github.com"]; }
