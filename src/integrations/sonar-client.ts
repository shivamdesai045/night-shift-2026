import { readFile } from "node:fs/promises";
import type { CommandRunner } from "./command-runner.js";
import type { SonarGateResult, SonarQubeAdapter } from "./sonar-adapter.js";

export class SonarQubeClient implements SonarQubeAdapter {
  constructor(
    private readonly runner: CommandRunner,
    private readonly scannerCommand: string,
    private readonly host: string,
    private readonly token: string,
    private readonly projectKey: string,
    private readonly pollIntervalMs: number,
    private readonly timeoutMs: number
  ) {}

  async analyze(repositoryPath: string): Promise<string> {
    const result = await this.runner.run(this.scannerCommand, [], repositoryPath, this.timeoutMs);
    if (result.exitCode !== 0) throw new Error(`Sonar scanner failed: ${result.stderr || result.stdout}`);
    const report = await readFile(`${repositoryPath}/.scannerwork/report-task.txt`, "utf8");
    const taskId = report.split(/\r?\n/).find((line) => line.startsWith("ceTaskId="))?.slice("ceTaskId=".length).trim();
    if (!taskId) throw new Error("Sonar scanner did not produce ceTaskId");
    return taskId;
  }

  async waitForGate(taskId: string): Promise<SonarGateResult> {
    const deadline = Date.now() + this.timeoutMs;
    let analysisId: string | undefined;
    while (Date.now() < deadline) {
      const task = await this.getJson<{ task?: { status?: string; analysisId?: string; errorMessage?: string } }>(`/api/ce/task?id=${encodeURIComponent(taskId)}`);
      const status = task.task?.status;
      if (status === "SUCCESS") { analysisId = task.task?.analysisId; break; }
      if (status === "FAILED" || status === "CANCELED") return { passed: false, status, reason: task.task?.errorMessage ?? "Sonar task failed" };
      await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
    }
    if (!analysisId) return { passed: false, status: "TIMEOUT", reason: "Sonar task timed out" };
    const gate = await this.getJson<{ projectStatus?: { status?: string; conditions?: readonly { metricKey?: string; status?: string }[] } }>(`/api/qualitygates/project_status?analysisId=${encodeURIComponent(analysisId)}&projectKey=${encodeURIComponent(this.projectKey)}`);
    const status = gate.projectStatus?.status ?? "UNKNOWN";
    return { passed: status === "OK", status, reason: status === "OK" ? "Quality gate passed" : `Quality gate status ${status}` };
  }

  private async getJson<T>(path: string): Promise<T> {
    const response = await fetch(new URL(path, this.host), { headers: { Authorization: `Basic ${Buffer.from(`${this.token}:`).toString("base64")}` } });
    if (!response.ok) throw new Error(`SonarQube request failed with HTTP ${response.status}`);
    return response.json() as Promise<T>;
  }
}
