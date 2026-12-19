import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface RunEvent {
  readonly at: string;
  readonly event: string;
  readonly data?: Record<string, unknown>;
}

export function redactSecrets(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/(token|secret|password|api[_-]?key|authorization)([=:]\s*)([^\s,;]+)/gi, "$1$2[REDACTED]")
      .replace(/Bearer\s+[^\s]+/gi, "Bearer [REDACTED]")
      .replace(/sk-[A-Za-z0-9_-]+/g, "[REDACTED]");
  }
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key,
      /(token|secret|password|api[_-]?key|authorization)/i.test(key) ? "[REDACTED]" : redactSecrets(item)
    ]));
  }
  return value;
}

export class RunLogger {
  readonly directory: string;
  private readonly eventsPath: string;
  private readonly reportPath: string;
  constructor(private readonly runsRoot: string, readonly runId: string, private readonly now: () => string = () => new Date().toISOString()) {
    this.directory = join(runsRoot, runId);
    this.eventsPath = join(this.directory, "events.jsonl");
    this.reportPath = join(this.directory, "morning-report.md");
  }

  async start(): Promise<void> { await mkdir(this.directory, { recursive: true }); }

  async event(event: string, data: Record<string, unknown> = {}): Promise<void> {
    await this.start();
    const record: RunEvent = { at: this.now(), event, data: redactSecrets(data) as Record<string, unknown> };
    await appendFile(this.eventsPath, `${JSON.stringify(record)}\n`, "utf8");
  }

  async report(summary: MorningReport): Promise<string> {
    await this.start();
    const report = [
      `# Dependency Night Watch report: ${this.runId}`,
      "",
      `Generated: ${this.now()}`,
      "",
      `- Status: ${summary.status}`,
      `- Cycles: ${summary.cycles}`,
      `- Discovered: ${summary.discovered}`,
      `- Guard cleared: ${summary.guardCleared.join(", ") || "none"}`,
      `- Caution: ${summary.caution.join(", ") || "none"}`,
      `- Blocked: ${summary.blocked.join(", ") || "none"}`,
      `- Pull requests: ${summary.pullRequests.join(", ") || "none"}`,
      `- Reverted/failed: ${summary.failures.join(", ") || "none"}`,
      "",
      summary.note
    ].join("\n");
    await writeFile(this.reportPath, `${redactSecrets(report) as string}\n`, "utf8");
    return this.reportPath;
  }
}

export interface MorningReport {
  readonly status: "complete" | "partial" | "blocked";
  readonly cycles: number;
  readonly discovered: number;
  readonly guardCleared: readonly string[];
  readonly caution: readonly string[];
  readonly blocked: readonly string[];
  readonly pullRequests: readonly string[];
  readonly failures: readonly string[];
  readonly note: string;
}
