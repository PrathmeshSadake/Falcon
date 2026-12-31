# Falcon


Falcon reviews GitHub pull requests and scans whole repositories for security issues.

- **Pull request reviews** score risk, mark the lines that matter, and post comments with suggested fixes on GitHub.
- **Security scans** check a connected repository in the background and list each issue with a level: critical, high, medium, low or unrated. Every scan also has a Markdown report.

## How it works

```mermaid
flowchart LR
  GitHub -- webhook --> Falcon[Falcon: Next.js, tRPC]
  User --> Falcon
  Falcon -- job --> Inngest
  Inngest -- code and diffs --> OpenAI
  Inngest -- package versions --> OSV
  Inngest -- results --> Postgres
  Inngest -- comments --> GitHub
```

A repository scan has these steps:

1. Read the default branch from GitHub and pick the source files most likely to matter.
2. Look for committed credentials. Values are never stored or shown.
3. Check pinned packages in the lockfiles against [OSV](https://osv.dev).
4. Review the code in batches with OpenAI. Detected secrets are removed first.
5. Send every candidate to a second review that tries to disprove it, and drop the ones that fail.
6. Save the findings, the coverage and the Markdown report.

The review prompts come from local copies of two open source skills in [`src/skills`](src/skills/README.md). A scan reads code and never runs it, so treat findings as strong leads.

## Run locally

You need Node.js 22, Docker and Bun.

```bash
cp .env.example .env
docker compose up -d
bun install
bun run db:migrate
bun run db:generate
bun run dev
```

In a second terminal, start the background worker:

```bash
bun run inngest:dev
```

Open [http://localhost:3000](http://localhost:3000). Postgres is published on port **5434**. The Inngest dashboard is at [http://localhost:8288](http://localhost:8288).

### Environment variables

| Name | Needed | Value |
| --- | --- | --- |
| `APP_URL`, `BETTER_AUTH_URL` | Yes | `http://localhost:3000` |
| `DATABASE_URL` | Yes | The Postgres connection string |
| `BETTER_AUTH_SECRET` | Yes | `openssl rand -base64 32` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Yes | A GitHub OAuth app with the callback `http://localhost:3000/api/auth/callback/github` |
| `GITHUB_WEBHOOK_SECRET` | Yes | `openssl rand -hex 32` |
| `GITHUB_WEBHOOK_URL` | Yes | A public URL that forwards to `/api/webhooks/github` |
| `OPENAI_API_KEY` | Yes | An OpenAI API key |
| `OPENAI_MODEL` | No | Default `gpt-6.2-sol` |
| `SCAN_MAX_FILES` | No | Source files reviewed per scan, default `250` |
| `INNGEST_DEV` | Local | `1` |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | Production | From Inngest Cloud |
| `REDIS_URL` | No | Turns on the GitHub cache and hourly limits |

### Automatic pull request reviews

GitHub must be able to reach your machine. Create a channel at [smee.io](https://smee.io), set it as `GITHUB_WEBHOOK_URL`, then forward it:

```bash
npx smee-client --url https://smee.io/YOUR_CHANNEL --target http://localhost:3000/api/webhooks/github
```

Scans and manual reviews work without this.

## Checks

```bash
bun run lint
bun run typecheck
bun run test
bun run build
```

## Deploy

`docker-compose.full.yml` runs the production images locally behind NGINX on port 8080. It reads `.env.docker.local`.

The project guide covers AWS and CI/CD in phases 13 and 14. Neither is set up in this repository yet.
