
import { UpgradeApproverType } from "@prisma/client";
import { prisma } from "../../src/config/db.ts";
import { isCompanyAdminRole } from "../../src/utilis/roleUtils.js";

export const seedEmployeeUpgradeWorkflows = async () => {
    console.log("Seeding Employee Upgrade workflows...");

    const companies = await prisma.company.findMany({
        select: {
            id: true,
            name: true,
        },
    });

    let createdCount = 0;
    let skippedCount = 0;

    for (const company of companies) {
        // Find Company Admin role for this company
        const roles = await prisma.role.findMany({
            where: {
                companyId: company.id,
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                isActive: true,
                isSystemRole: true,
                companyId: true,
            },
        });

        const adminRoles = roles.filter((role) =>
            isCompanyAdminRole(role)
        );

        if (adminRoles.length !== 1) {
            console.log(
                `Skipped ${company.name}: Expected one active Company Admin role, found ${adminRoles.length}`
            );
            skippedCount++;
            continue;
        }

        const companyAdminRole = adminRoles[0];

        // Check existing workflow
        const existingWorkflow =
            await prisma.employeeUpgradeWorkflow.findUnique({
                where: {
                    companyId: company.id,
                },
                include: {
                    steps: true,
                },
            });

        if (existingWorkflow?.steps.length) {
            console.log(
                `Workflow already exists: ${company.name}`
            );
            skippedCount++;
            continue;
        }

        if (existingWorkflow) {
            // Workflow exists but has no steps
            await prisma.employeeUpgradeWorkflowStep.createMany({
                data: [
                    {
                        workflowId: existingWorkflow.id,
                        name: "Reporting Manager Approval",
                        sequence: 1,
                        approverType:
                            UpgradeApproverType.REPORTING_MANAGER,
                        isRequired: false,
                        isActive: true,
                    },
                    {
                        workflowId: existingWorkflow.id,
                        name: "Company Admin Approval",
                        sequence: 2,
                        approverType: UpgradeApproverType.ROLE,
                        roleId: companyAdminRole.id,
                        isRequired: true,
                        isActive: true,
                    },
                ],
            });
        } else {
            // Create new workflow with default steps
            await prisma.employeeUpgradeWorkflow.create({
                data: {
                    companyId: company.id,
                    isActive: true,
                    steps: {
                        create: [
                            {
                                name: "Reporting Manager Approval",
                                sequence: 1,
                                approverType:
                                    UpgradeApproverType.REPORTING_MANAGER,
                                isRequired: false,
                                isActive: true,
                            },
                            {
                                name: "Company Admin Approval",
                                sequence: 2,
                                approverType: UpgradeApproverType.ROLE,
                                roleId: companyAdminRole.id,
                                isRequired: true,
                                isActive: true,
                            },
                        ],
                    },
                },
            });
        }

        console.log(
            `Workflow created: ${company.name}`
        );

        createdCount++;
    }

    console.log("\nEmployee Upgrade workflow seeding completed!");
    console.log(`Created: ${createdCount}`);
    console.log(`Skipped: ${skippedCount}`);
};
