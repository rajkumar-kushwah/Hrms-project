-- AlterEnum
ALTER TYPE "EmployeeUpgradeType" ADD VALUE 'CORRECTION';

-- AlterTable
ALTER TABLE "EmployeeUpgrade" ADD COLUMN     "correctionOfId" TEXT;

-- CreateIndex
CREATE INDEX "EmployeeUpgrade_correctionOfId_idx" ON "EmployeeUpgrade"("correctionOfId");

-- AddForeignKey
ALTER TABLE "EmployeeUpgrade" ADD CONSTRAINT "EmployeeUpgrade_correctionOfId_fkey" FOREIGN KEY ("correctionOfId") REFERENCES "EmployeeUpgrade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
