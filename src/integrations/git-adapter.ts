export interface GitAdapter {
  createBranch(branch: string, baseBranch: string, repositoryPath: string): Promise<void>;
  hasMeaningfulDiff(repositoryPath: string): Promise<boolean>;
  commit(message: string, repositoryPath: string): Promise<string>;
  revertBranch(branch: string, baseBranch: string, repositoryPath: string): Promise<string>;
  push(branch: string, repositoryPath: string): Promise<void>;
}
