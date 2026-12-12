-- AlterTable
ALTER TABLE "Resume" ADD COLUMN     "fileSize" INTEGER,
ADD COLUMN     "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
ADD COLUMN     "storageKey" TEXT;
