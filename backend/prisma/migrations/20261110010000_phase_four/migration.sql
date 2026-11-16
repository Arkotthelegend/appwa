BEGIN;

CREATE TYPE "PracticeSource" AS ENUM ('ONLINE', 'OFFLINE');
ALTER TABLE "PracticeSession" ADD COLUMN "source" "PracticeSource" NOT NULL DEFAULT 'ONLINE',
  ADD CONSTRAINT "PracticeSession_offline_practice_only" CHECK ("source" = 'ONLINE' OR "mode" = 'PRACTICE');

ALTER TABLE "AppUser" ADD COLUMN "bookmarkVersion" BIGINT NOT NULL DEFAULT 0;
CREATE TABLE "BookmarkSyncState" (
  "userId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "questionId" UUID NOT NULL REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "version" BIGINT NOT NULL,
  "bookmarked" BOOLEAN NOT NULL,
  PRIMARY KEY ("userId", "questionId")
);
CREATE UNIQUE INDEX "BookmarkSyncState_userId_version_key" ON "BookmarkSyncState"("userId", "version");
CREATE INDEX "BookmarkSyncState_questionId_idx" ON "BookmarkSyncState"("questionId");

INSERT INTO "BookmarkSyncState" ("userId", "questionId", "version", "bookmarked")
SELECT "userId", "questionId", row_number() OVER (PARTITION BY "userId" ORDER BY "createdAt", "questionId"), true
FROM "QuestionBookmark";
UPDATE "AppUser" u SET "bookmarkVersion" = v.version FROM (
  SELECT "userId", max("version") AS version FROM "BookmarkSyncState" GROUP BY "userId"
) v WHERE u.id = v."userId";

CREATE FUNCTION "record_bookmark_sync"() RETURNS trigger LANGUAGE plpgsql
SET search_path FROM CURRENT AS $$
DECLARE
  owner_id UUID;
  question_id UUID;
  new_version BIGINT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    owner_id := NEW."userId";
    question_id := NEW."questionId";
  ELSE
    owner_id := OLD."userId";
    question_id := OLD."questionId";
  END IF;
  UPDATE "AppUser" SET "bookmarkVersion" = "bookmarkVersion" + 1 WHERE id = owner_id
    RETURNING "bookmarkVersion" INTO new_version;
  INSERT INTO "BookmarkSyncState" ("userId", "questionId", "version", "bookmarked")
    VALUES (owner_id, question_id, new_version, TG_OP = 'INSERT')
    ON CONFLICT ("userId", "questionId") DO UPDATE SET "version" = EXCLUDED."version", "bookmarked" = EXCLUDED."bookmarked";
  RETURN NULL;
END;
$$;
CREATE TRIGGER "QuestionBookmark_sync" AFTER INSERT OR DELETE ON "QuestionBookmark"
  FOR EACH ROW EXECUTE FUNCTION "record_bookmark_sync"();

CREATE TABLE "SyncEventReceipt" (
  "userId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "eventId" UUID NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  PRIMARY KEY ("userId", "eventId")
);
CREATE INDEX "SyncEventReceipt_userId_receivedAt_idx" ON "SyncEventReceipt"("userId", "receivedAt");

CREATE TABLE "OfflineSigningKey" ("id" INTEGER PRIMARY KEY, "secret" TEXT NOT NULL);
INSERT INTO "OfflineSigningKey" ("id", "secret") VALUES (1, gen_random_uuid()::text || gen_random_uuid()::text);
COMMIT;
