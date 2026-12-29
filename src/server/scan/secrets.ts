import { isTestPath } from "./files";
import type { DraftFinding, SourceFile } from "./types";

type Rule = { name: string; pattern: RegExp; generic?: boolean };

const RULES: Rule[] = [
  { name: "Private key", pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z]+ )*PRIVATE KEY-----|$)/g },
  { name: "AWS access key", pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g },
  { name: "GitHub token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/g },
  { name: "Anthropic API key", pattern: /\bsk-ant-[A-Za-z0-9_-]{24,}/g },
  { name: "OpenAI API key", pattern: /\bsk-(?!ant-)(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/g },
  { name: "Stripe live key", pattern: /\b[sr]k_live_[A-Za-z0-9]{20,}\b/g },
  { name: "Slack token", pattern: /\bxox[abprs]-[A-Za-z0-9-]{20,}/g },
  { name: "Google API key", pattern: /\bAIza[A-Za-z0-9_-]{35}/g },
  { name: "npm token", pattern: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { name: "SendGrid API key", pattern: /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{30,}/g },
  { name: "Credentials in a connection string", pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?):\/\/[^\s:/@"'`]+:[^\s/@"'`]+@[^\s"'`/]+/g },
  { name: "Hardcoded credential", generic: true, pattern: /(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)["']?\s*[:=]\s*["']([^"'\s]{16,})["']/gi },
];

const PLACEHOLDER =
  /example|placeholder|changeme|change-me|your[_-]|dummy|sample|xxxx|\*\*\*|<[^>]+>|\$\{|\{\{|process\.env|redacted/i;
const LOCAL_HOST = /@(localhost|127\.0\.0\.1|0\.0\.0\.0|db|postgres|redis|mysql|mongo)(:|$)/;
const ENV_FILE = /(^|\/)\.env[^/]*$/;
const ENV_TEMPLATE = /\.(example|sample|template|dist)$/;

function entropy(value: string) {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  return [...counts.values()].reduce((sum, count) => {
    const p = count / value.length;
    return sum - p * Math.log2(p);
  }, 0);
}

function isReal(rule: Rule, match: RegExpMatchArray) {
  const value = match[1] ?? match[0];
  if (rule.name === "Private key") {
    return value.replace(/-----[^-]+-----/g, "").trim().length > 100;
  }
  if (PLACEHOLDER.test(value) || LOCAL_HOST.test(value)) return false;
  return !rule.generic || entropy(value) > 3.5;
}

export function findSecrets(file: SourceFile): DraftFinding[] {
  const findings: DraftFinding[] = [];
  const seen = new Set<number>();

  for (const rule of RULES) {
    for (const match of file.content.matchAll(rule.pattern)) {
      if (!isReal(rule, match)) continue;
      const line = file.content.slice(0, match.index).split("\n").length;
      if (seen.has(line)) continue;
      seen.add(line);

      const inTest = isTestPath(file.path);
      findings.push({
        source: "SECRET",
        severity: inTest ? "LOW" : rule.generic ? "MEDIUM" : "HIGH",
        verdict: "NEEDS_VALIDATION",
        category: "hardcoded-secret",
        owasp: "A04",
        cwe: "CWE-798",
        title: `${rule.name} committed to the repository`,
        description: `A value that matches the format of a ${rule.name.toLowerCase()} is stored at this line. The value is not shown here.`,
        impact:
          "Anyone who can read the repository or its history can use this credential while it is active.",
        recommendation:
          "Revoke or rotate the credential, move it to a secret store or an environment variable, then remove it from the git history.",
        filePath: file.path,
        line,
        trace: null,
        condition: "The credential is still active.",
        references: [],
      });
    }
  }
  return findings;
}

export function redactSecrets(file: SourceFile): string {
  let content = file.content;
  if (ENV_FILE.test(file.path) && !ENV_TEMPLATE.test(file.path)) {
    content = content.replace(/^(\s*(?:export\s+)?[\w.]+\s*=).+$/gm, "$1[REDACTED]");
  }
  for (const rule of RULES) {
    content = content.replace(rule.pattern, (match: string, group: unknown) => {
      const value = typeof group === "string" ? group : match;
      const lines = value.split("\n").length - 1;
      return match.replace(value, () => `[REDACTED]${"\n".repeat(lines)}`);
    });
  }
  return content;
}
