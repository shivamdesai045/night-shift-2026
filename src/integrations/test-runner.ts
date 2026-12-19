import type { CommandRunner } from "./command-runner.js";
import type { TestRunner, TestResult } from "../agents/updater.js";

export class CommandTestRunner implements TestRunner {
  constructor(private readonly runner: CommandRunner, private readonly command = "npm test") {}

  async run(repositoryPath: string): Promise<TestResult> {
    const [executable, ...args] = this.command.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((part) => part.replace(/^"|"$/g, "")) ?? [];
    if (!executable) return { passed: false, output: "No test command configured" };
    const result = await this.runner.run(executable, args, repositoryPath);
    return { passed: result.exitCode === 0, output: `${result.stdout}\n${result.stderr}`.trim() };
  }
}
