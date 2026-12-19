import { describe, expect, it } from "vitest";
import { DEFAULT_GUARD_ALLOWLIST, loadConfig } from "../src/config.js";

describe("configuration", () => {
  it("uses the required default Guard allowlist", () => {
    expect(DEFAULT_GUARD_ALLOWLIST).toEqual(["registry.npmjs.org", "api.osv.dev", "github.com"]);
  });

  it("loads validated settings and keeps external effects opt-in", () => {
    const config = loadConfig({
      TARGET_REPO_PATH: "C:/repo",
      SONAR_HOST_URL: "https://sonar.example",
      SONAR_TOKEN: "secret",
      SONAR_PROJECT_KEY: "project",
      ALLOW_EXTERNAL_SIDE_EFFECTS: "false"
    });
    expect(config.targetRepoPath).toBe("C:/repo");
    expect(config.allowExternalSideEffects).toBe(false);
    expect(config.cycleIntervalMs).toBe(21_600_000);
  });
});
