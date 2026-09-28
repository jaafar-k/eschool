-- AlterTable
ALTER TABLE "School" ADD COLUMN "logoUrl" TEXT;
ALTER TABLE "School" ADD COLUMN "primaryColor" TEXT;
ALTER TABLE "School" ADD COLUMN "secondaryColor" TEXT;

-- AlterTable
ALTER TABLE "GradeEntry" ADD COLUMN "courseId" TEXT REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
