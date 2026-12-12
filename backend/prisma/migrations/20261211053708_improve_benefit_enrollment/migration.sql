-- DropIndex
DROP INDEX "BenefitEnrollment_companyId_status_idx";

-- DropIndex
DROP INDEX "BenefitEnrollment_employeeId_idx";

-- CreateIndex
CREATE INDEX "BenefitEnrollment_companyId_employeeId_status_idx" ON "BenefitEnrollment"("companyId", "employeeId", "status");

-- CreateIndex
CREATE INDEX "BenefitEnrollment_companyId_createdAt_idx" ON "BenefitEnrollment"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "BenefitEnrollment" ADD CONSTRAINT "BenefitEnrollment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitEnrollment" ADD CONSTRAINT "BenefitEnrollment_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
