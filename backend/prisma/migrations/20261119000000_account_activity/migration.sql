BEGIN;

ALTER TABLE "AppUser"
  ADD COLUMN "displayName" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "lastActiveDay" DATE;

CREATE INDEX "AppUser_lastActiveDay_idx" ON "AppUser"("lastActiveDay");

COMMIT;
