/*
  Warnings:

  - Made the column `configurationId` on table `GratuityRule` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "GratuityRule" ALTER COLUMN "configurationId" SET NOT NULL;
