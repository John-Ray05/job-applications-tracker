-- AlterTable
ALTER TABLE "JobApplication" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ALTER COLUMN "appliedAt" DROP NOT NULL,
ALTER COLUMN "appliedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "StatusChange" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "fromStatus" "ApplicationStatus",
    "toStatus" "ApplicationStatus" NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StatusChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StatusChange_applicationId_changedAt_idx" ON "StatusChange"("applicationId", "changedAt");

-- CreateIndex
CREATE INDEX "JobApplication_userId_updatedAt_idx" ON "JobApplication"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "JobApplication_userId_deletedAt_archivedAt_idx" ON "JobApplication"("userId", "deletedAt", "archivedAt");

-- AddForeignKey
ALTER TABLE "StatusChange" ADD CONSTRAINT "StatusChange_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- FR-02: saved-only applications were never applied to; their appliedAt was just the creation default.
UPDATE "JobApplication" SET "appliedAt" = NULL WHERE "status" = 'SAVED';

-- FR-05: seed one history entry per existing application so every timeline has a starting point.
INSERT INTO "StatusChange" ("id", "applicationId", "fromStatus", "toStatus", "changedAt")
SELECT 'seed_' || "id", "id", NULL, "status", "createdAt" FROM "JobApplication";
