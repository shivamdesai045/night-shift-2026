export const UPDATE_STAGES = [
  "queued",
  "guard_cleared",
  "branch_made",
  "tirion_done",
  "tests_passed",
  "sonar_passed",
  "pr_opened"
] as const;

export type UpdateStage = (typeof UPDATE_STAGES)[number];
export type TerminalStatus = "guard_skipped" | "blocked" | "reverted" | "failed" | "not_actionable";

export interface StageRecord {
  readonly runId: string;
  readonly packageKey: string;
  readonly stage: UpdateStage | TerminalStatus;
  readonly at: string;
  readonly payload: Record<string, unknown>;
}

export type UpdateRisk = "patch" | "minor" | "major";

export interface DependencyCandidate {
  readonly name: string;
  readonly currentVersion: string;
  readonly wantedVersion: string;
  readonly latestVersion: string;
  readonly dependencyType: "dependencies" | "devDependencies" | "optionalDependencies" | "peerDependencies" | "unknown";
  readonly risk: UpdateRisk;
  readonly metadataUrls: readonly string[];
}
