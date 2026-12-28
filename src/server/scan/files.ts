import type { FileRef } from "./types";

const SKIP_DIRS =
  /(^|\/)(node_modules|vendor|dist|build|out|coverage|\.next|\.git|target|__pycache__|\.venv|venv|generated|__snapshots__|third_party)\//;
const SKIP_FILES = /(\.min\.(js|css)|\.map|\.snap|\.d\.ts)$/;
const CODE =
  /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|vue|svelte|astro|py|rb|php|go|rs|java|kt|kts|scala|cs|c|cc|cpp|h|hpp|swift|m|mm|ex|exs|dart|lua|pl|sh|bash|zsh|ps1|sql|prisma|graphql|gql|proto|tf|hcl|html|htm|erb|ejs|hbs|sol)$/i;
const CONFIG =
  /(^|\/)(Dockerfile[^/]*|Containerfile|docker-compose[^/]*\.ya?ml|package\.json|next\.config\.\w+|vercel\.json|netlify\.toml|wrangler\.(toml|jsonc?)|serverless\.ya?ml|nginx[^/]*\.conf|[^/]*\.conf(\.template)?|\.npmrc|settings\.py|application\.(ya?ml|properties)|Jenkinsfile|\.gitlab-ci\.yml)$|^\.github\/workflows\/.+\.ya?ml$|(^|\/)(k8s|kubernetes|helm|deploy|infra)\/.+\.ya?ml$/i;
const SECRET_PRONE =
  /(^|\/)(\.env[^/]*|\.npmrc|\.pypirc|\.netrc|credentials[^/]*|secrets?[^/]*|id_rsa|id_ed25519)$|\.(pem|key|json|ya?ml|toml|ini|properties|cfg|conf|xml|tfvars|ipynb|txt|md)$/i;
const LOCKFILE =
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lock|requirements[^/]*\.txt|poetry\.lock|uv\.lock|Cargo\.lock|go\.mod|Gemfile\.lock|composer\.lock)$/;
const UNSUPPORTED_MANIFEST =
  /(^|\/)(pom\.xml|build\.gradle(\.kts)?|Pipfile\.lock|bun\.lockb|packages\.lock\.json|pubspec\.lock|mix\.lock|Package\.resolved)$/;
const TEST = /(^|\/)(tests?|__tests__|spec|e2e|fixtures?|examples?|docs?|mocks?)\/|[._-](test|spec|stories)\.\w+$/i;
const SENSITIVE =
  /auth|login|session|token|oauth|password|crypt|secret|permission|role|admin|middleware|proxy|guard|webhook|payment|billing|checkout|upload|download|export|import|query|sql|exec|shell|template|redirect|cors|csrf/i;
const ENTRYPOINT =
  /(^|\/)(api|routes?|controllers?|handlers?|server|actions?|resolvers?|views|endpoints?|functions|lambda|workers?|jobs?)(\/|\.\w+$)|(^|\/)route\.\w+$/i;

const MAX_AUDIT_BYTES = 120_000;
const MAX_SECRET_BYTES = 500_000;
const MAX_SECRET_FILES = 800;
const MAX_LOCKFILES = 25;

export function isTestPath(path: string) {
  return TEST.test(path);
}

function priority(path: string) {
  let score = 0;
  if (ENTRYPOINT.test(path)) score += 4;
  if (SENSITIVE.test(path)) score += 4;
  if (CONFIG.test(path)) score += 3;
  if (CODE.test(path)) score += 1;
  if (TEST.test(path)) score -= 10;
  return score;
}

export function selectFiles(tree: FileRef[], maxFiles: number) {
  const usable = tree.filter(
    (f) => f.size > 0 && !SKIP_DIRS.test(f.path) && !SKIP_FILES.test(f.path),
  );
  const ranked = [...usable].sort(
    (a, b) => priority(b.path) - priority(a.path) || a.path.localeCompare(b.path),
  );

  const lockfiles = usable.filter((f) => LOCKFILE.test(f.path));
  const source = ranked.filter(
    (f) => (CODE.test(f.path) || CONFIG.test(f.path)) && !LOCKFILE.test(f.path),
  );
  const auditable = source.filter((f) => f.size <= MAX_AUDIT_BYTES);
  const secretFiles = ranked.filter(
    (f) =>
      f.size <= MAX_SECRET_BYTES &&
      !LOCKFILE.test(f.path) &&
      (CODE.test(f.path) || CONFIG.test(f.path) || SECRET_PRONE.test(f.path)),
  );

  return {
    audit: auditable.slice(0, maxFiles),
    sourceTotal: source.length,
    secrets: secretFiles.slice(0, MAX_SECRET_FILES),
    secretsTotal: secretFiles.length,
    lockfiles: lockfiles.slice(0, MAX_LOCKFILES),
    lockfilesTotal: lockfiles.length,
    unsupportedManifests: usable
      .filter((f) => UNSUPPORTED_MANIFEST.test(f.path))
      .map((f) => f.path),
  };
}

// Neighbouring files share a batch so the reviewer sees related code together.
export function batchFiles(files: FileRef[], maxBytes = 60_000) {
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
  const batches: FileRef[][] = [];
  let current: FileRef[] = [];
  let size = 0;

  for (const file of sorted) {
    if (current.length && size + file.size > maxBytes) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(file);
    size += file.size;
  }
  if (current.length) batches.push(current);
  return batches;
}
