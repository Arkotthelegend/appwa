CREATE TABLE "AppRelease" (
    "id" TEXT NOT NULL,
    "versionCode" INTEGER NOT NULL,
    "versionName" TEXT NOT NULL,
    "minVersionCode" INTEGER NOT NULL,
    "apkUrl" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "notesEn" TEXT NOT NULL DEFAULT '',
    "notesMy" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppRelease_pkey" PRIMARY KEY ("id")
);
