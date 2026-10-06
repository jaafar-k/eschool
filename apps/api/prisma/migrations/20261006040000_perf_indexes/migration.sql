-- Performance indexes for dashboard aggregates and message pagination
CREATE INDEX IF NOT EXISTS "GradeEntry_classId_idx" ON "GradeEntry"("classId");
CREATE INDEX IF NOT EXISTS "GradeEntry_deletedAt_idx" ON "GradeEntry"("deletedAt");
CREATE INDEX IF NOT EXISTS "GradeEntry_classId_deletedAt_idx" ON "GradeEntry"("classId", "deletedAt");
CREATE INDEX IF NOT EXISTS "AssignmentCompletion_assignmentId_done_idx" ON "AssignmentCompletion"("assignmentId", "done");
CREATE INDEX IF NOT EXISTS "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");
