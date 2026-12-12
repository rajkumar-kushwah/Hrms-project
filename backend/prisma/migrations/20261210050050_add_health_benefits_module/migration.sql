-- CreateEnum
CREATE TYPE "BenefitProviderType" AS ENUM ('INSURANCE_COMPANY', 'TPA', 'BROKER');

-- CreateEnum
CREATE TYPE "InsurancePremiumFrequency" AS ENUM ('MONTHLY', 'QUARTERLY', 'ANNUAL', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "InsuranceCoverageType" AS ENUM ('INDIVIDUAL', 'FAMILY_FLOATER', 'FAMILY_INDIVIDUAL');

-- CreateEnum
CREATE TYPE "BenefitEnrollmentStatus" AS ENUM ('DRAFT', 'PENDING', 'ACTIVE', 'REJECTED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BenefitEnrollmentType" AS ENUM ('NEW_HIRE', 'OPEN_ENROLLMENT', 'LIFE_EVENT', 'ADMIN_ENROLLMENT');

-- CreateEnum
CREATE TYPE "BenefitDependentRelationship" AS ENUM ('SPOUSE', 'CHILD', 'FATHER', 'MOTHER', 'FATHER_IN_LAW', 'MOTHER_IN_LAW', 'OTHER');

-- CreateTable
CREATE TABLE "BenefitProvider" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "providerType" "BenefitProviderType" NOT NULL DEFAULT 'INSURANCE_COMPANY',
    "contactPerson" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "address" TEXT,
    "countryCode" VARCHAR(2),
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BenefitProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenefitPlan" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "coverageAmount" DECIMAL(14,2) NOT NULL,
    "premiumPerEmployee" DECIMAL(14,2) NOT NULL,
    "premiumFrequency" "InsurancePremiumFrequency" NOT NULL DEFAULT 'ANNUAL',
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "policyStartDate" TIMESTAMP(3),
    "policyEndDate" TIMESTAMP(3),
    "waitingPeriodDays" INTEGER NOT NULL DEFAULT 0,
    "employerSharePercent" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "minTenureDays" INTEGER NOT NULL DEFAULT 0,
    "eligibleEmployeeTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "coversSpouse" BOOLEAN NOT NULL DEFAULT true,
    "coversChildren" BOOLEAN NOT NULL DEFAULT true,
    "coversParents" BOOLEAN NOT NULL DEFAULT false,
    "maxChildren" INTEGER NOT NULL DEFAULT 2,
    "coverageType" "InsuranceCoverageType" NOT NULL DEFAULT 'INDIVIDUAL',
    "maxSpouse" INTEGER NOT NULL DEFAULT 1,
    "maxParents" INTEGER NOT NULL DEFAULT 2,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BenefitPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenefitEnrollment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "enrollmentCode" TEXT NOT NULL,
    "enrollmentType" "BenefitEnrollmentType" NOT NULL DEFAULT 'ADMIN_ENROLLMENT',
    "status" "BenefitEnrollmentStatus" NOT NULL DEFAULT 'PENDING',
    "enrollmentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "totalPremium" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "employeeContribution" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "employerContribution" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "policyNumber" TEXT,
    "memberId" TEXT,
    "notes" TEXT,
    "rejectionReason" TEXT,
    "createdById" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BenefitEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenefitDependent" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT,
    "relationship" "BenefitDependentRelationship" NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "gender" TEXT,
    "isCovered" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BenefitDependent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BenefitProvider_companyId_isActive_idx" ON "BenefitProvider"("companyId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "BenefitProvider_companyId_code_key" ON "BenefitProvider"("companyId", "code");

-- CreateIndex
CREATE INDEX "BenefitPlan_companyId_isActive_idx" ON "BenefitPlan"("companyId", "isActive");

-- CreateIndex
CREATE INDEX "BenefitPlan_providerId_idx" ON "BenefitPlan"("providerId");

-- CreateIndex
CREATE UNIQUE INDEX "BenefitPlan_companyId_code_key" ON "BenefitPlan"("companyId", "code");

-- CreateIndex
CREATE INDEX "BenefitEnrollment_companyId_status_idx" ON "BenefitEnrollment"("companyId", "status");

-- CreateIndex
CREATE INDEX "BenefitEnrollment_employeeId_idx" ON "BenefitEnrollment"("employeeId");

-- CreateIndex
CREATE INDEX "BenefitEnrollment_planId_idx" ON "BenefitEnrollment"("planId");

-- CreateIndex
CREATE INDEX "BenefitEnrollment_effectiveDate_idx" ON "BenefitEnrollment"("effectiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "BenefitEnrollment_companyId_enrollmentCode_key" ON "BenefitEnrollment"("companyId", "enrollmentCode");

-- CreateIndex
CREATE INDEX "BenefitDependent_enrollmentId_idx" ON "BenefitDependent"("enrollmentId");

-- AddForeignKey
ALTER TABLE "BenefitProvider" ADD CONSTRAINT "BenefitProvider_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitPlan" ADD CONSTRAINT "BenefitPlan_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitPlan" ADD CONSTRAINT "BenefitPlan_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "BenefitProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitEnrollment" ADD CONSTRAINT "BenefitEnrollment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitEnrollment" ADD CONSTRAINT "BenefitEnrollment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitEnrollment" ADD CONSTRAINT "BenefitEnrollment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BenefitPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BenefitDependent" ADD CONSTRAINT "BenefitDependent_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "BenefitEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
