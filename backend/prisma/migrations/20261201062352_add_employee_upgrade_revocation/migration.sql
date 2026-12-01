-- AlterEnum
ALTER TYPE "EmployeeUpgradeStatus" ADD VALUE 'REVOKED';

-- AlterTable
ALTER TABLE "EmployeeUpgrade" ADD COLUMN     "revokeReason" TEXT,
ADD COLUMN     "revokedAt" TIMESTAMP(3),
ADD COLUMN     "revokedById" TEXT;

-- CreateIndex
CREATE INDEX "EmployeeUpgrade_revokedById_idx" ON "EmployeeUpgrade"("revokedById");

-- AddForeignKey
ALTER TABLE "EmployeeUpgrade" ADD CONSTRAINT "EmployeeUpgrade_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
