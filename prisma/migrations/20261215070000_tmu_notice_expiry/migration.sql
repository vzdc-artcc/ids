-- AlterTable
ALTER TABLE "TmuNotice"
    ADD COLUMN "expiresAt" TIMESTAMP(3),
    ADD COLUMN "original"  TEXT;
