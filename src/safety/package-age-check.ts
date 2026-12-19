import type { GuardCheckResult } from "../types.js";

export function checkPackageAge(publishedAt: string | undefined, now = new Date(), minimumAgeDays = 7): GuardCheckResult {
  if (!publishedAt) return { check: "package-age", status: "unavailable", reasons: ["Package publication date was unavailable"], evidence: [] };
  const ageMs = now.getTime() - Date.parse(publishedAt);
  if (!Number.isFinite(ageMs)) return { check: "package-age", status: "unavailable", reasons: ["Package publication date was invalid"], evidence: [publishedAt] };
  const ageDays = ageMs / 86_400_000;
  if (ageDays < minimumAgeDays) return { check: "package-age", status: "caution", reasons: [`Package is only ${Math.max(0, ageDays).toFixed(1)} days old`], evidence: [publishedAt] };
  return { check: "package-age", status: "pass", reasons: [], evidence: [publishedAt] };
}
