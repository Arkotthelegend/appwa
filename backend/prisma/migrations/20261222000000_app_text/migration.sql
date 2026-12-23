CREATE TABLE "AppTextRevision" (
  "version" INTEGER PRIMARY KEY,
  "published" BOOLEAN NOT NULL,
  "overrides" JSONB NOT NULL,
  "actorId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AppTextRevision_published_version_idx" ON "AppTextRevision"("published", "version");
