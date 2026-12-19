import type { GuardCheckResult } from "../types.js";

export function levenshtein(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let previous = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const current = row[j] ?? 0;
      row[j] = Math.min(row[j - 1]! + 1, row[j]! + 1, previous + (left[i - 1] === right[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[right.length] ?? 0;
}

export function checkTyposquatting(packageName: string, popularPackages: readonly string[]): GuardCheckResult {
  const normalized = packageName.toLowerCase();
  const match = popularPackages.find((popular) => {
    const distance = levenshtein(normalized, popular.toLowerCase());
    return distance > 0 && distance <= Math.max(1, Math.floor(popular.length * 0.15));
  });
  if (match) return { check: "typosquatting", status: "blocked", reasons: [`${packageName} is suspiciously similar to ${match}`], evidence: [match] };
  return { check: "typosquatting", status: "pass", reasons: [], evidence: [] };
}
