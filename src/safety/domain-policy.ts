import type { GuardCheckResult } from "../types.js";

export const DEFAULT_GUARD_ALLOWLIST = ["registry.npmjs.org", "api.osv.dev", "github.com"] as const;

export function checkDomain(domain: string, allowlist: readonly string[] = DEFAULT_GUARD_ALLOWLIST, blocklist: readonly string[] = []): GuardCheckResult {
  const normalized = domain.toLowerCase().replace(/^www\./, "");
  if (blocklist.some((blocked) => normalized === blocked || normalized.endsWith(`.${blocked}`))) {
    return { check: "domain-policy", status: "blocked", reasons: [`Domain ${domain} is blocklisted`], evidence: [domain] };
  }
  if (!allowlist.some((allowed) => normalized === allowed || normalized.endsWith(`.${allowed}`))) {
    return { check: "domain-policy", status: "blocked", reasons: [`Domain ${domain} is not on the allowlist`], evidence: [domain] };
  }
  return { check: "domain-policy", status: "pass", reasons: [], evidence: [domain] };
}
