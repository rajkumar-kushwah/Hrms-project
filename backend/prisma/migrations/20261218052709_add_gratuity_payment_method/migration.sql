-- CreateEnum
CREATE TYPE "GratuityPaymentMethod" AS ENUM ('NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'OTHER');

-- AlterTable
ALTER TABLE "GratuitySettlement" ADD COLUMN     "paymentMethod" "GratuityPaymentMethod";
