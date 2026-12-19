import type { CommandRunner } from "./command-runner.js";

export interface GitAdapter {
  createBranch(branch: string, baseBranch: string, repositoryPath: string): Promise<void>;
  hasMeaningfulDiff(repositoryPath: string): Promise<boolean>;
  commit(message: string, repositoryPath: string): Promise<string>;
  revertBranch(branch: string, baseBranch: string, repositoryPath: string): Promise<string>;
  push(branch: string, repositoryPath: string): Promise<void>;
}

export class CommandGitAdapter implements GitAdapter {
  constructor(private readonly runner: CommandRunner) {}

  async createBranch(branch: string, baseBranch: string, repositoryPath: string): Promise<void> {
    await this.ok(["checkout", baseBranch], repositoryPath);
    await this.ok(["checkout", "-b", branch], repositoryPath);
  }

  async hasMeaningfulDiff(repositoryPath: string): Promise<boolean> {
    const result = await this.runner.run("git", ["diff", "--quiet", "HEAD"], repositoryPath);
    return result.exitCode === 1;
  }

  async commit(message: string, repositoryPath: string): Promise<string> {
    await this.ok(["add", "-A"], repositoryPath);
    await this.ok(["commit", "-m", message], repositoryPath);
    const result = await this.ok(["rev-parse", "HEAD"], repositoryPath);
    return result.stdout.trim();
  }

  async revertBranch(branch: string, baseBranch: string, repositoryPath: string): Promise<string> {
    await this.ok(["checkout", baseBranch], repositoryPath);
    await this.ok(["branch", "-D", branch], repositoryPath);
    return (await this.ok(["rev-parse", "HEAD"], repositoryPath)).stdout.trim();
  }

  async push(branch: string, repositoryPath: string): Promise<void> {
    await this.ok(["push", "--set-upstream", "origin", branch], repositoryPath);
  }

  private async ok(args: readonly string[], cwd: string) {
    const result = await this.runner.run("git", args, cwd);
    if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
    return result;
  }
}
