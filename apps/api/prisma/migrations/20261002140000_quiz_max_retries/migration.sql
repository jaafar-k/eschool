-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN "maxRetries" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "AssignmentCompletion" ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0;
