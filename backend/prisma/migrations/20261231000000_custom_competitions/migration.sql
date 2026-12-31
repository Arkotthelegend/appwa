-- CreateEnum
CREATE TYPE "CustomCompetitionDateMode" AS ENUM ('SINGLE_DAY', 'DATE_RANGE');

-- CreateEnum
CREATE TYPE "CustomCompetitionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "CustomCompetition" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "dateMode" "CustomCompetitionDateMode" NOT NULL DEFAULT 'SINGLE_DAY',
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "CustomCompetitionStatus" NOT NULL DEFAULT 'PUBLISHED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomCompetition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomCompetitionPoster" (
    "competitionId" UUID NOT NULL,
    "mime" TEXT NOT NULL DEFAULT 'image/webp',
    "bytes" BYTEA NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sizeBytes" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomCompetitionPoster_pkey" PRIMARY KEY ("competitionId")
);

-- CreateTable
CREATE TABLE "CustomCompetitionSubmission" (
    "id" UUID NOT NULL,
    "competitionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "participantName" TEXT NOT NULL,
    "currentGrade" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "answerText" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "adminNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomCompetitionSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomCompetitionSubmissionImage" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "mime" TEXT NOT NULL DEFAULT 'image/webp',
    "bytes" BYTEA NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomCompetitionSubmissionImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomCompetition_status_startDate_endDate_idx" ON "CustomCompetition"("status", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "CustomCompetition_createdAt_idx" ON "CustomCompetition"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "CustomCompetitionSubmission_competitionId_userId_key" ON "CustomCompetitionSubmission"("competitionId", "userId");

-- CreateIndex
CREATE INDEX "CustomCompetitionSubmission_competitionId_submittedAt_idx" ON "CustomCompetitionSubmission"("competitionId", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX "CustomCompetitionSubmission_userId_submittedAt_idx" ON "CustomCompetitionSubmission"("userId", "submittedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "CustomCompetitionSubmissionImage_submissionId_position_key" ON "CustomCompetitionSubmissionImage"("submissionId", "position");

-- CreateIndex
CREATE INDEX "CustomCompetitionSubmissionImage_submissionId_idx" ON "CustomCompetitionSubmissionImage"("submissionId");

-- AddForeignKey
ALTER TABLE "CustomCompetition" ADD CONSTRAINT "CustomCompetition_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionPoster" ADD CONSTRAINT "CustomCompetitionPoster_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "CustomCompetition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionSubmission" ADD CONSTRAINT "CustomCompetitionSubmission_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "CustomCompetition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionSubmission" ADD CONSTRAINT "CustomCompetitionSubmission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionSubmission" ADD CONSTRAINT "CustomCompetitionSubmission_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "AppUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomCompetitionSubmissionImage" ADD CONSTRAINT "CustomCompetitionSubmissionImage_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "CustomCompetitionSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
