-- Hot-path indexes for tenant scoping, lists, and soft-delete filters
CREATE INDEX IF NOT EXISTS "User_schoolId_idx" ON "User"("schoolId");
CREATE INDEX IF NOT EXISTS "User_schoolId_deletedAt_idx" ON "User"("schoolId", "deletedAt");
CREATE INDEX IF NOT EXISTS "User_schoolId_role_idx" ON "User"("schoolId", "role");
CREATE INDEX IF NOT EXISTS "RefreshToken_userId_idx" ON "RefreshToken"("userId");
CREATE INDEX IF NOT EXISTS "ClassRoom_schoolId_idx" ON "ClassRoom"("schoolId");
CREATE INDEX IF NOT EXISTS "ClassRoom_schoolId_deletedAt_idx" ON "ClassRoom"("schoolId", "deletedAt");
CREATE INDEX IF NOT EXISTS "ClassRoom_teacherId_idx" ON "ClassRoom"("teacherId");
CREATE INDEX IF NOT EXISTS "Enrollment_studentId_idx" ON "Enrollment"("studentId");
CREATE INDEX IF NOT EXISTS "AttendanceSession_classId_deletedAt_idx" ON "AttendanceSession"("classId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Announcement_classId_deletedAt_idx" ON "Announcement"("classId", "deletedAt");
CREATE INDEX IF NOT EXISTS "GradeEntry_studentId_deletedAt_idx" ON "GradeEntry"("studentId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Assignment_classId_deletedAt_idx" ON "Assignment"("classId", "deletedAt");
CREATE INDEX IF NOT EXISTS "Assignment_classId_deletedAt_dueAt_idx" ON "Assignment"("classId", "deletedAt", "dueAt");
CREATE INDEX IF NOT EXISTS "AssignmentCompletion_studentId_idx" ON "AssignmentCompletion"("studentId");
CREATE INDEX IF NOT EXISTS "Chapter_courseId_idx" ON "Chapter"("courseId");
CREATE INDEX IF NOT EXISTS "Lesson_chapterId_idx" ON "Lesson"("chapterId");
CREATE INDEX IF NOT EXISTS "ScheduleSession_classId_startsAt_idx" ON "ScheduleSession"("classId", "startsAt");
CREATE INDEX IF NOT EXISTS "Attachment_targetType_targetId_deletedAt_idx" ON "Attachment"("targetType", "targetId", "deletedAt");
