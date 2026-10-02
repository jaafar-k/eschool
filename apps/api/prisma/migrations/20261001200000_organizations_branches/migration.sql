-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Backfill one organization per existing school, then redefine School
INSERT INTO "Organization" ("id", "name", "createdAt")
SELECT lower(hex(randomblob(16))), "name", CURRENT_TIMESTAMP FROM "School";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_School" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "area" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "logoUrl" TEXT,
    "primaryColor" TEXT,
    "secondaryColor" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "School_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Pair each school with an organization by matching name (1:1 after backfill)
INSERT INTO "new_School" ("id", "organizationId", "name", "timezone", "logoUrl", "primaryColor", "secondaryColor", "createdAt")
SELECT s."id", o."id", s."name", s."timezone", s."logoUrl", s."primaryColor", s."secondaryColor", s."createdAt"
FROM "School" s
JOIN "Organization" o ON o."name" = s."name";

DROP TABLE "School";
ALTER TABLE "new_School" RENAME TO "School";
CREATE INDEX "School_organizationId_idx" ON "School"("organizationId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
