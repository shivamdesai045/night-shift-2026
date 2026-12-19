import { execFile, spawn } from "node:child_process";
import { SqliteMemoryStore } from "@future-agi/omega-core";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { OmegaCheckpointStore } from "../src/state/omega-checkpoint-store.js";

const execFileAsync = promisify(execFile);

describe("real process resume", () => {
  it("kills between persisted stages and does not repeat branch_made after restart", async () => {
    const root = join(tmpdir(), `dependency-night-watch-integration-${Date.now()}`);
    const repository = join(root, "repo");
    const state = join(root, "state");
    const marker = join(root, "tirion.log");
    const fakeTirion = resolve("test/fixtures/fake-tirion.mjs");
    let afterKillMemory: SqliteMemoryStore | undefined;
    try {
      await mkdir(repository, { recursive: true });
      await mkdir(state, { recursive: true });
      await writeFile(join(repository, "package.json"), JSON.stringify({ name: "fixture", version: "1.0.0", private: true, dependencies: { semver: "7.5.4" } }, null, 2));
      const npmResult = await execFileAsync(process.platform === "win32" ? "cmd.exe" : "npm", process.platform === "win32" ? ["/c", "npm", "install", "--ignore-scripts", "--no-audit"] : ["install", "--ignore-scripts", "--no-audit"], { cwd: repository });
      expect(npmResult).toBeDefined();
      await execFileAsync("git", ["init", "-b", "main"], { cwd: repository });
      await execFileAsync("git", ["config", "user.email", "integration@example.invalid"], { cwd: repository });
      await execFileAsync("git", ["config", "user.name", "Integration Test"], { cwd: repository });
      await execFileAsync("git", ["add", "."], { cwd: repository });
      await execFileAsync("git", ["commit", "-m", "fixture"], { cwd: repository });

      const first = startChild(repository, state, fakeTirion, marker, "run");
      await waitForFile(marker);
      const firstExit = waitForExit(first);
      first.kill("SIGKILL");
      await firstExit;

      afterKillMemory = await SqliteMemoryStore.open(join(state, "memory.sqlite"));
      const afterKill = new OmegaCheckpointStore({
        workflowStorePath: join(state, "workflow-runs.json"),
        memoryStorePath: join(state, "memory.sqlite"),
        memoryStore: afterKillMemory
      });
      const firstStages = await afterKill.listStageRecords("integration-run");
      expect(firstStages.filter((record) => record.stage === "branch_made")).toHaveLength(1);

      const resumed = startChild(repository, state, fakeTirion, marker, "resume");
      const resumedResult = await waitForExit(resumed);
      expect(resumedResult.code).toBe(0);
      const finalStages = await afterKill.listStageRecords("integration-run");
      expect(finalStages.filter((record) => record.stage === "branch_made")).toHaveLength(1);
      expect(finalStages.some((record) => record.stage === "tirion_done")).toBe(true);
      expect(finalStages.some((record) => record.stage === "tests_passed")).toBe(true);
      expect((await readFile(join(root, "tirion.log"), "utf8")).match(/invocation-/g)?.length).toBe(2);
    } finally {
      afterKillMemory?.close();
      await rm(root, { recursive: true, force: true });
    }
  }, 120_000);
});

function startChild(repository: string, state: string, fakeTirion: string, marker: string, mode: string) {
  const child = spawn(process.execPath, ["--import", "tsx/esm", "test/fixtures/crew-child.ts", repository, state, fakeTirion, mode], {
    cwd: resolve("."),
    env: { ...process.env, OMEGA_HOME: join(state, ".omega"), OMEGA_STORE_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", FAKE_TIRION_STATE: join(state, "tirion-count"), FAKE_TIRION_MARKER: marker, FAKE_TIRION_REPOSITORY: repository },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stdout.on("data", (chunk) => process.stdout.write(`[crew-child] ${chunk.toString()}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[crew-child-error] ${chunk.toString()}`));
  return child;
}

async function waitForFile(path: string): Promise<void> {
  for (let attempt = 0; attempt < 600; attempt += 1) {
    try { await access(path); return; } catch { await new Promise((resolvePromise) => setTimeout(resolvePromise, 100)); }
  }
  throw new Error(`Timed out waiting for ${path}`);
}

function waitForExit(child: ReturnType<typeof spawn>): Promise<{ code: number | null }> {
  return new Promise((resolvePromise, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolvePromise({ code }));
  });
}
