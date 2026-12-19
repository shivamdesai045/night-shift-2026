export interface CommandResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

import { spawn } from "node:child_process";

export interface CommandRunner {
  run(command: string, args: readonly string[], cwd: string, timeoutMs?: number): Promise<CommandResult>;
}

export class SpawnCommandRunner implements CommandRunner {
  run(command: string, args: readonly string[], cwd: string, timeoutMs = 1_800_000): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      const executable = process.platform === "win32" && (command === "npm" || command === "npx") ? `${command}.cmd` : command;
      const child = spawn(executable, [...args], { cwd, shell: process.platform === "win32" && (command === "npm" || command === "npx"), windowsHide: true });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const timer = setTimeout(() => {
        child.kill();
        if (!settled) {
          settled = true;
          resolve({ exitCode: 124, stdout, stderr: `${stderr}\nCommand timed out after ${timeoutMs}ms` });
        }
      }, timeoutMs);
      child.stdout.on("data", (chunk: Buffer | string) => { stdout += chunk.toString(); });
      child.stderr.on("data", (chunk: Buffer | string) => { stderr += chunk.toString(); });
      child.on("error", (error) => {
        clearTimeout(timer);
        if (!settled) { settled = true; reject(error); }
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (!settled) { settled = true; resolve({ exitCode: code ?? 1, stdout, stderr }); }
      });
    });
  }
}
