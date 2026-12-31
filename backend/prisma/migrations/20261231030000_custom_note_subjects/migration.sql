-- CreateTable
CREATE TABLE "StudyNoteSubject" (
    "key" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleMy" TEXT NOT NULL,
    "subtitleEn" TEXT NOT NULL DEFAULT '',
    "subtitleMy" TEXT NOT NULL DEFAULT '',
    "sections" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyNoteSubject_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "StudyNoteSubject_status_sortOrder_idx" ON "StudyNoteSubject"("status", "sortOrder");
