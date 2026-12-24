-- CreateEnum
CREATE TYPE "FnfStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FnfLineType" AS ENUM ('EARNING', 'DEDUCTION');

-- CreateEnum
CREATE TYPE "FnfLineCategory" AS ENUM ('LAST_SALARY', 'LEAVE_ENCASHMENT', 'GRATUITY', 'BONUS', 'INCENTIVE', 'NOTICE_RECOVERY', 'ADVANCE_RECOVERY', 'ASSET_RECOVERY', 'TAX_ADJUSTMENT', 'OTHER');

-- CreateTable
CREATE TABLE "FnfSettlement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fnfCode" TEXT NOT NULL,
    "status" "FnfStatus" NOT NULL DEFAULT 'DRAFT',
    "exitReason" "GratuityExitReason" NOT NULL,
    "resignationDate" DATE NOT NULL,
    "lastWorkingDate" DATE NOT NULL,
    "noticePeriodDays" INTEGER NOT NULL DEFAULT 0,
    "noticeServedDays" INTEGER NOT NULL DEFAULT 0,
    "waiveNoticeRecovery" BOOLEAN NOT NULL DEFAULT false,
    "wagesDueDate" DATE NOT NULL,
    "gratuityDueDate" DATE NOT NULL,
    "totalEarnings" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "wagesNet" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gratuityAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "netPayable" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "rejectionReason" TEXT,
    "createdById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paymentMethod" "GratuityPaymentMethod",
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FnfSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FnfLine" (
    "id" TEXT NOT NULL,
    "fnfId" TEXT NOT NULL,
    "type" "FnfLineType" NOT NULL,
    "category" "FnfLineCategory" NOT NULL,
    "label" TEXT NOT NULL,
    "days" DECIMAL(6,2),
    "amount" DECIMAL(14,2) NOT NULL,
    "isAuto" BOOLEAN NOT NULL DEFAULT false,
    "paidSeparately" BOOLEAN NOT NULL DEFAULT false,
    "sourceId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FnfLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FnfSettlement_companyId_status_idx" ON "FnfSettlement"("companyId", "status");

-- CreateIndex
CREATE INDEX "FnfSettlement_employeeId_idx" ON "FnfSettlement"("employeeId");

-- CreateIndex
CREATE INDEX "FnfSettlement_lastWorkingDate_idx" ON "FnfSettlement"("lastWorkingDate");

-- CreateIndex
CREATE UNIQUE INDEX "FnfSettlement_companyId_fnfCode_key" ON "FnfSettlement"("companyId", "fnfCode");

-- CreateIndex
CREATE INDEX "FnfLine_fnfId_idx" ON "FnfLine"("fnfId");

-- AddForeignKey
ALTER TABLE "FnfSettlement" ADD CONSTRAINT "FnfSettlement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FnfSettlement" ADD CONSTRAINT "FnfSettlement_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FnfSettlement" ADD CONSTRAINT "FnfSettlement_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FnfLine" ADD CONSTRAINT "FnfLine_fnfId_fkey" FOREIGN KEY ("fnfId") REFERENCES "FnfSettlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
