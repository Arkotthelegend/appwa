-- CreateTable
CREATE TABLE "QuestionImportSession" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "QuestionImportSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionImport" (
    "id" UUID NOT NULL,
    "selectionKey" TEXT NOT NULL,
    "previewId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "repository" TEXT NOT NULL,
    "commit" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "sourceSubject" TEXT NOT NULL,
    "chapter" TEXT NOT NULL,
    "subsection" TEXT,
    "subjectId" UUID NOT NULL,
    "topicId" UUID NOT NULL,
    "result" JSONB NOT NULL,
    "questionIds" UUID[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuestionImportSession_expiresAt_idx" ON "QuestionImportSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionImport_selectionKey_key" ON "QuestionImport"("selectionKey");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionImport_previewId_key" ON "QuestionImport"("previewId");

-- CreateIndex
CREATE INDEX "QuestionImport_grade_sourceSubject_chapter_subjectId_idx" ON "QuestionImport"("grade", "sourceSubject", "chapter", "subjectId");

-- CreateIndex
CREATE INDEX "QuestionImport_topicId_idx" ON "QuestionImport"("topicId");

-- CreateIndex
CREATE INDEX "QuestionImport_actorId_createdAt_idx" ON "QuestionImport"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "QuestionImportSession" ADD CONSTRAINT "QuestionImportSession_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionImport" ADD CONSTRAINT "QuestionImport_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionImport" ADD CONSTRAINT "QuestionImport_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionImport" ADD CONSTRAINT "QuestionImport_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
