# Falcon

Falcon reviews GitHub pull requests. It scores risk, marks the lines that matter, and posts review comments with suggested fixes.

## How a review runs

![How a review moves through Falcon: a webhook becomes a review job, a diff goes to Claude, the result is saved in Postgres, and comments return to GitHub](docs/architecture.jpg)

GitHub sends a webhook when a pull request is opened or updated. Falcon checks the signature, then Inngest runs the review: the diff goes to the model, the risk score and comments are saved in Postgres, and the same comments are posted on the pull request.

In production the app runs as a container on ECS Fargate, behind an Application Load Balancer and NGINX. GitHub Actions assumes an AWS role with OIDC, pushes the image to ECR, runs migrations, and updates the service. The database is RDS. Redis is optional.

## Stack

Next.js, tRPC, TanStack Query, Prisma, PostgreSQL, Better Auth, Inngest, the Vercel AI SDK, Docker, NGINX, and AWS (ECS Fargate, ECR, ALB, RDS). Deploys go through GitHub Actions.

## Run locally

You need Node.js 22, Docker, and Bun.

```bash
cp .env.example .env
docker compose up -d
bun install
bun run db:migrate
bun run dev
```

In a second terminal:

```bash
bun run inngest:dev
```

Open [http://localhost:3000](http://localhost:3000). Postgres is published on port **5434** so it does not collide with other databases on this machine. Before you sign in, fill in the GitHub OAuth app, the webhook secret, and an Anthropic key in `.env`.
