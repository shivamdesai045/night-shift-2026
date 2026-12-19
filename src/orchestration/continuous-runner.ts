import type { RunLogger, MorningReport } from "../logging/run-logger.js";

export interface CycleSummary {
  readonly discovered: number;
  readonly guardCleared: readonly string[];
  readonly caution: readonly string[];
  readonly blocked: readonly string[];
  readonly pullRequests: readonly string[];
  readonly failures: readonly string[];
}

export interface LocalEvidenceCommitter {
  commit(runId: string, cycle: number): Promise<void>;
}

export interface ContinuousRunnerOptions {
  readonly intervalMs: number;
  readonly maxCycles?: number;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  readonly commitEvidence?: LocalEvidenceCommitter;
}

export class ContinuousRunner {
  private stopping = false;
  constructor(
    private readonly cycle: (cycleNumber: number) => Promise<CycleSummary>,
    private readonly logger: RunLogger,
    private readonly options: ContinuousRunnerOptions,
    private readonly report: (summary: MorningReport) => Promise<string> = (summary) => this.logger.report(summary)
  ) {}

  stop(): void { this.stopping = true; }

  async run(): Promise<MorningReport> {
    const sleep = this.options.sleep ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
    const all: CycleSummary[] = [];
    await this.logger.event("continuous_started", { intervalMs: this.options.intervalMs });
    for (let cycleNumber = 1; !this.stopping && (this.options.maxCycles === undefined || cycleNumber <= this.options.maxCycles); cycleNumber += 1) {
      await this.logger.event("cycle_started", { cycle: cycleNumber });
      const summary = await this.cycle(cycleNumber);
      all.push(summary);
      await this.logger.event("cycle_completed", { cycle: cycleNumber, ...summary });
      if (this.options.commitEvidence) await this.options.commitEvidence.commit(this.logger.runId, cycleNumber);
      if (this.stopping || (this.options.maxCycles !== undefined && cycleNumber >= this.options.maxCycles)) break;
      await this.logger.event("cycle_sleep", { cycle: cycleNumber, intervalMs: this.options.intervalMs });
      await sleep(this.options.intervalMs);
    }
    const summary = combine(all);
    const report = await this.report({ ...summary, cycles: all.length, status: this.stopping ? "partial" : "complete", note: this.stopping ? "Stopped cleanly; the Omega checkpoint can be resumed." : "Continuous run completed its configured cycles." });
    await this.logger.event("continuous_finished", { report });
    if (this.options.commitEvidence) await this.options.commitEvidence.commit(this.logger.runId, all.length);
    return { ...summary, cycles: all.length, status: this.stopping ? "partial" : "complete", note: this.stopping ? "Stopped cleanly; the Omega checkpoint can be resumed." : "Continuous run completed its configured cycles." };
  }
}

function combine(summaries: readonly CycleSummary[]): Omit<MorningReport, "cycles" | "status" | "note"> {
  return {
    discovered: summaries.reduce((sum, item) => sum + item.discovered, 0),
    guardCleared: unique(summaries.flatMap((item) => item.guardCleared)),
    caution: unique(summaries.flatMap((item) => item.caution)),
    blocked: unique(summaries.flatMap((item) => item.blocked)),
    pullRequests: unique(summaries.flatMap((item) => item.pullRequests)),
    failures: unique(summaries.flatMap((item) => item.failures))
  };
}

function unique(items: readonly string[]): string[] { return [...new Set(items)]; }
