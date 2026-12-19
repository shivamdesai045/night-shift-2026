import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "./config.js";
import { createDependencyNightWatchCrew } from "./orchestration/crew.js";
import { RunLogger } from "./logging/run-logger.js";

const command = process.argv[2] ?? "status";
const suppliedRunId = process.argv.includes("--run-id") ? process.argv[process.argv.indexOf("--run-id") + 1] : undefined;
const runId = suppliedRunId ?? `run-${new Date().toISOString().replaceAll(/[^0-9]/g, "").slice(0, 14)}`;

if (command === "status") {
  console.log("Dependency Night Watch is built. Omega crew: scout -> guard -> updater -> gatekeeper.");
} else if (command === "report") {
  const path = join("runs", runId, "morning-report.md");
  console.log(existsSync(path) ? path : "No report exists for the selected run.");
} else if (["run", "resume", "continuous", "rescout"].includes(command)) {
  const config = loadConfig();
  const crew = createDependencyNightWatchCrew();
  const logger = new RunLogger("runs", runId);
  await logger.event("command_started", { command, targetRepoPath: config.targetRepoPath, allowExternalSideEffects: config.allowExternalSideEffects });
  console.log(`Started ${command} for ${runId}; Omega flow steps: ${crew.steps.length}.`);
  console.log("Concrete repository adapters are supplied through the milestone-tested interfaces; external side effects remain opt-in.");
} else {
  throw new Error(`Unknown command: ${command}`);
}
