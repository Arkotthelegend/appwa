-- CreateEnum
CREATE TYPE "CustomCompetitionRewardTier" AS ENUM ('FIRST', 'SECOND', 'THIRD', 'SPECIAL');

-- CreateTable
CREATE TABLE "CustomCompetitionReward" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "competitionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tier" "CustomCompetitionRewardTier" NOT NULL,
    "achievementLabel" TEXT NOT NULL,
    "message" TEXT,
    "awardedById" UUID NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "popupSeenAt" TIMESTAMP(3),

    CONSTRAINT "CustomCompetitionReward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomCompetitionReward_submissionId_key" ON "CustomCompetitionReward"("submissionId");

-- CreateIndex
CREATE INDEX "CustomCompetitionReward_userId_awardedAt_idx" ON "CustomCompetitionReward"("userId", "awardedAt" DESC);

-- CreateIndex
CREATE INDEX "CustomCompetitionReward_userId_popupSeenAt_idx" ON "CustomCompetitionReward"("userId", "popupSeenAt");

-- CreateIndex
CREATE INDEX "CustomCompetitionReward_competitionId_tier_idx" ON "CustomCompetitionReward"("competitionId", "tier");

-- AddForeignKey
ALTER TABLE "CustomCompetitionReward" ADD CONSTRAINT "CustomCompetitionReward_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "CustomCompetitionSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionReward" ADD CONSTRAINT "CustomCompetitionReward_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "CustomCompetition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionReward" ADD CONSTRAINT "CustomCompetitionReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionReward" ADD CONSTRAINT "CustomCompetitionReward_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
