import type { CommandResult, CommandRunner } from "./command-runner.js";

export interface TirionAdapter {
  update(repositoryPath: string, prompt: string): Promise<CommandResult>;
}

export class HeadlessTirionAdapter implements TirionAdapter {
  constructor(private readonly runner: CommandRunner, private readonly command = "tirion", private readonly timeoutMs = 1_800_000) {}

  update(repositoryPath: string, prompt: string): Promise<CommandResult> {
    return this.runner.run(this.command, ["--prompt", prompt], repositoryPath, this.timeoutMs);
  }
}
