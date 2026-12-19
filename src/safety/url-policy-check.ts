import type { GuardCheckResult } from "../types.js";
import { checkDomain } from "./domain-policy.js";

export function checkUrl(url: string, allowlist: readonly string[], blocklist: readonly string[]): GuardCheckResult[] {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return [{ check: "url-policy", status: "blocked", reasons: [`Invalid URL: ${url}`], evidence: [url] }];
  }
  if (parsed.protocol !== "https:") {
    return [{ check: "url-policy", status: "blocked", reasons: [`URL is not HTTPS: ${url}`], evidence: [url] }];
  }
  return [
    { check: "url-policy", status: "pass", reasons: [], evidence: [url] },
    checkDomain(parsed.hostname, allowlist, blocklist)
  ];
}
