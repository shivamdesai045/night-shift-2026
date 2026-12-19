export interface SonarGateResult {
  readonly passed: boolean;
  readonly status: string;
  readonly reason: string;
}

export interface SonarQubeAdapter {
  analyze(repositoryPath: string): Promise<string>;
  waitForGate(taskId: string): Promise<SonarGateResult>;
}
