-- CreateEnum
CREATE TYPE "GrammarGroup" AS ENUM ('STANDARD', 'PAST_EXAM');

-- CreateEnum
CREATE TYPE "GrammarTopicStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "GrammarTopic" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "group" "GrammarGroup" NOT NULL DEFAULT 'STANDARD',
    "title" TEXT NOT NULL,
    "rule" TEXT,
    "noteBlocks" JSONB NOT NULL DEFAULT '[]',
    "status" "GrammarTopicStatus" NOT NULL DEFAULT 'PUBLISHED',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GrammarTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrammarItem" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "topicId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GrammarItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrammarTopic_slug_key" ON "GrammarTopic"("slug");

-- CreateIndex
CREATE INDEX "GrammarTopic_status_group_sortOrder_idx" ON "GrammarTopic"("status", "group", "sortOrder");

-- CreateIndex
CREATE INDEX "GrammarTopic_group_sortOrder_idx" ON "GrammarTopic"("group", "sortOrder");

-- CreateIndex
CREATE INDEX "GrammarItem_topicId_position_idx" ON "GrammarItem"("topicId", "position");

-- AddForeignKey
ALTER TABLE "GrammarItem" ADD CONSTRAINT "GrammarItem_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "GrammarTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
