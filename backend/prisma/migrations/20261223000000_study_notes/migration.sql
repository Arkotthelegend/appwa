CREATE TABLE "StudyNote" (
  "id" TEXT PRIMARY KEY,
  "version" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "group" TEXT NOT NULL,
  "status" TEXT NOT NULL CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  "working" JSONB NOT NULL,
  "live" JSONB,
  "liveVersion" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
