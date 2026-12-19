import { diff, valid } from "semver";
import type { DependencyCandidate, UpdateRisk } from "../types.js";

const RISK_ORDER: Record<UpdateRisk, number> = { patch: 0, minor: 1, major: 2 };

export function classifyUpdate(currentVersion: string, targetVersion: string): UpdateRisk {
  const current = valid(currentVersion);
  const target = valid(targetVersion);
  if (!current || !target) throw new Error(`Cannot classify invalid versions: ${currentVersion} -> ${targetVersion}`);
  const change = diff(current, target);
  if (change === "patch" || change === "prepatch") return "patch";
  if (change === "minor" || change === "preminor") return "minor";
  return "major";
}

export function orderCandidates(candidates: readonly DependencyCandidate[]): DependencyCandidate[] {
  return [...candidates].sort((left, right) =>
    RISK_ORDER[left.risk] - RISK_ORDER[right.risk]
    || left.dependencyType.localeCompare(right.dependencyType)
    || left.name.localeCompare(right.name)
    || left.latestVersion.localeCompare(right.latestVersion));
}
