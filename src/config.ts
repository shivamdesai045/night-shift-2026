import "dotenv/config";

export interface Config {
  readonly targetRepoPath: string;
  readonly baseBranch: string;
  readonly tirionCommand: string;
  readonly tirionTimeoutMs: number;
  readonly sonarHostUrl: string;
  readonly sonarToken: string;
  readonly sonarProjectKey: string;
  readonly sonarPollIntervalMs: number;
  readonly sonarTimeoutMs: number;
  readonly sonarScannerCommand: string;
  readonly cycleIntervalMs: number;
  readonly maxCycles?: number;
  readonly packageManager?: string;
  readonly testCommand?: string;
  readonly coverageCommand?: string;
  readonly guardDomainAllowlist: readonly string[];
  readonly guardDomainBlocklist: readonly string[];
  readonly allowExternalSideEffects: boolean;
}

const DEFAULT_ALLOWLIST = ["registry.npmjs.org", "api.osv.dev", "github.com"] as const;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function positiveInt(name: string, fallback?: number): number {
  const raw = process.env[name]?.trim();
  if (!raw && fallback !== undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

function csv(name: string, fallback: readonly string[]): string[] {
  const raw = process.env[name]?.trim();
  return raw ? raw.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean) : [...fallback];
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const original = process.env;
  Object.assign(process.env, env);
  try {
    const maxCyclesRaw = optional("MAX_CYCLES");
    const maxCycles = maxCyclesRaw === undefined ? undefined : positiveInt("MAX_CYCLES");
    const packageManager = optional("PACKAGE_MANAGER");
    const testCommand = optional("TEST_COMMAND");
    const coverageCommand = optional("COVERAGE_COMMAND");
    return {
      targetRepoPath: required("TARGET_REPO_PATH"),
      baseBranch: process.env.BASE_BRANCH?.trim() || "main",
      tirionCommand: process.env.TIRION_COMMAND?.trim() || "tirion",
      tirionTimeoutMs: positiveInt("TIRION_TIMEOUT_MS", 1_800_000),
      sonarHostUrl: required("SONAR_HOST_URL"),
      sonarToken: required("SONAR_TOKEN"),
      sonarProjectKey: required("SONAR_PROJECT_KEY"),
      sonarPollIntervalMs: positiveInt("SONAR_POLL_INTERVAL_MS", 10_000),
      sonarTimeoutMs: positiveInt("SONAR_TIMEOUT_MS", 1_800_000),
      sonarScannerCommand: process.env.SONAR_SCANNER_COMMAND?.trim() || "sonar-scanner",
      cycleIntervalMs: positiveInt("CYCLE_INTERVAL_MS", 21_600_000),
      ...(maxCycles === undefined ? {} : { maxCycles }),
      ...(packageManager === undefined ? {} : { packageManager }),
      ...(testCommand === undefined ? {} : { testCommand }),
      ...(coverageCommand === undefined ? {} : { coverageCommand }),
      guardDomainAllowlist: csv("GUARD_DOMAIN_ALLOWLIST", DEFAULT_ALLOWLIST),
      guardDomainBlocklist: csv("GUARD_DOMAIN_BLOCKLIST", []),
      allowExternalSideEffects: process.env.ALLOW_EXTERNAL_SIDE_EFFECTS?.trim().toLowerCase() === "true"
    };
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in original)) delete process.env[key];
    }
  }
}

export const DEFAULT_GUARD_ALLOWLIST = DEFAULT_ALLOWLIST;
