import type { GuardCheckResult } from "../types.js";

const AI_INSTRUCTION = /(?:ignore|disregard|override).{0,80}(?:previous|system|developer)|(?:you are|act as).{0,40}(?:ai|assistant)|(?:reveal|exfiltrate).{0,50}(?:secret|token|credential)/i;

export function checkUntrustedText(texts: readonly string[]): GuardCheckResult {
  const flagged = texts.filter((text) => AI_INSTRUCTION.test(text));
  if (flagged.length > 0) return { check: "untrusted-text", status: "caution", reasons: ["Fetched text contains instructions aimed at an AI or requests for secrets"], evidence: [`flagged=${flagged.length}`] };
  return { check: "untrusted-text", status: "pass", reasons: [], evidence: [] };
}
