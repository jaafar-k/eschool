-- AlterTable Assignment
ALTER TABLE "Assignment" ADD COLUMN "gradingMode" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Assignment" ADD COLUMN "maxScore" REAL;

-- AlterTable AssignmentCompletion
ALTER TABLE "AssignmentCompletion" ADD COLUMN "submissionText" TEXT;
ALTER TABLE "AssignmentCompletion" ADD COLUMN "submittedAt" DATETIME;
ALTER TABLE "AssignmentCompletion" ADD COLUMN "score" REAL;
ALTER TABLE "AssignmentCompletion" ADD COLUMN "feedback" TEXT;
ALTER TABLE "AssignmentCompletion" ADD COLUMN "gradedAt" DATETIME;
ALTER TABLE "AssignmentCompletion" ADD COLUMN "gradedById" TEXT;

-- CreateIndex
CREATE INDEX "AssignmentCompletion_gradedById_idx" ON "AssignmentCompletion"("gradedById");
