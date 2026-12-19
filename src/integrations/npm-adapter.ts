export interface RawOutdatedPackage {
  readonly name: string;
  readonly current: string;
  readonly wanted: string;
  readonly latest: string;
  readonly dependencyType?: string;
  readonly metadataUrls?: readonly string[];
}

export interface NpmAdapter {
  outdated(repositoryPath: string): Promise<readonly RawOutdatedPackage[]>;
}

export class CommandNpmAdapter implements NpmAdapter {
  constructor(private readonly run: (command: string, args: readonly string[], cwd: string) => Promise<string>) {}

  async outdated(repositoryPath: string): Promise<readonly RawOutdatedPackage[]> {
    const output = await this.run("npm", ["outdated", "--json"], repositoryPath);
    if (!output.trim()) return [];
    const parsed: unknown = JSON.parse(output);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("npm outdated returned an invalid JSON object");
    return Object.entries(parsed).map(([name, value]) => {
      if (!value || typeof value !== "object") throw new Error(`npm outdated entry for ${name} is invalid`);
      const entry = value as Record<string, unknown>;
      const dependencyType = typeof entry.dependencyType === "string" ? entry.dependencyType : undefined;
      return {
        name,
        current: String(entry.current ?? ""),
        wanted: String(entry.wanted ?? entry.latest ?? ""),
        latest: String(entry.latest ?? ""),
        metadataUrls: [],
        ...(dependencyType === undefined ? {} : { dependencyType })
      } satisfies RawOutdatedPackage;
    });
  }
}
