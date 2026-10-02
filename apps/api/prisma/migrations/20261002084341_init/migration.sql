-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AssignmentCompletion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "assignmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "submissionText" TEXT,
    "submittedAt" DATETIME,
    "score" REAL,
    "feedback" TEXT,
    "gradedAt" DATETIME,
    "gradedById" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AssignmentCompletion_gradedById_fkey" FOREIGN KEY ("gradedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AssignmentCompletion_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentCompletion_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AssignmentCompletion" ("assignmentId", "done", "feedback", "gradedAt", "gradedById", "id", "score", "studentId", "submissionText", "submittedAt", "updatedAt") SELECT "assignmentId", "done", "feedback", "gradedAt", "gradedById", "id", "score", "studentId", "submissionText", "submittedAt", "updatedAt" FROM "AssignmentCompletion";
DROP TABLE "AssignmentCompletion";
ALTER TABLE "new_AssignmentCompletion" RENAME TO "AssignmentCompletion";
CREATE INDEX "AssignmentCompletion_gradedById_idx" ON "AssignmentCompletion"("gradedById");
CREATE UNIQUE INDEX "AssignmentCompletion_assignmentId_studentId_key" ON "AssignmentCompletion"("assignmentId", "studentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
