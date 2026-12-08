BEGIN;

CREATE TYPE "SchoolGrade" AS ENUM ('G10', 'G11', 'G12');
CREATE TYPE "SubjectCombination" AS ENUM ('BIO', 'ECO');
CREATE TYPE "CurriculumSubject" AS ENUM (
  'MYANMAR',
  'ENGLISH',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'ECONOMICS'
);
CREATE TYPE "CurriculumApplicability" AS ENUM ('COMMON', 'BIO', 'ECO');
CREATE TYPE "DailyExamOccurrenceStatus" AS ENUM (
  'PREPARING',
  'SCHEDULED',
  'OPEN',
  'ENTRY_CLOSED',
  'FINALIZING',
  'COMPLETED',
  'CANCELLED',
  'UNAVAILABLE'
);
CREATE TYPE "DailyExamEntryStatus" AS ENUM ('IN_PROGRESS', 'VERIFIED', 'INVALIDATED');

ALTER TABLE "AppUser"
  ADD COLUMN "schoolGrade" "SchoolGrade",
  ADD COLUMN "subjectCombination" "SubjectCombination",
  ADD COLUMN "curriculumUpdatedAt" TIMESTAMP(3);

ALTER TABLE "AppUser"
  ADD CONSTRAINT "AppUser_curriculum_pair_check" CHECK (
    ("schoolGrade" IS NULL AND "subjectCombination" IS NULL)
    OR ("schoolGrade" IS NOT NULL AND "subjectCombination" IS NOT NULL)
  );

ALTER TABLE "Subject"
  ADD COLUMN "schoolGrade" "SchoolGrade",
  ADD COLUMN "curriculumSubject" "CurriculumSubject",
  ADD COLUMN "applicability" "CurriculumApplicability";

ALTER TABLE "Subject"
  ADD CONSTRAINT "Subject_curriculum_consistency_check" CHECK (
    ("schoolGrade" IS NULL AND "curriculumSubject" IS NULL AND "applicability" IS NULL)
    OR (
      "schoolGrade" IS NOT NULL
      AND "curriculumSubject" IS NOT NULL
      AND "applicability" IS NOT NULL
      AND (
        ("curriculumSubject" = 'BIOLOGY' AND "applicability" = 'BIO')
        OR ("curriculumSubject" = 'ECONOMICS' AND "applicability" = 'ECO')
        OR ("curriculumSubject" NOT IN ('BIOLOGY', 'ECONOMICS') AND "applicability" = 'COMMON')
      )
    )
  );

CREATE INDEX "Subject_schoolGrade_applicability_idx" ON "Subject"("schoolGrade", "applicability");
CREATE UNIQUE INDEX "Subject_grade_curriculum_unique"
  ON "Subject"("schoolGrade", "curriculumSubject")
  WHERE "schoolGrade" IS NOT NULL AND "curriculumSubject" IS NOT NULL;

CREATE TABLE "DailyExamConfiguration" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "version" INTEGER NOT NULL DEFAULT 1,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Yangon',
  "startMinuteOfDay" INTEGER NOT NULL DEFAULT 1080,
  "entryWindowSeconds" INTEGER NOT NULL DEFAULT 300,
  "durationSeconds" INTEGER NOT NULL DEFAULT 60,
  "questionCount" INTEGER NOT NULL DEFAULT 18,
  "questionType" "QuestionType" NOT NULL DEFAULT 'SINGLE_CHOICE',
  "correctPoints" INTEGER NOT NULL DEFAULT 1,
  "incorrectPoints" INTEGER NOT NULL DEFAULT 0,
  "unansweredPoints" INTEGER NOT NULL DEFAULT 0,
  "maximumAttemptsPerDay" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedById" UUID,
  CONSTRAINT "DailyExamConfiguration_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyExamConfiguration_bounds_check" CHECK (
    "startMinuteOfDay" BETWEEN 0 AND 1439
    AND "entryWindowSeconds" BETWEEN 60 AND 3600
    AND "durationSeconds" BETWEEN 60 AND 3600
    AND "questionCount" BETWEEN 6 AND 50
    AND "questionType" = 'SINGLE_CHOICE'
    AND "maximumAttemptsPerDay" = 1
    AND ("startMinuteOfDay" * 60 + "entryWindowSeconds" + "durationSeconds") <= 86400
  )
);

INSERT INTO "DailyExamConfiguration" (
  "id", "version", "enabled", "timezone", "startMinuteOfDay",
  "entryWindowSeconds", "durationSeconds", "questionCount", "questionType",
  "correctPoints", "incorrectPoints", "unansweredPoints", "maximumAttemptsPerDay", "updatedAt"
) VALUES (
  'default', 1, true, 'Asia/Yangon', 1080,
  300, 60, 18, 'SINGLE_CHOICE',
  1, 0, 0, 1, CURRENT_TIMESTAMP
) ON CONFLICT ("id") DO NOTHING;

