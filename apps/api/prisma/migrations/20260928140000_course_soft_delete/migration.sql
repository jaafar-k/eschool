-- Soft-delete support for courses
ALTER TABLE "Course" ADD COLUMN "deletedAt" DATETIME;
CREATE INDEX "Course_classId_idx" ON "Course"("classId");
CREATE INDEX "Course_teacherId_idx" ON "Course"("teacherId");
