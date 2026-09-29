-- Timetable: break sessions (ScheduleSession.kind) and holidays

-- CreateTable
CREATE TABLE "ScheduleHoliday" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "schoolId" TEXT NOT NULL,
    "classId" TEXT,
    "date" DATETIME NOT NULL,
    "name" TEXT NOT NULL,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ScheduleHoliday_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScheduleHoliday_classId_fkey" FOREIGN KEY ("classId") REFERENCES "ClassRoom" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ScheduleSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "classId" TEXT NOT NULL,
    "courseId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'LESSON',
    "title" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "room" TEXT NOT NULL DEFAULT '',
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScheduleSession_classId_fkey" FOREIGN KEY ("classId") REFERENCES "ClassRoom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScheduleSession_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ScheduleSession" ("classId", "courseId", "createdAt", "deletedAt", "endsAt", "id", "room", "startsAt", "subject", "title") SELECT "classId", "courseId", "createdAt", "deletedAt", "endsAt", "id", "room", "startsAt", "subject", "title" FROM "ScheduleSession";
DROP TABLE "ScheduleSession";
ALTER TABLE "new_ScheduleSession" RENAME TO "ScheduleSession";
CREATE INDEX "ScheduleSession_classId_idx" ON "ScheduleSession"("classId");
CREATE INDEX "ScheduleSession_startsAt_idx" ON "ScheduleSession"("startsAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ScheduleHoliday_schoolId_date_idx" ON "ScheduleHoliday"("schoolId", "date");

-- CreateIndex
CREATE INDEX "ScheduleHoliday_classId_idx" ON "ScheduleHoliday"("classId");
