-- Backfill: prior graded quiz submissions count as one used attempt.
UPDATE "AssignmentCompletion" SET "attemptCount" = 1 WHERE "gradedAt" IS NOT NULL AND "attemptCount" = 0;
