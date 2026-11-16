BEGIN;

ALTER TABLE "AppUser" ADD COLUMN "firebaseProjectId" TEXT, ADD COLUMN "firebaseUid" TEXT;

CREATE UNIQUE INDEX "AppUser_firebaseProjectId_firebaseUid_key" ON "AppUser"("firebaseProjectId", "firebaseUid");

COMMIT;
