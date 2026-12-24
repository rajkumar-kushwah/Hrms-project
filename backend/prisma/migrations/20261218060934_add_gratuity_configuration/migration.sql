-- CreateEnum
CREATE TYPE "GratuityConfigurationContractType" AS ENUM ('LIMITED', 'UNLIMITED');

-- AlterTable
ALTER TABLE "GratuityRule" ADD COLUMN     "configurationId" TEXT;

-- CreateTable
CREATE TABLE "GratuityConfiguration" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contractType" "GratuityConfigurationContractType" NOT NULL,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "journalId" TEXT,
    "creditAccountId" TEXT,
    "debitAccountId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GratuityConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GratuityConfiguration_companyId_isActive_idx" ON "GratuityConfiguration"("companyId", "isActive");

-- CreateIndex
CREATE INDEX "GratuityConfiguration_companyId_contractType_idx" ON "GratuityConfiguration"("companyId", "contractType");

-- CreateIndex
CREATE UNIQUE INDEX "GratuityConfiguration_companyId_name_key" ON "GratuityConfiguration"("companyId", "name");

-- CreateIndex
CREATE INDEX "GratuityRule_configurationId_idx" ON "GratuityRule"("configurationId");

-- AddForeignKey
ALTER TABLE "GratuityRule" ADD CONSTRAINT "GratuityRule_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "GratuityConfiguration"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuityConfiguration" ADD CONSTRAINT "GratuityConfiguration_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
