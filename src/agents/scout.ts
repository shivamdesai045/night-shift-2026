import type { AgentSpec } from "@future-agi/omega-core";
import type { DependencyCandidate, UpdateRisk } from "../types.js";
import { OmegaCheckpointStore } from "../state/omega-checkpoint-store.js";
import { classifyUpdate, orderCandidates } from "../policies/queue-order.js";
import type { NpmAdapter, RawOutdatedPackage } from "../integrations/npm-adapter.js";

export const SCOUT_AGENT_SPEC: AgentSpec = {
  id: "scout",
  name: "Scout",
  instructions: "Find outdated npm packages, classify their update risk, and hand a deterministic queue to Guard.",
  model: "echo",
  tools: []
};

export class ScoutAgent {
  readonly agentId = SCOUT_AGENT_SPEC.id;

  constructor(
    private readonly npm: NpmAdapter,
    private readonly checkpoints: Pick<OmegaCheckpointStore, "recordStage">,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  async discoverAndQueue(runId: string, repositoryPath: string): Promise<DependencyCandidate[]> {
    const raw = await this.npm.outdated(repositoryPath);
    const candidates = orderCandidates(raw.map((entry) => this.normalize(entry)));
    for (const candidate of candidates) {
      await this.checkpoints.recordStage({
        runId,
        packageKey: packageKey(candidate),
        stage: "queued",
        at: this.now(),
        payload: { candidate }
      });
    }
    return candidates;
  }

  private normalize(entry: RawOutdatedPackage): DependencyCandidate {
    const latestVersion = entry.latest || entry.wanted;
    const risk = classifyUpdate(entry.current, latestVersion);
    return {
      name: entry.name,
      currentVersion: entry.current,
      wantedVersion: entry.wanted || latestVersion,
      latestVersion,
      dependencyType: normalizeDependencyType(entry.dependencyType),
      risk,
      metadataUrls: entry.metadataUrls ?? []
    };
  }
}

export function packageKey(candidate: DependencyCandidate): string {
  return `${candidate.name}@${candidate.currentVersion}->${candidate.latestVersion}`;
}

function normalizeDependencyType(value: string | undefined): DependencyCandidate["dependencyType"] {
  if (value === "dependencies" || value === "devDependencies" || value === "optionalDependencies" || value === "peerDependencies") return value;
  return "unknown";
}

export function riskOrder(risk: UpdateRisk): number {
  return risk === "patch" ? 0 : risk === "minor" ? 1 : 2;
}
