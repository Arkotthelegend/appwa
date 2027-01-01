ALTER TABLE "PremiumProduct" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 100;

CREATE INDEX "PremiumProduct_sortOrder_idx" ON "PremiumProduct"("sortOrder");
