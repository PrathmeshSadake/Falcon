import { readFileSync } from "node:fs";
import path from "node:path";
import type { SourceFile } from "./types";

const ROOT = path.join(process.cwd(), "src", "skills");

const ORDINARY_CLASSES = [
  "Injection",
  "Access control",
  "Resource and file handling",
  "Cryptography and secrets",
  "Business logic",
  "Feature abuse and data leakage",
  "Chained vulnerabilities and trust boundaries",
  "Absent and uneven controls",
];
const COMPANIONS = [
  "WEB-PROTOCOL-AND-AUTH.md",
  "RESOURCE-EXHAUSTION-AND-AVAILABILITY.md",
  "MEMORY-SAFETY-AND-BINARY.md",
  "PROTOCOLS-RPC-AND-MESSAGING.md",
  "CLOUD-AND-DEPLOYMENT.md",
  "CLIENT-SIDE.md",
  "AI-AND-LLM.md",
  "SUPPLY-CHAIN-AND-RELEASE.md",
  "DATA-ISOLATION-AND-LIFECYCLE.md",
  "DESKTOP-MOBILE-AND-LOCAL-IPC.md",
];
const MAX_COMPANIONS = 2;
const MIN_SCORE = 12;
const MAX_HITS_PER_TERM = 8;
const MAX_PATH_HITS = 4;
const PATH_WEIGHT = 4;

const cache = new Map<string, string>();

function read(file: string) {
  let text = cache.get(file);
  if (text === undefined) {
    text = readFileSync(path.join(ROOT, file), "utf8");
    cache.set(file, text);
  }
  return text;
}

const isSignalLine = (line: string) => /^\s*(Signals|Path signals):/.test(line);
const withoutSignals = (text: string) =>
  text.split("\n").filter((line) => !isSignalLine(line)).join("\n").trim();

function section(text: string, heading: string) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) throw new Error(`Skill section not found: ${heading}`);
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
}

function boldBlock(text: string, name: string) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`**${name}**`));
  if (start === -1) throw new Error(`Skill block not found: ${name}`);
  const end = lines.findIndex(
    (line, i) => i > start && (/^\*\*[^*]+\*\*/.test(line) || line.startsWith("## ")),
  );
  return withoutSignals(lines.slice(start, end === -1 ? undefined : end).join("\n"));
}

function fillParts(text: string): string {
  const parts = read("security-audit/prompt-parts.md");
  return text.replace(/\{\{([A-Z_]+)\}\}/g, (_, name: string) => {
    if (name === "MARKER") return "=== REVIEW DATA ===";
    if (name === "BUDGET_RULE") return "";
    return fillParts(section(parts, name));
  });
}

function companionScore(text: string, files: SourceFile[]) {
  const terms = (label: string) =>
    text
      .split("\n")
      .slice(0, 5)
      .find((line) => line.startsWith(`${label}: `))
      ?.slice(label.length + 2)
      .split(", ")
      .map((term) => term.trim()) ?? [];
  const code = files.map((f) => f.content).join("\n");

  let score = 0;
  for (const term of terms("Signals")) {
    const anywhere = term.startsWith("*");
    const source = anywhere ? term.slice(1) : term;
    const pattern = new RegExp(
      !anywhere && /^\w/.test(source) ? `\\b(?:${source})` : source,
      "gi",
    );
    score += Math.min(MAX_HITS_PER_TERM, code.match(pattern)?.length ?? 0);
  }

  const pathPatterns = terms("Path signals").map((term) => new RegExp(term, "i"));
  const pathHits = files.filter((f) => pathPatterns.some((p) => p.test(f.path))).length;
  return score + Math.min(MAX_PATH_HITS, pathHits) * PATH_WEIGHT;
}

export function selectCompanions(files: SourceFile[]) {
  return COMPANIONS.map((name) => ({
    name,
    score: companionScore(read(`security-audit/${name}`), files),
  }))
    .filter((c) => c.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_COMPANIONS)
    .map((c) => c.name);
}

const HARNESS = `## How this harness works

- You have no tools. The review data holds every file you can read, with a line number before each line.
- The data also holds a list of paths in the repository. When a decision depends on a file you cannot see, put its exact path in \`needs\` (at most 6). The second reviewer receives those files.
- A control can exist in a file you cannot see. When that decides a finding, set \`holds_if\` to that fact.
- There is no threat model and no earlier audit.
- Values shown as [REDACTED] were removed before the review. A separate scanner reports hardcoded secrets, so do not report them.
- \`owasp\` is the OWASP Top 10:2025 code, by the mapping below.`;

export function reviewInstructions() {
  const text = read("security-audit/unit-review/instructions.md");
  const intro = text.slice(0, text.indexOf("## Use of the threat model"));
  const classes = read("security-audit/ATTACK-CLASSES.md");
  const parts = [
    intro,
    `## Method\n\n${section(text, "Method")}`,
    `## Severity and confidence\n\n${section(text, "Severity and confidence")}`,
    read("security-audit/unit-review/candidate-rules.md"),
    `## Attack classes\n\n${ORDINARY_CLASSES.map((name) => boldBlock(classes, name)).join("\n\n")}`,
    `## OWASP Top 10:2025\n\n${section(read("security-scan/references/OWASP.md"), "Categories")}\n\n${section(read("security-scan/references/OWASP.md"), "Mapping Rules")}`,
    HARNESS,
  ];
  return fillParts(parts.join("\n\n"));
}

export function companionGuides(names: string[]) {
  return names
    .map((name) => {
      const text = withoutSignals(read(`security-audit/${name}`));
      const more = text.indexOf("## More attack classes");
      return more === -1 ? text : text.slice(0, more).trim();
    })
    .join("\n\n");
}

export function verifyInstructions() {
  const text = read("security-audit/unit-review/verify.md");
  const body = text.slice(0, text.indexOf("## Output"));
  return fillParts(
    `${body}\n\n## How this harness works\n\nYou have no tools. The review data holds the files of the unit and the extra files the first reviewer asked for. When the deciding line is in a file you cannot see, the verdict is \`unclear\`. Give one verdict for each finding id.`,
  );
}
