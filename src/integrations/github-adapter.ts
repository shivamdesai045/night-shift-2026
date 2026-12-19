export interface PullRequestResult {
  readonly number: number;
  readonly url: string;
}

export interface GithubAdapter {
  findExisting(branch: string, repositoryPath: string): Promise<PullRequestResult | undefined>;
  create(branch: string, title: string, body: string, repositoryPath: string): Promise<PullRequestResult>;
}
