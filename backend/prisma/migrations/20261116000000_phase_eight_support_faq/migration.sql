BEGIN;

CREATE TABLE "SupportFaq" (
    "category" TEXT NOT NULL CHECK ("category" IN ('ACCOUNT', 'ACCESS', 'REVIEW', 'APP')),
    "language" TEXT NOT NULL CHECK ("language" IN ('en', 'my')),
    "answer" TEXT NOT NULL CHECK (char_length("answer") BETWEEN 1 AND 1000),
    "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    PRIMARY KEY ("category", "language")
);

COMMIT;
