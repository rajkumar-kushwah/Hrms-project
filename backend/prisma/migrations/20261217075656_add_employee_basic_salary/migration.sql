-- AlterTable
ALTER TABLE "User" ADD COLUMN     "basicSalary" DECIMAL(14,2),
ADD COLUMN     "dearnessAllowance" DECIMAL(14,2) DEFAULT 0;
