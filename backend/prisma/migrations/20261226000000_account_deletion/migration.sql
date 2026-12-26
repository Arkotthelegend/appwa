ALTER TABLE "AppUser" ADD COLUMN "deletedAt" TIMESTAMPTZ(6);
CREATE INDEX "AppUser_deletedAt_idx" ON "AppUser"("deletedAt");