CREATE TABLE "DailyExamOccurrence" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "eventDate" TEXT NOT NULL,
  "schoolGrade" "SchoolGrade" NOT NULL,
  "status" "DailyExamOccurrenceStatus" NOT NULL DEFAULT 'PREPARING',
  "configVersion" INTEGER NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Yangon',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "entryClosesAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "durationSeconds" INTEGER NOT NULL,
  "questionCount" INTEGER NOT NULL,
  "scoring" JSONB NOT NULL,
  "subjectAllocation" JSONB NOT NULL,
  "unavailableReason" TEXT,
  "cancelReason" TEXT,
  "cancelledAt" TIMESTAMP(3),
  "finalizedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyExamOccurrence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyExamOccurrence_window_check" CHECK (
    "startsAt" < "entryClosesAt"
    AND "endsAt" = "entryClosesAt" + ("durationSeconds" * interval '1 second')
    AND "durationSeconds" BETWEEN 60 AND 3600
    AND "questionCount" BETWEEN 6 AND 50
  )
);

CREATE UNIQUE INDEX "DailyExamOccurrence_eventDate_schoolGrade_key"
  ON "DailyExamOccurrence"("eventDate", "schoolGrade");
CREATE INDEX "DailyExamOccurrence_status_endsAt_idx"
  ON "DailyExamOccurrence"("status", "endsAt");
CREATE INDEX "DailyExamOccurrence_eventDate_status_idx"
  ON "DailyExamOccurrence"("eventDate", "status");

CREATE TABLE "DailyExamPaper" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "occurrenceId" UUID NOT NULL,
  "schoolGrade" "SchoolGrade" NOT NULL,
  "subjectCombination" "SubjectCombination" NOT NULL,
  "checksum" TEXT NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyExamPaper_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyExamPaper_occurrenceId_fkey" FOREIGN KEY ("occurrenceId")
    REFERENCES "DailyExamOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DailyExamPaper_occurrenceId_subjectCombination_key"
  ON "DailyExamPaper"("occurrenceId", "subjectCombination");
CREATE UNIQUE INDEX "DailyExamPaper_id_occurrenceId_key"
  ON "DailyExamPaper"("id", "occurrenceId");

CREATE TABLE "DailyExamPaperItem" (
  "paperId" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "revisionId" UUID NOT NULL,
  "curriculumSubject" "CurriculumSubject" NOT NULL,
  CONSTRAINT "DailyExamPaperItem_pkey" PRIMARY KEY ("paperId", "position"),
  CONSTRAINT "DailyExamPaperItem_paperId_fkey" FOREIGN KEY ("paperId")
    REFERENCES "DailyExamPaper"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "DailyExamPaperItem_revisionId_fkey" FOREIGN KEY ("revisionId")
    REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DailyExamPaperItem_paperId_revisionId_key"
  ON "DailyExamPaperItem"("paperId", "revisionId");
CREATE INDEX "DailyExamPaperItem_revisionId_idx"
  ON "DailyExamPaperItem"("revisionId");

ALTER TABLE "PracticeSession"
  ALTER COLUMN "subjectId" DROP NOT NULL,
  ADD COLUMN "dailyExamPaperId" UUID;

ALTER TABLE "PracticeSession"
  ADD CONSTRAINT "PracticeSession_dailyExamPaperId_fkey" FOREIGN KEY ("dailyExamPaperId")
    REFERENCES "DailyExamPaper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "PracticeSession_dailyExamPaperId_idx"
  ON "PracticeSession"("dailyExamPaperId");

ALTER TABLE "PracticeSession"
  ADD CONSTRAINT "PracticeSession_subject_or_daily_exam_check" CHECK (
    ("subjectId" IS NOT NULL AND "dailyExamPaperId" IS NULL)
    OR (
      "subjectId" IS NULL
      AND "dailyExamPaperId" IS NOT NULL
      AND "competitionEventId" IS NULL
      AND mode = 'EXAM'
      AND source = 'ONLINE'
    )
  );

CREATE TABLE "DailyExamEntry" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "eventDate" TEXT NOT NULL,
  "occurrenceId" UUID NOT NULL,
  "paperId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "examSessionId" UUID NOT NULL,
  "schoolGrade" "SchoolGrade" NOT NULL,
  "subjectCombination" "SubjectCombination" NOT NULL,
  "displayName" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "deadline" TIMESTAMP(3) NOT NULL,
  "score" INTEGER,
  "correctCount" INTEGER,
  "incorrectCount" INTEGER,
  "unansweredCount" INTEGER,
  "answeredCount" INTEGER,
  "durationMs" INTEGER,
  "verifiedAt" TIMESTAMP(3),
  "status" "DailyExamEntryStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "invalidatedReason" TEXT,
  CONSTRAINT "DailyExamEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyExamEntry_occurrenceId_fkey" FOREIGN KEY ("occurrenceId")
    REFERENCES "DailyExamOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "DailyExamEntry_paperId_fkey" FOREIGN KEY ("paperId")
    REFERENCES "DailyExamPaper"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "DailyExamEntry_userId_fkey" FOREIGN KEY ("userId")
    REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "DailyExamEntry_examSessionId_fkey" FOREIGN KEY ("examSessionId")
    REFERENCES "PracticeSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "DailyExamEntry_verified_check" CHECK (
    status <> 'VERIFIED'
    OR (
      score IS NOT NULL
      AND "correctCount" IS NOT NULL
      AND "incorrectCount" IS NOT NULL
      AND "unansweredCount" IS NOT NULL
      AND "answeredCount" IS NOT NULL
      AND "durationMs" IS NOT NULL
      AND "verifiedAt" IS NOT NULL
      AND "correctCount" BETWEEN 0 AND "answeredCount"
      AND "incorrectCount" >= 0
      AND "unansweredCount" >= 0
      AND "durationMs" >= 0
    )
  )
);

