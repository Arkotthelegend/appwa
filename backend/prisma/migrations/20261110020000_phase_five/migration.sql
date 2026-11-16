BEGIN;

-- CreateEnum
CREATE TYPE "CompetitionStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'FINALIZING', 'FINALIZED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CompetitionEntryStatus" AS ENUM ('IN_PROGRESS', 'VERIFIED', 'INVALIDATED');

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "rankedOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PracticeSession" ADD COLUMN     "competitionEventId" UUID;

-- CreateTable
CREATE TABLE "CompetitionSeason" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "initialRating" INTEGER NOT NULL DEFAULT 1000,
    "kFactor" INTEGER NOT NULL DEFAULT 24,
    "leagues" JSONB NOT NULL,
    "rulesVersion" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "CompetitionSeason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionEvent" (
    "id" UUID NOT NULL,
    "seasonId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "scoring" JSONB NOT NULL,
    "minimumCompletedPractice" INTEGER NOT NULL DEFAULT 0,
    "checksum" TEXT NOT NULL,
    "status" "CompetitionStatus" NOT NULL DEFAULT 'DRAFT',
    "pairedAt" TIMESTAMP(3),
    "finalizedAt" TIMESTAMP(3),

    CONSTRAINT "CompetitionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionQuestion" (
    "eventId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CompetitionQuestion_pkey" PRIMARY KEY ("eventId","position")
);

-- CreateTable
CREATE TABLE "CompetitionEntry" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "examSessionId" UUID NOT NULL,
    "displayName" TEXT NOT NULL,
    "score" INTEGER,
    "correctCount" INTEGER,
    "answeredCount" INTEGER,
    "durationMs" INTEGER,
    "verifiedAt" TIMESTAMP(3),
    "status" "CompetitionEntryStatus" NOT NULL DEFAULT 'IN_PROGRESS',

    CONSTRAINT "CompetitionEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionSignal" (
    "entryId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text),

    CONSTRAINT "CompetitionSignal_pkey" PRIMARY KEY ("entryId","kind")
);

-- CreateTable
CREATE TABLE "UserRating" (
    "seasonId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "displayName" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "ratedMatches" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserRating_pkey" PRIMARY KEY ("seasonId","userId")
);

-- CreateTable
CREATE TABLE "RatedMatch" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "playerAId" UUID NOT NULL,
    "playerBId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "result" INTEGER NOT NULL,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "RatedMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RatingEvent" (
    "matchId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "ratingBefore" INTEGER NOT NULL,
    "ratingAfter" INTEGER NOT NULL,
    "delta" INTEGER NOT NULL,
    "calculationVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RatingEvent_pkey" PRIMARY KEY ("matchId","userId")
);

-- CreateTable
CREATE TABLE "CompetitionAchievement" (
    "seasonId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionAchievement_pkey" PRIMARY KEY ("seasonId","userId","code")
);

-- CreateTable
CREATE TABLE "CompetitionWeek" (
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "finalizedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionWeek_pkey" PRIMARY KEY ("startsAt")
);

-- CreateIndex
CREATE INDEX "CompetitionEvent_status_endsAt_idx" ON "CompetitionEvent"("status", "endsAt");

