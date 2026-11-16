BEGIN;

CREATE TYPE "LearningMode" AS ENUM ('PRACTICE', 'EXAM');

ALTER TABLE "PracticeSession"
  ALTER COLUMN "createdAt" SET DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  ADD COLUMN "mode" "LearningMode" NOT NULL DEFAULT 'PRACTICE',
  ADD COLUMN "deadline" TIMESTAMP(3),
  ADD COLUMN "durationSeconds" INTEGER,
  ADD COLUMN "score" INTEGER,
  ADD CONSTRAINT "PracticeSession_mode_timing_check" CHECK (
    ("mode" = 'PRACTICE' AND "deadline" IS NULL AND "durationSeconds" IS NULL AND "score" IS NULL)
    OR ("mode" = 'EXAM' AND "deadline" IS NOT NULL AND "durationSeconds" IS NOT NULL
      AND "durationSeconds" BETWEEN 60 AND 7200
      AND "deadline" = "createdAt" + "durationSeconds" * INTERVAL '1 second'
      AND (("completedAt" IS NULL AND "score" IS NULL)
        OR ("completedAt" BETWEEN "createdAt" AND "deadline" AND "score" IS NOT NULL AND "completedAt" IS NOT NULL)))
  );

CREATE INDEX "PracticeSession_userId_mode_completedAt_createdAt_id_idx"
  ON "PracticeSession"("userId", "mode", "completedAt", "createdAt", "id");
CREATE UNIQUE INDEX "PracticeSession_one_active_exam"
  ON "PracticeSession"("userId") WHERE "mode" = 'EXAM' AND "completedAt" IS NULL;

ALTER TABLE "PracticeItem"
  ADD COLUMN "visited" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "marked" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ExamSelection" (
  "itemId" UUID NOT NULL,
  "revisionId" UUID NOT NULL,
  "optionId" UUID NOT NULL,
  CONSTRAINT "ExamSelection_pkey" PRIMARY KEY ("itemId", "optionId"),
  CONSTRAINT "ExamSelection_itemId_revisionId_fkey" FOREIGN KEY ("itemId", "revisionId")
    REFERENCES "PracticeItem"("id", "revisionId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ExamSelection_optionId_revisionId_fkey" FOREIGN KEY ("optionId", "revisionId")
    REFERENCES "QuestionOption"("id", "revisionId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ExamSelection_optionId_revisionId_idx" ON "ExamSelection"("optionId", "revisionId");

ALTER TABLE "Answer" ALTER COLUMN "answeredAt" SET DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC');

CREATE TABLE "QuestionBookmark" (
  "userId" UUID NOT NULL,
  "questionId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  CONSTRAINT "QuestionBookmark_pkey" PRIMARY KEY ("userId", "questionId"),
  CONSTRAINT "QuestionBookmark_userId_fkey" FOREIGN KEY ("userId")
    REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "QuestionBookmark_questionId_fkey" FOREIGN KEY ("questionId")
    REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "QuestionBookmark_questionId_idx" ON "QuestionBookmark"("questionId");

COMMIT;
