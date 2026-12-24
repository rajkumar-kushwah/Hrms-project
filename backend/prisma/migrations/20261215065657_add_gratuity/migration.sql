-- CreateEnum
CREATE TYPE "GratuityContractType" AS ENUM ('PERMANENT', 'FIXED_TERM');

-- CreateEnum
CREATE TYPE "GratuityExitReason" AS ENUM ('RESIGNATION', 'RETIREMENT', 'TERMINATION', 'DEATH', 'DISABILITY', 'OTHER');

-- CreateEnum
CREATE TYPE "GratuitySettlementStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'PAID', 'CANCELLED');

-- CreateTable
CREATE TABLE "GratuityRule" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contractType" "GratuityContractType" NOT NULL DEFAULT 'PERMANENT',
    "minServiceYears" DECIMAL(4,2) NOT NULL DEFAULT 5,
    "wageDays" INTEGER NOT NULL DEFAULT 15,
    "monthDays" INTEGER NOT NULL DEFAULT 26,
    "percent" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "ceilingAmount" DECIMAL(14,2) NOT NULL DEFAULT 2000000,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GratuityRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GratuitySettlement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "settlementCode" TEXT NOT NULL,
    "status" "GratuitySettlementStatus" NOT NULL DEFAULT 'DRAFT',
    "joiningDate" TIMESTAMP(3) NOT NULL,
    "exitDate" TIMESTAMP(3) NOT NULL,
    "exitReason" "GratuityExitReason" NOT NULL,
    "wagesBase" DECIMAL(14,2) NOT NULL,
    "yearsCounted" INTEGER NOT NULL,
    "grossAmount" DECIMAL(14,2) NOT NULL,
    "payableAmount" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "rejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GratuitySettlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GratuityRule_companyId_isActive_idx" ON "GratuityRule"("companyId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "GratuityRule_companyId_name_key" ON "GratuityRule"("companyId", "name");

-- CreateIndex
CREATE INDEX "GratuitySettlement_companyId_status_idx" ON "GratuitySettlement"("companyId", "status");

-- CreateIndex
CREATE INDEX "GratuitySettlement_employeeId_idx" ON "GratuitySettlement"("employeeId");

-- CreateIndex
CREATE INDEX "GratuitySettlement_ruleId_idx" ON "GratuitySettlement"("ruleId");

-- CreateIndex
CREATE UNIQUE INDEX "GratuitySettlement_companyId_settlementCode_key" ON "GratuitySettlement"("companyId", "settlementCode");

-- AddForeignKey
ALTER TABLE "GratuityRule" ADD CONSTRAINT "GratuityRule_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "GratuityRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