CREATE UNIQUE INDEX "DailyExamEntry_examSessionId_key" ON "DailyExamEntry"("examSessionId");
CREATE UNIQUE INDEX "DailyExamEntry_eventDate_userId_key" ON "DailyExamEntry"("eventDate", "userId");
CREATE INDEX "DailyExamEntry_occurrenceId_status_score_correctCount_durat_idx"
  ON "DailyExamEntry"("occurrenceId", "status", "score" DESC, "correctCount" DESC, "durationMs", "userId");
CREATE INDEX "DailyExamEntry_userId_eventDate_idx"
  ON "DailyExamEntry"("userId", "eventDate" DESC);

CREATE TABLE "DailyExamSchedulerRun" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "trigger" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL,
  "eventDate" TEXT NOT NULL,
  "summary" JSONB NOT NULL,
  "error" TEXT,
  CONSTRAINT "DailyExamSchedulerRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DailyExamSchedulerRun_startedAt_idx"
  ON "DailyExamSchedulerRun"("startedAt" DESC);

-- Extend check_item_bank() to enforce ranked bank & fixed paper items for both
-- legacy CompetitionEvent and automated DailyExamPaper sessions.
CREATE OR REPLACE FUNCTION "check_item_bank"() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "PracticeSession" s
    JOIN "QuestionRevision" r ON r.id = NEW."revisionId"
    JOIN "Question" q ON q.id = r."questionId"
    WHERE s.id = NEW."sessionId"
      AND q."rankedOnly" = (s."competitionEventId" IS NOT NULL OR s."dailyExamPaperId" IS NOT NULL)
      AND (
        s."competitionEventId" IS NULL
        OR EXISTS (
          SELECT 1 FROM "CompetitionQuestion" c
          WHERE c."eventId" = s."competitionEventId"
            AND c."revisionId" = NEW."revisionId"
            AND c.position = NEW.position
        )
      )
      AND (
        s."dailyExamPaperId" IS NULL
        OR EXISTS (
          SELECT 1 FROM "DailyExamPaperItem" d
          WHERE d."paperId" = s."dailyExamPaperId"
            AND d."revisionId" = NEW."revisionId"
            AND d.position = NEW.position
        )
      )
  ) THEN
    RAISE EXCEPTION 'Question is outside the session bank or fixed set';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION "protect_daily_exam_paper_item"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Daily exam paper items are immutable';
END;
$$;

CREATE TRIGGER "DailyExamPaperItem_immutable"
  BEFORE UPDATE OR DELETE ON "DailyExamPaperItem"
  FOR EACH ROW EXECUTE FUNCTION "protect_daily_exam_paper_item"();

CREATE FUNCTION "protect_daily_exam_entry"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE'
    OR OLD.status = 'INVALIDATED'
    OR (
      OLD.status = 'VERIFIED'
      AND (
        NEW.status <> 'INVALIDATED'
        OR (to_jsonb(OLD) - 'status' - 'invalidatedReason') <> (to_jsonb(NEW) - 'status' - 'invalidatedReason')
      )
    ) THEN
    RAISE EXCEPTION 'Daily exam entry history is immutable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "DailyExamEntry_protect"
  BEFORE UPDATE OR DELETE ON "DailyExamEntry"
  FOR EACH ROW EXECUTE FUNCTION "protect_daily_exam_entry"();

COMMIT;
