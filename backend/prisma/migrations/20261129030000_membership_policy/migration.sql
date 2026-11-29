ALTER TYPE "PaymentStatus" ADD VALUE 'ON_HOLD' AFTER 'MORE_INFO_REQUIRED';

CREATE TABLE "DailyQuestionAllowance" (
    "userId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "day" DATE NOT NULL,
    "used" INTEGER NOT NULL CHECK ("used" BETWEEN 1 AND 10),
    PRIMARY KEY ("userId", "day")
);

CREATE TABLE "OfflineQuestionPermit" (
    "userId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "requestId" UUID NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "remaining" INTEGER,
    "allowance" INTEGER,
    CHECK ("expiresAt" > "issuedAt"),
    CHECK (("remaining" IS NULL AND "allowance" IS NULL) OR
           ("remaining" IS NOT NULL AND "allowance" IS NOT NULL AND "allowance" BETWEEN 1 AND 10 AND "remaining" BETWEEN 0 AND "allowance")),
    PRIMARY KEY ("userId", "requestId")
);
CREATE INDEX "OfflineQuestionPermit_expiresAt_idx" ON "OfflineQuestionPermit"("expiresAt");

CREATE TABLE "PaymentNotice" (
    "id" UUID NOT NULL PRIMARY KEY REFERENCES "PaymentReviewEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "submissionId" UUID NOT NULL REFERENCES "PaymentSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "status" "PaymentStatus" NOT NULL,
    "feedback" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3)
);
CREATE INDEX "PaymentNotice_userId_seenAt_createdAt_idx" ON "PaymentNotice"("userId", "seenAt", "createdAt");
