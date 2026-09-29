-- Soft-delete support for admin-covered entities
ALTER TABLE "Semester" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "ClassGroup" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "ClassRoom" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "AttendanceSession" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Announcement" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "GradeEntry" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Assignment" ADD COLUMN "deletedAt" DATETIME;
