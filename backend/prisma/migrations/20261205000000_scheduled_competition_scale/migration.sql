BEGIN;
ALTER TABLE "CompetitionEvent" ADD COLUMN "entryEndsAt" TIMESTAMP(3);
ALTER TABLE "CompetitionEvent" DROP CONSTRAINT "CompetitionEvent_window_check";
ALTER TABLE "CompetitionEvent" ADD CONSTRAINT "CompetitionEvent_window_check" CHECK (
  "durationSeconds" BETWEEN 60 AND 7200 AND capacity BETWEEN 2 AND 1000
  AND "endsAt" >= "startsAt" + "durationSeconds" * interval '1 second'
  AND (("format" = 'DAILY' AND "endsAt" = "startsAt" + interval '1 day' AND "entryEndsAt" IS NULL)
    OR ("format" = 'SCHEDULED_WINDOW'
      AND ("endsAt" + interval '6 hours 30 minutes')::date = ("startsAt" + interval '6 hours 30 minutes')::date
      AND ("entryEndsAt" IS NULL OR ("entryEndsAt" > "startsAt" AND "entryEndsAt" <= "endsAt"))))
);
DROP INDEX "CompetitionEvent_one_daily";
CREATE UNIQUE INDEX "CompetitionEvent_one_daily"
  ON "CompetitionEvent" ((("startsAt" + interval '6 hours 30 minutes')::date))
  WHERE status NOT IN ('DRAFT', 'CANCELLED') AND format = 'DAILY';
COMMIT;
