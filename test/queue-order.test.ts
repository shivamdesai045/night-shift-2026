import { describe, expect, it } from "vitest";
import { classifyUpdate, orderCandidates } from "../src/policies/queue-order.js";
import type { DependencyCandidate } from "../src/types.js";

describe("dependency queue ordering", () => {
  it("classifies patch, minor, and major updates", () => {
    expect(classifyUpdate("1.2.3", "1.2.4")).toBe("patch");
    expect(classifyUpdate("1.2.3", "1.3.0")).toBe("minor");
    expect(classifyUpdate("1.2.3", "2.0.0")).toBe("major");
  });

  it("sorts safest updates first deterministically", () => {
    const candidates = [
      candidate("zeta", "2.0.0", "major"),
      candidate("alpha", "1.3.0", "minor"),
      candidate("beta", "1.2.4", "patch"),
      candidate("alpha", "1.2.4", "patch")
    ];
    expect(orderCandidates(candidates).map((item) => `${item.risk}:${item.name}`)).toEqual([
      "patch:alpha",
      "patch:beta",
      "minor:alpha",
      "major:zeta"
    ]);
  });
});

function candidate(name: string, latestVersion: string, risk: DependencyCandidate["risk"]): DependencyCandidate {
  return {
    name,
    currentVersion: "1.2.3",
    wantedVersion: latestVersion,
    latestVersion,
    dependencyType: "dependencies",
    risk,
    metadataUrls: []
  };
}
