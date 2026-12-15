-- CreateEnum
CREATE TYPE "e_finding_source" AS ENUM ('CODE', 'DEPENDENCY', 'SECRET');

-- CreateEnum
CREATE TYPE "e_finding_verdict" AS ENUM ('CONFIRMED', 'NEEDS_VALIDATION', 'UNREVIEWED');

-- DropIndex
DROP INDEX "pull_request_githubId_key";

-- DropIndex
DROP INDEX "repository_githubId_key";

-- DropIndex
DROP INDEX "repository_userId_idx";

-- CreateTable
CREATE TABLE "scan" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "status" "e_review_status" NOT NULL DEFAULT 'PENDING',
    "stage" TEXT,
    "branch" TEXT,
    "commitSha" TEXT,
    "summary" TEXT,
    "reportMarkdown" TEXT,
    "error" TEXT,
    "coverage" JSONB,
    "filesTotal" INTEGER NOT NULL DEFAULT 0,
    "filesAudited" INTEGER NOT NULL DEFAULT 0,
    "batchesTotal" INTEGER NOT NULL DEFAULT 0,
    "batchesDone" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "scan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scan_finding" (
    "id" TEXT NOT NULL,
    "scanId" TEXT NOT NULL,
    "source" "e_finding_source" NOT NULL,
    "severity" "e_severity",
    "verdict" "e_finding_verdict" NOT NULL,
    "category" TEXT NOT NULL,
    "owasp" TEXT,
    "cwe" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "impact" TEXT,
    "recommendation" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "line" INTEGER,
    "trace" TEXT,
    "condition" TEXT,
    "references" TEXT[],

    CONSTRAINT "scan_finding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scan_repositoryId_createdAt_idx" ON "scan"("repositoryId", "createdAt");

-- CreateIndex
CREATE INDEX "scan_finding_scanId_idx" ON "scan_finding"("scanId");

-- CreateIndex
CREATE INDEX "repository_githubId_idx" ON "repository"("githubId");

-- CreateIndex
CREATE UNIQUE INDEX "repository_userId_githubId_key" ON "repository"("userId", "githubId");

-- AddForeignKey
ALTER TABLE "scan" ADD CONSTRAINT "scan_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_finding" ADD CONSTRAINT "scan_finding_scanId_fkey" FOREIGN KEY ("scanId") REFERENCES "scan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

