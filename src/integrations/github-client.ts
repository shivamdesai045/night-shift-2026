import type { CommandRunner } from "./command-runner.js";
import type { GithubAdapter, PullRequestResult } from "./github-adapter.js";

export class GhClient implements GithubAdapter {
  constructor(private readonly runner: CommandRunner) {}

  async findExisting(branch: string, repositoryPath: string): Promise<PullRequestResult | undefined> {
    const result = await this.runner.run("gh", ["pr", "list", "--head", branch, "--json", "number,url"], repositoryPath);
    if (result.exitCode !== 0) throw new Error(`gh pr list failed: ${result.stderr || result.stdout}`);
    const rows = JSON.parse(result.stdout) as readonly PullRequestResult[];
    return rows[0];
  }

  async create(branch: string, title: string, body: string, repositoryPath: string): Promise<PullRequestResult> {
    const result = await this.runner.run("gh", ["pr", "create", "--head", branch, "--title", title, "--body", body], repositoryPath);
    if (result.exitCode !== 0) throw new Error(`gh pr create failed: ${result.stderr || result.stdout}`);
    const url = result.stdout.trim().split(/\r?\n/).find((line) => line.startsWith("http"));
    if (!url) throw new Error("gh pr create did not return a PR URL");
    const view = await this.runner.run("gh", ["pr", "view", url, "--json", "number,url"], repositoryPath);
    if (view.exitCode !== 0) throw new Error(`gh pr view failed: ${view.stderr || view.stdout}`);
    return JSON.parse(view.stdout) as PullRequestResult;
  }
}
