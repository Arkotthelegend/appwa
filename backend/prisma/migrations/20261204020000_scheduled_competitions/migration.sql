BEGIN;
CREATE TYPE "CompetitionFormat" AS ENUM ('DAILY', 'SCHEDULED_WINDOW');
ALTER TABLE "CompetitionEvent" ADD COLUMN "format" "CompetitionFormat" NOT NULL DEFAULT 'DAILY';
ALTER TABLE "CompetitionEvent" DROP CONSTRAINT "CompetitionEvent_check";
ALTER TABLE "CompetitionEvent" ADD CONSTRAINT "CompetitionEvent_window_check" CHECK (
  "durationSeconds" BETWEEN 60 AND 7200 AND capacity BETWEEN 2 AND 200
  AND "endsAt" >= "startsAt" + "durationSeconds" * interval '1 second'
  AND (("format" = 'DAILY' AND "endsAt" = "startsAt" + interval '1 day')
    OR ("format" = 'SCHEDULED_WINDOW'
      AND ("endsAt" + interval '6 hours 30 minutes')::date = ("startsAt" + interval '6 hours 30 minutes')::date))
);
DROP INDEX "CompetitionEvent_one_daily";
CREATE UNIQUE INDEX "CompetitionEvent_one_daily"
  ON "CompetitionEvent" ((("startsAt" + interval '6 hours 30 minutes')::date))
  WHERE status NOT IN ('DRAFT', 'CANCELLED');
ALTER TABLE "PracticeSession" DROP CONSTRAINT "PracticeSession_mode_timing_check";
ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_mode_timing_check" CHECK (
  (mode = 'PRACTICE' AND deadline IS NULL AND "durationSeconds" IS NULL AND score IS NULL)
  OR (mode = 'EXAM' AND deadline IS NOT NULL AND "durationSeconds" IS NOT NULL
    AND "durationSeconds" BETWEEN 60 AND 7200
    AND (deadline = "createdAt" + "durationSeconds" * interval '1 second'
      OR ("competitionEventId" IS NOT NULL AND deadline > "createdAt"
        AND deadline < "createdAt" + "durationSeconds" * interval '1 second'))
    AND (("completedAt" IS NULL AND score IS NULL)
      OR ("completedAt" BETWEEN "createdAt" AND deadline AND score IS NOT NULL AND "completedAt" IS NOT NULL)))
);
COMMIT;
