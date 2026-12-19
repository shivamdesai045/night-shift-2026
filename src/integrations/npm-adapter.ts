export interface RawOutdatedPackage {
  readonly name: string;
  readonly current: string;
  readonly wanted: string;
  readonly latest: string;
  readonly dependencyType?: string;
  readonly metadataUrls?: readonly string[];
}

export interface NpmPackageMetadata {
  readonly publishedAt?: string;
  readonly maintainers?: readonly string[];
  readonly previousMaintainers?: readonly string[];
  readonly scripts?: Record<string, string>;
  readonly fetchedTexts?: readonly string[];
  readonly vulnerabilities?: readonly { id: string; severity: "low" | "moderate" | "high" | "critical"; summary: string }[];
}

export interface NpmAdapter {
  outdated(repositoryPath: string): Promise<readonly RawOutdatedPackage[]>;
  metadata?(packageName: string, repositoryPath: string): Promise<NpmPackageMetadata>;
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

  async metadata(packageName: string, repositoryPath: string): Promise<NpmPackageMetadata> {
    const metadataOutput = await this.run("npm", ["view", packageName, "time", "maintainers", "scripts", "description", "readme", "--json"], repositoryPath);
    const metadata = JSON.parse(metadataOutput) as Record<string, unknown>;
    const time = metadata.time && typeof metadata.time === "object" ? metadata.time as Record<string, unknown> : {};
    const latestPublished = Object.entries(time).filter(([key]) => key !== "created" && key !== "modified").at(-1)?.[1];
    const maintainers = Array.isArray(metadata.maintainers) ? metadata.maintainers.map((value) => typeof value === "string" ? value : typeof value === "object" && value && "name" in value ? String(value.name) : String(value)) : undefined;
    const scripts = metadata.scripts && typeof metadata.scripts === "object" ? Object.fromEntries(Object.entries(metadata.scripts).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : undefined;
    const auditOutput = await this.run("npm", ["audit", "--json"], repositoryPath);
    let vulnerabilities: NpmPackageMetadata["vulnerabilities"] = [];
    try {
      const audit = JSON.parse(auditOutput) as { vulnerabilities?: Record<string, { via?: readonly { source?: string; severity?: string; title?: string }[] }> };
      const entry = audit.vulnerabilities?.[packageName];
      vulnerabilities = (entry?.via ?? []).filter((item) => typeof item === "object" && typeof item.source === "string").map((item) => ({ id: item.source!, severity: item.severity === "critical" || item.severity === "high" || item.severity === "moderate" ? item.severity : "low", summary: item.title ?? "npm audit finding" }));
    } catch {
      vulnerabilities = undefined;
    }
    return {
      ...(typeof latestPublished === "string" ? { publishedAt: latestPublished } : {}),
      ...(maintainers === undefined ? {} : { maintainers, previousMaintainers: maintainers }),
      scripts: scripts ?? {},
      fetchedTexts: [String(metadata.description ?? ""), String(metadata.readme ?? "")],
      ...(vulnerabilities === undefined ? {} : { vulnerabilities })
    };
  }
}
