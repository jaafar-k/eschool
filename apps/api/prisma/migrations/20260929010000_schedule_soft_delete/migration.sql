-- Soft-delete for schedule sessions
ALTER TABLE "ScheduleSession" ADD COLUMN "deletedAt" DATETIME;
CREATE INDEX "ScheduleSession_classId_idx" ON "ScheduleSession"("classId");
CREATE INDEX "ScheduleSession_startsAt_idx" ON "ScheduleSession"("startsAt");
