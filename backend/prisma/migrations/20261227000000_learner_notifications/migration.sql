CREATE TABLE "AppAnnouncement" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'ANNOUNCEMENT',
    "titleEn" TEXT NOT NULL,
    "titleMy" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "bodyMy" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnnouncementRead" (
    "userId" UUID NOT NULL,
    "announcementId" UUID NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnnouncementRead_pkey" PRIMARY KEY ("userId", "announcementId")
);

CREATE TABLE "LearnerNotification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleMy" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "bodyMy" TEXT NOT NULL,
    "referenceId" UUID,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "LearnerNotification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AppAnnouncement_published_createdAt_idx" ON "AppAnnouncement"("published", "createdAt" DESC);
CREATE INDEX "AnnouncementRead_announcementId_idx" ON "AnnouncementRead"("announcementId");
CREATE INDEX "LearnerNotification_userId_readAt_createdAt_idx" ON "LearnerNotification"("userId", "readAt", "createdAt" DESC);
CREATE INDEX "LearnerNotification_userId_category_createdAt_idx" ON "LearnerNotification"("userId", "category", "createdAt" DESC);

ALTER TABLE "AnnouncementRead" ADD CONSTRAINT "AnnouncementRead_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnnouncementRead" ADD CONSTRAINT "AnnouncementRead_announcementId_fkey"
    FOREIGN KEY ("announcementId") REFERENCES "AppAnnouncement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LearnerNotification" ADD CONSTRAINT "LearnerNotification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
