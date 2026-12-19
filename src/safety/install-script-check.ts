import type { GuardCheckResult } from "../types.js";

export function checkInstallScripts(scripts: Record<string, string> | undefined): GuardCheckResult {
  if (!scripts) return { check: "install-scripts", status: "unavailable", reasons: ["Package scripts were unavailable"], evidence: [] };
  const risky = ["preinstall", "install", "postinstall"].filter((name) => typeof scripts[name] === "string");
  if (risky.length > 0) return { check: "install-scripts", status: "caution", reasons: [`Lifecycle scripts present: ${risky.join(", ")}`], evidence: risky };
  return { check: "install-scripts", status: "pass", reasons: [], evidence: [] };
}
