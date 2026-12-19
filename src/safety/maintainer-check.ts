import type { GuardCheckResult } from "../types.js";

export function checkMaintainerChanges(current: readonly string[] | undefined, previous: readonly string[] | undefined): GuardCheckResult {
  if (!current || !previous) return { check: "maintainer-changes", status: "unavailable", reasons: ["Maintainer history was unavailable"], evidence: [] };
  const before = new Set(previous.map((value) => value.toLowerCase()));
  const changed = current.filter((value) => !before.has(value.toLowerCase()));
  if (changed.length > 0) return { check: "maintainer-changes", status: "caution", reasons: [`New maintainer(s): ${changed.join(", ")}`], evidence: changed };
  return { check: "maintainer-changes", status: "pass", reasons: [], evidence: current };
}
