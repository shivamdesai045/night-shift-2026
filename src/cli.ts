import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig, type Config } from "./config.js";
import { OmegaCheckpointStore } from "./state/omega-checkpoint-store.js";
import { RunLogger } from "./logging/run-logger.js";
import { ContinuousRunner } from "./orchestration/continuous-runner.js";
import { DependencyCrewRuntime } from "./orchestration/dependency-crew.js";
import { SpawnCommandRunner } from "./integrations/command-runner.js";
import { CommandGitAdapter } from "./integrations/git-adapter.js";
import { CommandNpmAdapter } from "./integrations/npm-adapter.js";
import { HeadlessTirionAdapter } from "./integrations/tirion-adapter.js";
import { CommandTestRunner } from "./integrations/test-runner.js";
import { SonarQubeClient } from "./integrations/sonar-client.js";
import { GhClient } from "./integrations/github-client.js";

const command = process.argv[2] ?? "status";
const suppliedRunId = process.argv.includes("--run-id") ? process.argv[process.argv.indexOf("--run-id") + 1] : undefined;
const config = loadConfig();
process.env.OMEGA_HOME ??= join("state", ".omega");
const stateStore = await OmegaCheckpointStore.open({ workflowStorePath: join("state", "workflow-runs.json"), memoryStorePath: join("state", "memory.sqlite") });

if (command === "status") {
  const records = await stateStore.listStageRecords();
  const runIds = [...new Set(records.map((record) => record.runId))];
  const currentRun = suppliedRunId ?? runIds.at(-1) ?? "none";
  const latestCheckpoint = currentRun === "none" ? undefined : await stateStore.latestWorkflowState(`dependency-night-watch:${currentRun}`);
  console.log(`Current run: ${currentRun}`);
  for (const record of records.filter((item) => item.runId === currentRun)) console.log(`${record.packageKey}: ${record.stage} @ ${record.at}`);
  console.log(`Latest Omega checkpoint: ${latestCheckpoint ? `${latestCheckpoint.checkpointId} (${latestCheckpoint.status})` : "none"}`);
} else if (command === "report") {
  const path = await latestReportPath(suppliedRunId);
  if (!path) console.log("No morning report exists.");
  else console.log(await readFile(path, "utf8"));
} else if (["run", "resume", "continuous", "rescout"].includes(command)) {
  const runId = suppliedRunId ?? (command === "resume" ? await latestRunId(stateStore) : `run-${new Date().toISOString().replaceAll(/[^0-9]/g, "").slice(0, 14)}`);
  if (!runId) throw new Error("resume requires an existing run or --run-id");
  const logger = new RunLogger("runs", runId);
  const runtime = buildRuntime(config, stateStore);
  await logger.event("command_started", { command, targetRepoPath: config.targetRepoPath, allowExternalSideEffects: config.allowExternalSideEffects });
  if (command === "continuous") {
    const runner = new ContinuousRunner(
      async () => runtime.run({ runId, repositoryPath: config.targetRepoPath, baseBranch: config.baseBranch, allowlist: config.guardDomainAllowlist, blocklist: config.guardDomainBlocklist, allowExternalSideEffects: config.allowExternalSideEffects, rescout: true }),
      logger,
      { intervalMs: config.cycleIntervalMs, ...(config.maxCycles === undefined ? {} : { maxCycles: config.maxCycles }) }
    );
    process.once("SIGINT", () => runner.stop());
    process.once("SIGTERM", () => runner.stop());
    const report = await runner.run();
    console.log(JSON.stringify(report, null, 2));
  } else {
    const summary = await runtime.run({ runId, repositoryPath: config.targetRepoPath, baseBranch: config.baseBranch, allowlist: config.guardDomainAllowlist, blocklist: config.guardDomainBlocklist, allowExternalSideEffects: config.allowExternalSideEffects, rescout: command === "run" || command === "rescout" });
    await logger.report({ ...summary, cycles: 1, status: summary.failures.length > 0 ? "partial" : "complete", note: command === "resume" ? "Resumed from the last Omega checkpoint and persisted package stages." : "Run completed." });
    console.log(JSON.stringify(summary, null, 2));
  }
} else {
  throw new Error(`Unknown command: ${command}`);
}

function buildRuntime(runtimeConfig: Config, store: OmegaCheckpointStore): DependencyCrewRuntime {
  const commands = new SpawnCommandRunner();
  const npm = new CommandNpmAdapter(async (commandName, args, cwd) => (await commands.run(commandName, args, cwd)).stdout);
  return new DependencyCrewRuntime(
    store,
    npm,
    new CommandGitAdapter(commands),
    new HeadlessTirionAdapter(commands, runtimeConfig.tirionCommand, runtimeConfig.tirionTimeoutMs),
    new CommandTestRunner(commands, runtimeConfig.coverageCommand ?? runtimeConfig.testCommand ?? "npm test"),
    new SonarQubeClient(commands, runtimeConfig.sonarScannerCommand, runtimeConfig.sonarHostUrl, runtimeConfig.sonarToken, runtimeConfig.sonarProjectKey, runtimeConfig.sonarPollIntervalMs, runtimeConfig.sonarTimeoutMs),
    new GhClient(commands)
  );
}

async function latestRunId(store: OmegaCheckpointStore): Promise<string | undefined> {
  const records = await store.listStageRecords();
  return records.at(-1)?.runId;
}

async function latestReportPath(runId?: string): Promise<string | undefined> {
  const entries = await readdir("runs", { withFileTypes: true }).catch(() => []);
  const candidates = await Promise.all(entries.filter((entry) => entry.isDirectory() && (!runId || entry.name === runId)).map(async (entry) => {
    const path = join("runs", entry.name, "morning-report.md");
    try { return { path, time: (await stat(path)).mtimeMs }; } catch { return undefined; }
  }));
  return candidates.filter((item): item is { path: string; time: number } => item !== undefined).sort((left, right) => right.time - left.time)[0]?.path;
}
