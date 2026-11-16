BEGIN;

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PremiumScope" AS ENUM ('ALL', 'SUBJECT', 'PACK');

-- CreateEnum
CREATE TYPE "EntitlementStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "isPremium" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "premiumPackCode" TEXT;

-- CreateTable
CREATE TABLE "PremiumProduct" (
    "id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "descriptionMm" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "priceMmk" INTEGER NOT NULL,
    "scope" "PremiumScope" NOT NULL,
    "scopeKey" TEXT,
    "durationDays" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PremiumProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentRecipientAccount" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'KPay',
    "displayName" TEXT NOT NULL,
    "transferIdentifier" TEXT NOT NULL,
    "maskedIdentifier" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" UUID NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentRecipientAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentSubmission" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "productSnapshot" JSONB NOT NULL,
    "amountExpectedMmk" INTEGER NOT NULL,
    "amountClaimedMmk" INTEGER,
    "paymentMethod" TEXT NOT NULL DEFAULT 'KPay',
    "claimedReference" TEXT,
    "verifiedReference" TEXT,
    "receiptFingerprint" TEXT,
    "paymentDate" TIMESTAMP(3),
    "senderName" TEXT,
    "senderPhoneLast4" TEXT,
    "notes" TEXT,
    "customerFeedback" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'DRAFT',
    "assignedReviewerId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "verificationAt" TIMESTAMP(3),

    CONSTRAINT "PaymentSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvidence" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "uploadId" UUID NOT NULL,
    "path" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'UPLOADING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PaymentEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentReviewEvent" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "previousStatus" "PaymentStatus" NOT NULL,
    "newStatus" "PaymentStatus" NOT NULL,
    "decision" TEXT NOT NULL,
    "notes" TEXT,
    "verifiedAmountMmk" INTEGER,
    "verificationConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserEntitlement" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "sourceSubmissionId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "PremiumScope" NOT NULL,
    "scopeKey" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "status" "EntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
    "grantedBy" UUID NOT NULL,
    "revokedBy" UUID,
    "revocationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserEntitlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "response" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PremiumProduct_sku_key" ON "PremiumProduct"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentRecipientAccount_provider_transferIdentifier_key" ON "PaymentRecipientAccount"("provider", "transferIdentifier");

-- CreateIndex
CREATE INDEX "PaymentSubmission_userId_createdAt_idx" ON "PaymentSubmission"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentSubmission_status_createdAt_idx" ON "PaymentSubmission"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentSubmission_assignedReviewerId_status_idx" ON "PaymentSubmission"("assignedReviewerId", "status");

-- CreateIndex
CREATE INDEX "PaymentSubmission_productId_status_idx" ON "PaymentSubmission"("productId", "status");

-- CreateIndex
CREATE INDEX "PaymentSubmission_claimedReference_idx" ON "PaymentSubmission"("claimedReference");

-- CreateIndex
CREATE INDEX "PaymentSubmission_paymentDate_idx" ON "PaymentSubmission"("paymentDate");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentSubmission_userId_requestId_key" ON "PaymentSubmission"("userId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentSubmission_recipientId_verifiedReference_key" ON "PaymentSubmission"("recipientId", "verifiedReference");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentSubmission_recipientId_receiptFingerprint_key" ON "PaymentSubmission"("recipientId", "receiptFingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvidence_path_key" ON "PaymentEvidence"("path");

-- CreateIndex
CREATE INDEX "PaymentEvidence_state_createdAt_idx" ON "PaymentEvidence"("state", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentEvidence_submissionId_createdAt_idx" ON "PaymentEvidence"("submissionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvidence_submissionId_uploadId_key" ON "PaymentEvidence"("submissionId", "uploadId");

-- CreateIndex
CREATE INDEX "PaymentReviewEvent_submissionId_createdAt_idx" ON "PaymentReviewEvent"("submissionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReviewEvent_submissionId_actorId_requestId_key" ON "PaymentReviewEvent"("submissionId", "actorId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "UserEntitlement_sourceSubmissionId_key" ON "UserEntitlement"("sourceSubmissionId");

-- CreateIndex
CREATE INDEX "UserEntitlement_userId_status_expiresAt_idx" ON "UserEntitlement"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "UserEntitlement_productId_idx" ON "UserEntitlement"("productId");

-- CreateIndex
CREATE INDEX "PaymentAuditLog_entityId_createdAt_idx" ON "PaymentAuditLog"("entityId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAuditLog_actorId_action_entityId_requestId_key" ON "PaymentAuditLog"("actorId", "action", "entityId", "requestId");

-- CreateIndex
CREATE INDEX "SupportTicket_closedAt_createdAt_idx" ON "SupportTicket"("closedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupportTicket_userId_requestId_key" ON "SupportTicket"("userId", "requestId");

-- CreateIndex
CREATE INDEX "Question_premiumPackCode_idx" ON "Question"("premiumPackCode");

-- AddForeignKey
ALTER TABLE "PaymentRecipientAccount" ADD CONSTRAINT "PaymentRecipientAccount_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_assignedReviewerId_fkey" FOREIGN KEY ("assignedReviewerId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_productId_fkey" FOREIGN KEY ("productId") REFERENCES "PremiumProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "PaymentRecipientAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvidence" ADD CONSTRAINT "PaymentEvidence_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "PaymentSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReviewEvent" ADD CONSTRAINT "PaymentReviewEvent_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "PaymentSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReviewEvent" ADD CONSTRAINT "PaymentReviewEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_grantedBy_fkey" FOREIGN KEY ("grantedBy") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_revokedBy_fkey" FOREIGN KEY ("revokedBy") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "PremiumProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_sourceSubmissionId_fkey" FOREIGN KEY ("sourceSubmissionId") REFERENCES "PaymentSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAuditLog" ADD CONSTRAINT "PaymentAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "PremiumProduct" ADD CONSTRAINT "product_price_duration_check"
  CHECK ("priceMmk" > 0 AND ("durationDays" IS NULL OR "durationDays" > 0));
ALTER TABLE "PremiumProduct" ADD CONSTRAINT "product_scope_key_check"
  CHECK ((scope = 'ALL') = ("scopeKey" IS NULL));
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "grant_scope_key_check"
  CHECK ((scope = 'ALL') = ("scopeKey" IS NULL));
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "grant_interval_check"
  CHECK ("expiresAt" IS NULL OR "expiresAt" > "startsAt");
ALTER TABLE "Question" ADD CONSTRAINT "premium_question_bank_check"
  CHECK (("premiumPackCode" IS NULL OR "isPremium") AND NOT ("isPremium" AND "rankedOnly"));
ALTER TABLE "PaymentEvidence" ADD CONSTRAINT "payment_evidence_state_check"
  CHECK (state IN ('UPLOADING', 'READY', 'DELETING', 'DELETED'));
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "payment_approved_verification_check"
  CHECK (status <> 'APPROVED' OR ("verificationAt" IS NOT NULL AND "receiptFingerprint" IS NOT NULL));

CREATE FUNCTION "payment_history_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payment history is append-only';
END;
$$;
CREATE TRIGGER "payment_review_append_only" BEFORE UPDATE OR DELETE ON "PaymentReviewEvent"
  FOR EACH ROW EXECUTE FUNCTION "payment_history_immutable"();
CREATE TRIGGER "payment_audit_append_only" BEFORE UPDATE OR DELETE ON "PaymentAuditLog"
  FOR EACH ROW EXECUTE FUNCTION "payment_history_immutable"();

CREATE FUNCTION "payment_preserve_submission"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'APPROVED' OR
     (NEW."productSnapshot", NEW."amountExpectedMmk", NEW."recipientId", NEW."productId", NEW."userId", NEW."paymentMethod")
     IS DISTINCT FROM
     (OLD."productSnapshot", OLD."amountExpectedMmk", OLD."recipientId", OLD."productId", OLD."userId", OLD."paymentMethod") OR
     (OLD.status <> 'DRAFT' AND
       (NEW."amountClaimedMmk", NEW."paymentDate", NEW."claimedReference", NEW."submittedAt")
       IS DISTINCT FROM (OLD."amountClaimedMmk", OLD."paymentDate", OLD."claimedReference", OLD."submittedAt")) THEN
    RAISE EXCEPTION 'Payment terms or completed approval cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "payment_snapshot_immutable" BEFORE UPDATE ON "PaymentSubmission"
  FOR EACH ROW EXECUTE FUNCTION "payment_preserve_submission"();

INSERT INTO "AdminRole" ("code") VALUES ('PAYMENT_REVIEWER'), ('SUPPORT_AGENT') ON CONFLICT DO NOTHING;
INSERT INTO "Permission" ("code") VALUES
  ('payment.read'), ('payment.review'), ('payment.approve'), ('payment.reject'), ('payment.assign'), ('payment.audit.read'),
  ('product.manage'), ('entitlement.read'), ('entitlement.revoke'), ('entitlement.extend'), ('support.manage')
  ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode", "permissionCode")
  SELECT 'SUPER_ADMIN', code FROM "Permission"
  WHERE code LIKE 'payment.%' OR code LIKE 'product.%' OR code LIKE 'entitlement.%' OR code = 'support.manage'
  ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode", "permissionCode")
  SELECT 'PAYMENT_REVIEWER', code FROM "Permission" WHERE code LIKE 'payment.%' OR code IN ('admin:read', 'entitlement.read')
  ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode", "permissionCode") VALUES ('SUPPORT_AGENT', 'admin:read'), ('SUPPORT_AGENT', 'support.manage')
  ON CONFLICT DO NOTHING;

COMMIT;