-- CreateIndex
CREATE INDEX "CompetitionEvent_seasonId_startsAt_idx" ON "CompetitionEvent"("seasonId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionQuestion_eventId_revisionId_key" ON "CompetitionQuestion"("eventId", "revisionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionEntry_examSessionId_key" ON "CompetitionEntry"("examSessionId");

-- CreateIndex
CREATE INDEX "CompetitionEntry_userId_verifiedAt_idx" ON "CompetitionEntry"("userId", "verifiedAt");

-- CreateIndex
CREATE INDEX "CompetitionEntry_eventId_status_score_correctCount_duration_idx" ON "CompetitionEntry"("eventId", "status", "score" DESC, "correctCount" DESC, "durationMs", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionEntry_examSessionId_eventId_userId_key" ON "CompetitionEntry"("examSessionId", "eventId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionEntry_eventId_userId_key" ON "CompetitionEntry"("eventId", "userId");

-- CreateIndex
CREATE INDEX "UserRating_seasonId_rating_ratedMatches_userId_idx" ON "UserRating"("seasonId", "rating" DESC, "ratedMatches" DESC, "userId");

-- CreateIndex
CREATE INDEX "RatedMatch_playerAId_playerBId_idx" ON "RatedMatch"("playerAId", "playerBId");

-- CreateIndex
CREATE UNIQUE INDEX "RatedMatch_eventId_position_key" ON "RatedMatch"("eventId", "position");

-- CreateIndex
CREATE INDEX "RatingEvent_userId_createdAt_matchId_idx" ON "RatingEvent"("userId", "createdAt", "matchId");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeSession_competitionEventId_userId_key" ON "PracticeSession"("competitionEventId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeSession_id_competitionEventId_userId_key" ON "PracticeSession"("id", "competitionEventId", "userId");

-- AddForeignKey
ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_competitionEventId_fkey" FOREIGN KEY ("competitionEventId") REFERENCES "CompetitionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEvent" ADD CONSTRAINT "CompetitionEvent_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "CompetitionSeason"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEvent" ADD CONSTRAINT "CompetitionEvent_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionQuestion" ADD CONSTRAINT "CompetitionQuestion_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CompetitionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionQuestion" ADD CONSTRAINT "CompetitionQuestion_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CompetitionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_examSessionId_eventId_userId_fkey" FOREIGN KEY ("examSessionId", "eventId", "userId") REFERENCES "PracticeSession"("id", "competitionEventId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionSignal" ADD CONSTRAINT "CompetitionSignal_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CompetitionEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRating" ADD CONSTRAINT "UserRating_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "CompetitionSeason"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRating" ADD CONSTRAINT "UserRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatedMatch" ADD CONSTRAINT "RatedMatch_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CompetitionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatedMatch" ADD CONSTRAINT "RatedMatch_playerAId_fkey" FOREIGN KEY ("playerAId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatedMatch" ADD CONSTRAINT "RatedMatch_playerBId_fkey" FOREIGN KEY ("playerBId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingEvent" ADD CONSTRAINT "RatingEvent_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "RatedMatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingEvent" ADD CONSTRAINT "RatingEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionAchievement" ADD CONSTRAINT "CompetitionAchievement_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "CompetitionSeason"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionAchievement" ADD CONSTRAINT "CompetitionAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PracticeSession" ADD CHECK ("competitionEventId" IS NULL OR (mode = 'EXAM' AND source = 'ONLINE'));
ALTER TABLE "CompetitionSeason" ADD CHECK ("startsAt" < "endsAt" AND "initialRating" BETWEEN 100 AND 3000 AND "kFactor" BETWEEN 1 AND 64);
ALTER TABLE "CompetitionSeason" ADD CONSTRAINT "CompetitionSeason_no_overlap"
  EXCLUDE USING gist (tsrange("startsAt", "endsAt", '[)') WITH &&);
ALTER TABLE "CompetitionEvent" ADD CHECK ("endsAt" = "startsAt" + interval '1 day'
  AND "durationSeconds" BETWEEN 60 AND 7200 AND capacity BETWEEN 2 AND 200);
CREATE UNIQUE INDEX "CompetitionEvent_one_daily" ON "CompetitionEvent"("startsAt")
  WHERE status NOT IN ('DRAFT', 'CANCELLED');
ALTER TABLE "CompetitionEntry" ADD CHECK (status <> 'VERIFIED' OR
  (score IS NOT NULL AND "correctCount" IS NOT NULL AND "answeredCount" IS NOT NULL
    AND "durationMs" IS NOT NULL AND "verifiedAt" IS NOT NULL
    AND "correctCount" BETWEEN 0 AND "answeredCount" AND "durationMs" >= 0));
ALTER TABLE "RatedMatch" ADD CHECK ("playerAId" <> "playerBId" AND result BETWEEN -1 AND 1);
ALTER TABLE "RatingEvent" ADD CHECK ("ratingAfter" - "ratingBefore" = delta);

CREATE FUNCTION "freeze_question_bank"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."rankedOnly" IS DISTINCT FROM NEW."rankedOnly" THEN
    RAISE EXCEPTION 'A question cannot move between public and ranked banks';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "Question_bank_immutable" BEFORE UPDATE OF "rankedOnly" ON "Question"
  FOR EACH ROW EXECUTE FUNCTION "freeze_question_bank"();

CREATE FUNCTION "check_item_bank"() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "PracticeSession" s JOIN "QuestionRevision" r ON r.id = NEW."revisionId"
    JOIN "Question" q ON q.id = r."questionId"
    WHERE s.id = NEW."sessionId" AND q."rankedOnly" = (s."competitionEventId" IS NOT NULL)
      AND (s."competitionEventId" IS NULL OR EXISTS (
        SELECT 1 FROM "CompetitionQuestion" c WHERE c."eventId" = s."competitionEventId"
          AND c."revisionId" = NEW."revisionId" AND c.position = NEW.position
      ))
  ) THEN RAISE EXCEPTION 'Question is outside the session bank or fixed set'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PracticeItem_check_bank" BEFORE INSERT OR UPDATE OF "revisionId", "sessionId", position ON "PracticeItem"
  FOR EACH ROW EXECUTE FUNCTION "check_item_bank"();

CREATE FUNCTION "protect_competition_set"() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  target uuid;
BEGIN
  target := CASE WHEN TG_OP = 'DELETE' THEN OLD."eventId" ELSE NEW."eventId" END;
  IF NOT EXISTS (SELECT 1 FROM "CompetitionEvent" WHERE id = target AND status = 'DRAFT')
    OR (TG_OP = 'UPDATE' AND OLD."eventId" IS DISTINCT FROM NEW."eventId") THEN
    RAISE EXCEPTION 'The published competition set is frozen';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "CompetitionQuestion_protect" BEFORE INSERT OR UPDATE OR DELETE ON "CompetitionQuestion"
  FOR EACH ROW EXECUTE FUNCTION "protect_competition_set"();

CREATE FUNCTION "protect_competition_entry"() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF TG_OP = 'DELETE' OR EXISTS (
    SELECT 1 FROM "CompetitionEvent" WHERE id = OLD."eventId" AND "pairedAt" IS NOT NULL
  ) OR OLD.status = 'INVALIDATED' OR (
    OLD.status = 'VERIFIED' AND (NEW.status <> 'INVALIDATED' OR (to_jsonb(OLD) - 'status') <> (to_jsonb(NEW) - 'status'))
  ) THEN
    RAISE EXCEPTION 'Official entry history is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "CompetitionEntry_protect" BEFORE UPDATE OR DELETE ON "CompetitionEntry"
  FOR EACH ROW EXECUTE FUNCTION "protect_competition_entry"();

CREATE FUNCTION "protect_rated_match"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."processedAt" IS NULL AND NEW."processedAt" IS NOT NULL
    AND (to_jsonb(OLD) - 'processedAt') = (to_jsonb(NEW) - 'processedAt') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Rated matches are immutable';
END;
$$;
CREATE TRIGGER "RatedMatch_protect" BEFORE UPDATE OR DELETE ON "RatedMatch"
  FOR EACH ROW EXECUTE FUNCTION "protect_rated_match"();

CREATE FUNCTION "protect_rating_event"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rating history is append-only';
END;
$$;
CREATE TRIGGER "RatingEvent_protect" BEFORE UPDATE OR DELETE ON "RatingEvent"
  FOR EACH ROW EXECUTE FUNCTION "protect_rating_event"();

INSERT INTO "Permission" (code) VALUES ('competition.manage') ON CONFLICT DO NOTHING;
INSERT INTO "AdminRole" (code) VALUES ('COMPETITION_MANAGER') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode", "permissionCode")
  SELECT 'COMPETITION_MANAGER', code FROM "Permission"
  WHERE code IN ('competition.manage', 'admin:read', 'question.read', 'question:draft', 'question.create', 'question.edit_own')
  ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode", "permissionCode")
  SELECT code, 'competition.manage' FROM "AdminRole" WHERE code = 'SUPER_ADMIN' ON CONFLICT DO NOTHING;
COMMIT;

