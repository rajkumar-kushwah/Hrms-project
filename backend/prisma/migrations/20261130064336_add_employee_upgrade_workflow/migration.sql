-- CreateEnum
CREATE TYPE "UpgradeApproverType" AS ENUM ('REPORTING_MANAGER', 'ROLE', 'USER');

-- AlterTable
ALTER TABLE "UpgradeApproval" ADD COLUMN     "approverType" "UpgradeApproverType",
ADD COLUMN     "stepName" TEXT,
ADD COLUMN     "workflowStepId" TEXT;

-- CreateTable
CREATE TABLE "EmployeeUpgradeWorkflow" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeUpgradeWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeUpgradeWorkflowStep" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "approverType" "UpgradeApproverType" NOT NULL,
    "roleId" INTEGER,
    "userId" TEXT,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeUpgradeWorkflowStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeUpgradeWorkflow_companyId_key" ON "EmployeeUpgradeWorkflow"("companyId");

-- CreateIndex
CREATE INDEX "EmployeeUpgradeWorkflowStep_workflowId_isActive_idx" ON "EmployeeUpgradeWorkflowStep"("workflowId", "isActive");

-- CreateIndex
CREATE INDEX "EmployeeUpgradeWorkflowStep_roleId_idx" ON "EmployeeUpgradeWorkflowStep"("roleId");

-- CreateIndex
CREATE INDEX "EmployeeUpgradeWorkflowStep_userId_idx" ON "EmployeeUpgradeWorkflowStep"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeUpgradeWorkflowStep_workflowId_sequence_key" ON "EmployeeUpgradeWorkflowStep"("workflowId", "sequence");

-- AddForeignKey
ALTER TABLE "UpgradeApproval" ADD CONSTRAINT "UpgradeApproval_workflowStepId_fkey" FOREIGN KEY ("workflowStepId") REFERENCES "EmployeeUpgradeWorkflowStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeUpgradeWorkflow" ADD CONSTRAINT "EmployeeUpgradeWorkflow_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeUpgradeWorkflowStep" ADD CONSTRAINT "EmployeeUpgradeWorkflowStep_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "EmployeeUpgradeWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeUpgradeWorkflowStep" ADD CONSTRAINT "EmployeeUpgradeWorkflowStep_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeUpgradeWorkflowStep" ADD CONSTRAINT "EmployeeUpgradeWorkflowStep_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
