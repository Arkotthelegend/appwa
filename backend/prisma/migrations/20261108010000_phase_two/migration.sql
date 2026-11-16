BEGIN;
SET LOCAL search_path TO "quiz";

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE');

-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- CreateEnum
CREATE TYPE "ExplanationStatus" AS ENUM ('ASSIGNED', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('WRONG_ANSWER', 'UNCLEAR_QUESTION', 'WRONG_EXPLANATION', 'TYPO', 'DUPLICATE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "ReviewAction" AS ENUM ('SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RevisionStatus" ADD VALUE 'CHANGES_REQUESTED';
ALTER TYPE "RevisionStatus" ADD VALUE 'APPROVED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReportStatus" ADD VALUE 'REJECTED';
ALTER TYPE "ReportStatus" ADD VALUE 'DUPLICATE';

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "creatorId" UUID,
ADD COLUMN     "headRevisionId" UUID,
ADD COLUMN     "publishedRevisionId" UUID;

-- AlterTable
ALTER TABLE "QuestionRevision" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "changeSummary" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "difficulty" "Difficulty" NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN     "editorId" UUID,
ADD COLUMN     "explanationAuthorId" UUID,
ADD COLUMN     "explanationImageId" UUID,
ADD COLUMN     "imageId" UUID,
ADD COLUMN     "references" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "reviewerId" UUID,
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "topicId" UUID,
ADD COLUMN     "type" "QuestionType" NOT NULL DEFAULT 'SINGLE_CHOICE';

-- AlterTable
ALTER TABLE "QuestionReport" ADD COLUMN     "assigneeId" UUID,
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "dedupeKey" TEXT,
ADD COLUMN     "duplicateOfId" UUID,
ADD COLUMN     "priority" "ReportPriority" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "reasonCode" "ReportReason" NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "resolution" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "AnswerSelection" (
    "itemId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "optionId" UUID NOT NULL,

    CONSTRAINT "AnswerSelection_pkey" PRIMARY KEY ("itemId","optionId")
);

-- CreateTable
CREATE TABLE "ReviewDecision" (
    "id" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" "ReviewAction" NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExplanationAssignment" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "sourceRevisionId" UUID NOT NULL,
    "workingRevisionId" UUID NOT NULL,
    "assigneeId" UUID NOT NULL,
    "assignedById" UUID NOT NULL,
    "status" "ExplanationStatus" NOT NULL DEFAULT 'ASSIGNED',
    "note" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExplanationAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionAsset" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "alt" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportEvent" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "detail" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnswerSelection_optionId_revisionId_idx" ON "AnswerSelection"("optionId", "revisionId");

-- CreateIndex
CREATE INDEX "ReviewDecision_revisionId_createdAt_idx" ON "ReviewDecision"("revisionId", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewDecision_actorId_idx" ON "ReviewDecision"("actorId");

-- CreateIndex
CREATE INDEX "ExplanationAssignment_questionId_status_idx" ON "ExplanationAssignment"("questionId", "status");

-- CreateIndex
CREATE INDEX "ExplanationAssignment_assigneeId_status_updatedAt_idx" ON "ExplanationAssignment"("assigneeId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "ExplanationAssignment_workingRevisionId_idx" ON "ExplanationAssignment"("workingRevisionId");

-- CreateIndex
CREATE INDEX "ExplanationAssignment_sourceRevisionId_idx" ON "ExplanationAssignment"("sourceRevisionId");

-- CreateIndex
CREATE INDEX "QuestionAsset_ownerId_createdAt_idx" ON "QuestionAsset"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_createdAt_id_idx" ON "AdminAuditLog"("createdAt", "id");

-- CreateIndex
CREATE INDEX "AdminAuditLog_entity_entityId_createdAt_idx" ON "AdminAuditLog"("entity", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_actorId_createdAt_idx" ON "AdminAuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "ReportEvent_reportId_createdAt_idx" ON "ReportEvent"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "ReportEvent_actorId_idx" ON "ReportEvent"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "Question_headRevisionId_key" ON "Question"("headRevisionId");

-- CreateIndex
CREATE UNIQUE INDEX "Question_publishedRevisionId_key" ON "Question"("publishedRevisionId");

-- CreateIndex
CREATE INDEX "Question_creatorId_idx" ON "Question"("creatorId");

-- CreateIndex
CREATE INDEX "QuestionRevision_topicId_idx" ON "QuestionRevision"("topicId");

-- CreateIndex
CREATE INDEX "QuestionRevision_updatedAt_idx" ON "QuestionRevision"("updatedAt");

-- CreateIndex
CREATE INDEX "QuestionRevision_imageId_idx" ON "QuestionRevision"("imageId");

-- CreateIndex
CREATE INDEX "QuestionRevision_explanationImageId_idx" ON "QuestionRevision"("explanationImageId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionRevision_questionId_id_key" ON "QuestionRevision"("questionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionReport_dedupeKey_key" ON "QuestionReport"("dedupeKey");

-- CreateIndex
CREATE INDEX "QuestionReport_userId_createdAt_idx" ON "QuestionReport"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "QuestionReport_assigneeId_status_idx" ON "QuestionReport"("assigneeId", "status");

-- CreateIndex
CREATE INDEX "QuestionReport_reasonCode_priority_createdAt_idx" ON "QuestionReport"("reasonCode", "priority", "createdAt");

-- CreateIndex
CREATE INDEX "QuestionReport_duplicateOfId_idx" ON "QuestionReport"("duplicateOfId");

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_headRevisionId_fkey" FOREIGN KEY ("headRevisionId") REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_publishedRevisionId_fkey" FOREIGN KEY ("publishedRevisionId") REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_explanationAuthorId_fkey" FOREIGN KEY ("explanationAuthorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "QuestionAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_explanationImageId_fkey" FOREIGN KEY ("explanationImageId") REFERENCES "QuestionAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionReport" ADD CONSTRAINT "QuestionReport_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionReport" ADD CONSTRAINT "QuestionReport_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "QuestionReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerSelection" ADD CONSTRAINT "AnswerSelection_itemId_revisionId_fkey" FOREIGN KEY ("itemId", "revisionId") REFERENCES "Answer"("itemId", "revisionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerSelection" ADD CONSTRAINT "AnswerSelection_optionId_revisionId_fkey" FOREIGN KEY ("optionId", "revisionId") REFERENCES "QuestionOption"("id", "revisionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewDecision" ADD CONSTRAINT "ReviewDecision_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewDecision" ADD CONSTRAINT "ReviewDecision_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_sourceRevisionId_fkey" FOREIGN KEY ("sourceRevisionId") REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_workingRevisionId_fkey" FOREIGN KEY ("workingRevisionId") REFERENCES "QuestionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAsset" ADD CONSTRAINT "QuestionAsset_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "QuestionReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReviewDecision" ADD COLUMN "assignmentId" UUID;
ALTER TABLE "ReviewDecision" ADD CONSTRAINT "ReviewDecision_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ExplanationAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ReviewDecision_assignmentId_createdAt_idx" ON "ReviewDecision"("assignmentId", "createdAt");

-- Keep the Phase 1 attempt keys and publication timestamps.
UPDATE "QuestionRevision" AS r SET "topicId" = q."topicId",
  "approvedAt" = CASE WHEN r."status" = 'PUBLISHED' OR r."publishedAt" IS NOT NULL
    THEN COALESCE(r."publishedAt", r."updatedAt") END
FROM "Question" AS q WHERE q."id" = r."questionId";
ALTER TABLE "QuestionRevision" ALTER COLUMN "topicId" SET NOT NULL;
UPDATE "Question" AS q SET
  "headRevisionId" = (SELECT r."id" FROM "QuestionRevision" r WHERE r."questionId" = q."id" ORDER BY r."number" DESC LIMIT 1),
  "publishedRevisionId" = (SELECT r."id" FROM "QuestionRevision" r WHERE r."questionId" = q."id" AND r."status" = 'PUBLISHED'),
  "creatorId" = (SELECT r."authorId" FROM "QuestionRevision" r WHERE r."questionId" = q."id" ORDER BY r."number" LIMIT 1);
INSERT INTO "AnswerSelection" ("itemId", "revisionId", "optionId")
SELECT "itemId", "revisionId", "optionId" FROM "Answer";

DROP INDEX "QuestionOption_one_correct";
ALTER TABLE "Question" ADD CONSTRAINT "Question_head_same_question" FOREIGN KEY ("id","headRevisionId") REFERENCES "QuestionRevision"("questionId","id");
ALTER TABLE "Question" ADD CONSTRAINT "Question_publication_same_question" FOREIGN KEY ("id","publishedRevisionId") REFERENCES "QuestionRevision"("questionId","id");
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_working_same_question" FOREIGN KEY ("questionId","workingRevisionId") REFERENCES "QuestionRevision"("questionId","id");
ALTER TABLE "ExplanationAssignment" ADD CONSTRAINT "ExplanationAssignment_source_same_question" FOREIGN KEY ("questionId","sourceRevisionId") REFERENCES "QuestionRevision"("questionId","id");
ALTER TABLE "QuestionRevision" ADD CONSTRAINT "QuestionRevision_approved_publication" CHECK ("status" <> 'PUBLISHED' OR "approvedAt" IS NOT NULL);
ALTER TABLE "QuestionAsset" ADD CONSTRAINT "QuestionAsset_valid_image" CHECK ("mime" IN ('image/webp') AND octet_length("bytes") BETWEEN 1 AND 262144);
CREATE UNIQUE INDEX "ExplanationAssignment_active_question" ON "ExplanationAssignment" ("questionId")
WHERE "status" IN ('ASSIGNED', 'SUBMITTED', 'CHANGES_REQUESTED');

CREATE FUNCTION "reject_history_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'History records are append-only';
END;
$$;
CREATE TRIGGER "Audit_append_only" BEFORE UPDATE OR DELETE ON "AdminAuditLog" FOR EACH ROW EXECUTE FUNCTION "reject_history_change"();
CREATE TRIGGER "Review_append_only" BEFORE UPDATE OR DELETE ON "ReviewDecision" FOR EACH ROW EXECUTE FUNCTION "reject_history_change"();
CREATE TRIGGER "ReportEvent_append_only" BEFORE UPDATE OR DELETE ON "ReportEvent" FOR EACH ROW EXECUTE FUNCTION "reject_history_change"();
CREATE TRIGGER "Choice_append_only" BEFORE UPDATE OR DELETE ON "QuestionOption" FOR EACH ROW EXECUTE FUNCTION "reject_history_change"();

CREATE FUNCTION "freeze_revision_content"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Question revision history is append-only'; END IF;
  IF ROW(OLD."questionId", OLD."number", OLD."topicId", OLD."prompt", OLD."explanation", OLD."type",
    OLD."difficulty", OLD."tags", OLD."references", OLD."imageId", OLD."explanationImageId", OLD."changeSummary",
    OLD."authorId", OLD."editorId", OLD."explanationAuthorId", OLD."createdAt") IS DISTINCT FROM
    ROW(NEW."questionId", NEW."number", NEW."topicId", NEW."prompt", NEW."explanation", NEW."type",
    NEW."difficulty", NEW."tags", NEW."references", NEW."imageId", NEW."explanationImageId", NEW."changeSummary",
    NEW."authorId", NEW."editorId", NEW."explanationAuthorId", NEW."createdAt") THEN
    RAISE EXCEPTION 'Question revision content is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "Revision_content_immutable" BEFORE UPDATE OR DELETE ON "QuestionRevision" FOR EACH ROW EXECUTE FUNCTION "freeze_revision_content"();

CREATE FUNCTION "freeze_existing_choices"() RETURNS trigger LANGUAGE plpgsql SET search_path = "quiz", pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "QuestionRevision" r JOIN "Question" q ON q."id" = r."questionId"
    JOIN "QuestionRevision" h ON h."id" = q."headRevisionId"
    WHERE r."id" = NEW."revisionId" AND r."number" <= h."number") THEN
    RAISE EXCEPTION 'Existing question choices are immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "Choice_insert_only_for_new_revision" BEFORE INSERT ON "QuestionOption" FOR EACH ROW EXECUTE FUNCTION "freeze_existing_choices"();

CREATE FUNCTION "validate_publication_pointer"() RETURNS trigger LANGUAGE plpgsql SET search_path = "quiz", pg_catalog AS $$
DECLARE question_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'Question' THEN question_id := NEW."id";
  ELSE question_id := NEW."questionId";
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Question" q JOIN "QuestionRevision" r ON r."id" = q."publishedRevisionId"
    WHERE q."id" = question_id AND (r."status" <> 'PUBLISHED' OR r."approvedAt" IS NULL)
  ) THEN
    RAISE EXCEPTION 'A publication must point to a published, approved revision';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER "Question_validate_publication" AFTER INSERT OR UPDATE ON "Question"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "validate_publication_pointer"();
CREATE CONSTRAINT TRIGGER "Revision_validate_publication" AFTER UPDATE ON "QuestionRevision"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "validate_publication_pointer"();

INSERT INTO "AdminRole" ("code") VALUES ('SUPER_ADMIN'), ('CONTENT_MANAGER'), ('QUESTION_WRITER'), ('EXPLANATION_WRITER'), ('REVIEWER'), ('ADMIN'), ('EDITOR') ON CONFLICT DO NOTHING;
INSERT INTO "Permission" ("code") VALUES ('admin:read'), ('catalog:write'), ('question:draft'), ('question:review'), ('question:publish'), ('question.read'), ('question.create'), ('question.edit_own'), ('question.edit_any'), ('question.explanation.edit'), ('question.explanation.assign'), ('question.review'), ('question.publish'), ('question.archive'), ('report.read'), ('report.assign'), ('report.resolve'), ('admin.manage'), ('audit.read') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode","permissionCode") VALUES
  ('SUPER_ADMIN','admin:read'),
  ('SUPER_ADMIN','catalog:write'),
  ('SUPER_ADMIN','question:draft'),
  ('SUPER_ADMIN','question:review'),
  ('SUPER_ADMIN','question:publish'),
  ('SUPER_ADMIN','question.read'),
  ('SUPER_ADMIN','question.create'),
  ('SUPER_ADMIN','question.edit_own'),
  ('SUPER_ADMIN','question.edit_any'),
  ('SUPER_ADMIN','question.explanation.edit'),
  ('SUPER_ADMIN','question.explanation.assign'),
  ('SUPER_ADMIN','question.review'),
  ('SUPER_ADMIN','question.publish'),
  ('SUPER_ADMIN','question.archive'),
  ('SUPER_ADMIN','report.read'),
  ('SUPER_ADMIN','report.assign'),
  ('SUPER_ADMIN','report.resolve'),
  ('SUPER_ADMIN','admin.manage'),
  ('SUPER_ADMIN','audit.read'),
  ('CONTENT_MANAGER','admin:read'),
  ('CONTENT_MANAGER','question.read'),
  ('CONTENT_MANAGER','question:draft'),
  ('CONTENT_MANAGER','question.create'),
  ('CONTENT_MANAGER','question.edit_own'),
  ('CONTENT_MANAGER','question.review'),
  ('CONTENT_MANAGER','question.publish'),
  ('CONTENT_MANAGER','question:review'),
  ('CONTENT_MANAGER','question:publish'),
  ('CONTENT_MANAGER','report.read'),
  ('CONTENT_MANAGER','report.resolve'),
  ('CONTENT_MANAGER','catalog:write'),
  ('CONTENT_MANAGER','question.edit_any'),
  ('CONTENT_MANAGER','question.archive'),
  ('CONTENT_MANAGER','question.explanation.assign'),
  ('CONTENT_MANAGER','report.assign'),
  ('QUESTION_WRITER','admin:read'),
  ('QUESTION_WRITER','question.read'),
  ('QUESTION_WRITER','question:draft'),
  ('QUESTION_WRITER','question.create'),
  ('QUESTION_WRITER','question.edit_own'),
  ('EXPLANATION_WRITER','admin:read'),
  ('EXPLANATION_WRITER','question.explanation.edit'),
  ('REVIEWER','admin:read'),
  ('REVIEWER','question.read'),
  ('REVIEWER','question.review'),
  ('REVIEWER','question.publish'),
  ('REVIEWER','question:review'),
  ('REVIEWER','question:publish'),
  ('REVIEWER','report.read'),
  ('REVIEWER','report.resolve'),
  ('ADMIN','admin:read'),
  ('ADMIN','question.read'),
  ('ADMIN','question:draft'),
  ('ADMIN','question.create'),
  ('ADMIN','question.edit_own'),
  ('ADMIN','question.review'),
  ('ADMIN','question.publish'),
  ('ADMIN','question:review'),
  ('ADMIN','question:publish'),
  ('ADMIN','report.read'),
  ('ADMIN','report.resolve'),
  ('ADMIN','catalog:write'),
  ('ADMIN','question.edit_any'),
  ('ADMIN','question.archive'),
  ('ADMIN','question.explanation.assign'),
  ('ADMIN','report.assign'),
  ('EDITOR','admin:read'),
  ('EDITOR','question.read'),
  ('EDITOR','question:draft'),
  ('EDITOR','question.create'),
  ('EDITOR','question.edit_own'),
  ('EDITOR','question.edit_any')
ON CONFLICT DO NOTHING;

COMMIT;

