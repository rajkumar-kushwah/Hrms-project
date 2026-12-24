
import {
    Prisma,
    EmployeeUpgradeType,
    EmployeeUpgradeStatus,
    UpgradeApprovalStatus,
    EmploymentStatus,
    UpgradeApproverType,
} from "@prisma/client";

import { prisma } from "../config/db.js";

import {
    isSuperAdminRole,
    isCompanyAdminRole,
    hasModulePermission,
} from "../utilis/roleUtils.js";

import { MODULES } from "../utilis/moduleUtils.js";


// TYPES


export interface UpgradeData {
    designation?: string | null;
    categoryId?: string | null;
    grossSalary?: number | null;
    basicSalary?: number | null;
    dearnessAllowance?: number;
}

export interface CreateUpgradeInput {
    companyId: string;
    employeeId: string;
    requestedById: string;
    upgradeType: EmployeeUpgradeType;
    proposedData: UpgradeData;
    effectiveDate: Date;
    reason: string;
    remarks?: string | null;
}

export interface UpgradeListFilters {
    status?: EmployeeUpgradeStatus;
    employeeId?: string;
    search?: string;
    page?: number;
    limit?: number;
    approverId?: string;
    approvalView?: "PENDING" | "COMPLETED";
    scopeUserId?: string;
}

export interface ResubmitUpgradeInput {
    upgradeId: string;
    companyId: string;
    requestedById: string;
    proposedData: UpgradeData;
    effectiveDate: Date;
    reason: string;
    remarks?: string | null;
}

export type ApprovalAction =
    | "APPROVE"
    | "REJECT"
    | "SEND_BACK";

export interface ApprovalActionInput {
    upgradeId: string;
    companyId: string;
    approverId: string;
    action: ApprovalAction;
    comments?: string | null;
}

export interface CreateCorrectionInput {
    originalUpgradeId: string;
    companyId: string;
    requestedById: string;
    proposedData: UpgradeData;
    effectiveDate: Date;
    reason: string;
    remarks?: string | null;
}

export interface RevokeApprovalInput {
    upgradeId: string;
    companyId: string;
    revokedById: string;
    reason: string;
}
interface ApprovalAssignment {
    approverId: string;
    sequence: number;
    workflowStepId: string;
    stepName: string;
    approverType: UpgradeApproverType;
}

type UpgradeField =
    | "designation"
    | "categoryId"
    | "grossSalary"
    | "basicSalary"
    | "dearnessAllowance";

const ALLOWED_FIELDS: readonly UpgradeField[] = [
    "designation",
    "categoryId",
    "grossSalary",
    "basicSalary",
    "dearnessAllowance",
];

const COMPLETED_APPROVAL_STATUSES =
    new Set<UpgradeApprovalStatus>([
        UpgradeApprovalStatus.APPROVED,
        UpgradeApprovalStatus.REJECTED,
        UpgradeApprovalStatus.SENT_BACK,
    ]);


// COMMON HELPERS


const isAllowedField = (
    field: string,
): field is UpgradeField =>
    ALLOWED_FIELDS.includes(field as UpgradeField);

const normalizeProposedData = (
    data: UpgradeData,
): UpgradeData => {
    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data)
    ) {
        throw new Error("Invalid proposed employee data");
    }

    const invalidFields = Object.keys(data).filter(
        (field) => !isAllowedField(field),
    );

    if (invalidFields.length) {
        throw new Error(
            `Invalid upgrade fields: ${invalidFields.join(", ")}`,
        );
    }

    const normalized: UpgradeData = {};

    if (data.designation !== undefined) {
        if (
            data.designation !== null &&
            typeof data.designation !== "string"
        ) {
            throw new Error("Invalid designation");
        }

        normalized.designation =
            data.designation?.trim() || null;
    }

    if (data.categoryId !== undefined) {
        if (
            data.categoryId !== null &&
            typeof data.categoryId !== "string"
        ) {
            throw new Error("Invalid department");
        }

        normalized.categoryId =
            data.categoryId?.trim() || null;
    }

    if (data.grossSalary !== undefined) {
        if (data.grossSalary === null) {
            normalized.grossSalary = null;
        } else {
            const salary = Number(data.grossSalary);

            if (!Number.isFinite(salary) || salary < 0) {
                throw new Error(
                    "Gross salary must be a valid non-negative number",
                );
            }

            normalized.grossSalary = salary;
        }
    }
    if (data.basicSalary !== undefined) {
        if (data.basicSalary === null) {
            normalized.basicSalary = null;
        } else {
            const salary = Number(data.basicSalary);

            if (!Number.isFinite(salary) || salary < 0) {
                throw new Error(
                    "Basic salary must be a valid non-negative number",
                );
            }

            normalized.basicSalary = salary;
        }
    }
    if (data.dearnessAllowance !== undefined) {
        const allowance = Number(data.dearnessAllowance);

        if (!Number.isFinite(allowance) || allowance < 0) {
            throw new Error(
                "Dearness allowance must be a valid non-negative number",
            );
        }

        normalized.dearnessAllowance = allowance;
    }

    if (!Object.keys(normalized).length) {
        throw new Error(
            "At least one proposed field is required",
        );
    }

    return normalized;
};

const getChangedFields = (
    currentData: UpgradeData,
    proposedData: UpgradeData,
): UpgradeField[] => {
    return (Object.keys(proposedData) as string[]).filter(
        (field): field is UpgradeField =>
            isAllowedField(field) &&
            currentData[field] !== proposedData[field],
    );
};

const getCurrentEmployeeData = (employee: {
    designation: string | null; categoryId: string | null; grossSalary: number | null; basicSalary: Prisma.Decimal | null;
    dearnessAllowance: Prisma.Decimal | null;
}): UpgradeData => ({
    designation: employee.designation, categoryId: employee.categoryId, grossSalary: employee.grossSalary, basicSalary: employee.basicSalary
        ? Number(employee.basicSalary)
        : null,
    dearnessAllowance: Number(employee.dearnessAllowance ?? 0),
});

const validateProposedData = async (
    companyId: string,
    employeeBranchId: string | null,
    proposedData: UpgradeData,
): Promise<void> => {
    if (
        proposedData.categoryId !== undefined &&
        proposedData.categoryId !== null
    ) {
        if (!employeeBranchId) {
            throw new Error(
                "Employee must have an assigned branch before changing department",
            );
        }

        const category = await prisma.category.findFirst({
            where: {
                id: proposedData.categoryId,
                companyId,
                branchId: employeeBranchId,
                isActive: true,
            },
            select: {
                id: true,
            },
        });

        if (!category) {
            throw new Error(
                "Selected department does not belong to the employee's company and branch",
            );
        }
    }

    if (
        proposedData.grossSalary !== undefined &&
        proposedData.grossSalary !== null &&
        (
            !Number.isFinite(proposedData.grossSalary) ||
            proposedData.grossSalary < 0
        )
    ) {
        throw new Error(
            "Gross salary must be a valid non-negative number",
        );
    }
};


// WORKFLOW APPROVER LOOKUP


const findEligibleWorkflowUsers = async (
    companyId: string,
    options: {
        userId?: string;
        roleId?: number;
    },
) => {
    const users = await prisma.user.findMany({
        where: {
            companyId,
            isActive: true,
            employmentStatus: EmploymentStatus.ACTIVE,

            ...(options.userId
                ? { id: options.userId }
                : {}),

            ...(options.roleId !== undefined
                ? { roleId: options.roleId }
                : {}),
        },

        include: {
            role: {
                include: {
                    permissions: {
                        include: {
                            module: true,
                        },
                    },
                },
            },
        },
    });

    return users.filter((user) => {
        if (!user.role) return false;

        if (isSuperAdminRole(user.role)) return false;

        return (
            hasModulePermission(
                user,
                MODULES.UPGRADE_APPROVALS,
                "view",
                companyId,
            ) &&
            hasModulePermission(
                user,
                MODULES.UPGRADE_APPROVALS,
                "edit",
                companyId,
            )
        );
    });
};


// BUILD DATABASE-DRIVEN APPROVAL WORKFLOW


const buildApprovalAssignments = async (
    companyId: string,
    employee: {
        id: string;
        reportingManagerId: string | null;
    },
    requesterId: string,
): Promise<ApprovalAssignment[]> => {
    const workflow =
        await prisma.employeeUpgradeWorkflow.findUnique({
            where: {
                companyId,
            },
            include: {
                steps: {
                    where: {
                        isActive: true,
                    },
                    orderBy: {
                        sequence: "asc",
                    },
                },
            },
        });

    if (!workflow || !workflow.isActive) {
        throw new Error(
            "Employee Upgrade workflow is not configured or inactive for this company",
        );
    }

    if (!workflow.steps.length) {
        throw new Error(
            "No active approval steps are configured for this company",
        );
    }

    const lastStep =
        workflow.steps[workflow.steps.length - 1];

    if (!lastStep || !lastStep.isRequired) {
        throw new Error(
            "The final Company Admin approval step must be required",
        );
    }

    if (
        lastStep.approverType !== UpgradeApproverType.ROLE &&
        lastStep.approverType !== UpgradeApproverType.USER
    ) {
        throw new Error(
            "The final approval step must be assigned to a Company Admin role or user",
        );
    }

    const assignments: ApprovalAssignment[] = [];

    for (const step of workflow.steps) {
        let candidates: Awaited<
            ReturnType<typeof findEligibleWorkflowUsers>
        > = [];

        switch (step.approverType) {
            case UpgradeApproverType.REPORTING_MANAGER: {
                if (
                    step.roleId !== null ||
                    step.userId !== null
                ) {
                    throw new Error(
                        `Invalid Reporting Manager configuration at step "${step.name}"`,
                    );
                }

                if (employee.reportingManagerId) {
                    candidates =
                        await findEligibleWorkflowUsers(
                            companyId,
                            {
                                userId: employee.reportingManagerId,
                            },
                        );
                }

                break;
            }

            case UpgradeApproverType.ROLE: {
                if (
                    step.roleId === null ||
                    step.userId !== null
                ) {
                    throw new Error(
                        `Invalid Role configuration at step "${step.name}"`,
                    );
                }

                candidates =
                    await findEligibleWorkflowUsers(
                        companyId,
                        {
                            roleId: step.roleId,
                        },
                    );

                break;
            }

            case UpgradeApproverType.USER: {
                if (
                    step.userId === null ||
                    step.roleId !== null
                ) {
                    throw new Error(
                        `Invalid User configuration at step "${step.name}"`,
                    );
                }

                candidates =
                    await findEligibleWorkflowUsers(
                        companyId,
                        {
                            userId: step.userId,
                        },
                    );

                break;
            }

            default:
                throw new Error(
                    `Unsupported approver type at step "${step.name}"`,
                );
        }

        candidates = candidates.filter(
            (candidate) =>
                candidate.id !== requesterId,
        );

        // Optional step can be skipped if no eligible approver exists.
        if (!candidates.length) {
            if (step.isRequired) {
                throw new Error(
                    `Required approver is unavailable for workflow step "${step.name}". Check the assigned user and their approval permissions.`,
                );
            }

            continue;
        }

        if (candidates.length > 1) {
            throw new Error(
                `Multiple eligible approvers found for "${step.name}". Configure a specific USER approver instead of a ROLE approver.`,
            );
        }

        const approver = candidates[0];

        if (!approver?.role) {
            throw new Error(
                `Approver role is missing for workflow step "${step.name}"`,
            );
        }

        if (isSuperAdminRole(approver.role)) {
            throw new Error(
                "Super Admin cannot be assigned to a company Employee Upgrade workflow",
            );
        }

        if (
            step.id === lastStep.id &&
            !isCompanyAdminRole(approver.role)
        ) {
            throw new Error(
                "The final Employee Upgrade approver must be an active Company Admin",
            );
        }

        assignments.push({
            approverId: approver.id,
            sequence: step.sequence,
            workflowStepId: step.id,
            stepName: step.name,
            approverType: step.approverType,
        });
    }

    if (!assignments.length) {
        throw new Error(
            "No eligible approvers found in the company workflow",
        );
    }

    const finalAssignment =
        assignments[assignments.length - 1];

    if (
        !finalAssignment ||
        finalAssignment.workflowStepId !== lastStep.id
    ) {
        throw new Error(
            "The configured final Company Admin approval step could not be assigned",
        );
    }

    return assignments;
};


// APPLY APPROVED UPGRADE


export const applyApprovedUpgrade = async (
    upgradeId: string,
) => {
    return prisma.$transaction(async (tx) => {
        const upgrade =
            await tx.employeeUpgrade.findUnique({
                where: {
                    id: upgradeId,
                },
            });

        if (!upgrade) {
            throw new Error("Upgrade request not found");
        }

        if (
            upgrade.status === EmployeeUpgradeStatus.APPLIED
        ) {
            return upgrade;
        }

        if (
            upgrade.status !== EmployeeUpgradeStatus.APPROVED
        ) {
            throw new Error(
                "Only approved upgrades can be applied",
            );
        }

        if (upgrade.effectiveDate.getTime() > Date.now()) {
            throw new Error(
                "Upgrade effective date has not arrived",
            );
        }

        const employee = await tx.user.findFirst({
            where: {
                id: upgrade.employeeId,
                companyId: upgrade.companyId,
                isActive: true,
                employmentStatus: EmploymentStatus.ACTIVE,
            },
            select: {
                id: true,
                branchId: true,
                designation: true,
                categoryId: true,
                grossSalary: true,
                basicSalary: true,
                dearnessAllowance: true,
            },
        });

        if (!employee) {
            throw new Error(
                "Employee is no longer active in the upgrade company",
            );
        }

        const proposedData = normalizeProposedData(
            upgrade.proposedData as unknown as UpgradeData,
        );

        const currentData =
            upgrade.currentData as unknown as UpgradeData;
        // A correction must still match the employee data
        // that was present when the correction was submitted.
        if (
            upgrade.upgradeType === EmployeeUpgradeType.CORRECTION
        ) {
            const latestEmployeeData =
                getCurrentEmployeeData(employee);

            const hasStaleData = upgrade.changedFields.some(
                (field) =>
                    isAllowedField(field) &&
                    latestEmployeeData[field] !== currentData[field],
            );

            if (hasStaleData) {
                throw new Error(
                    "Employee details have changed since this correction request was created. Please create a new correction request.",
                );
            }
        }

        await validateProposedData(
            upgrade.companyId,
            employee.branchId,
            proposedData,
        );

        const claim = await tx.employeeUpgrade.updateMany({
            where: {
                id: upgrade.id,
                status: EmployeeUpgradeStatus.APPROVED,
                appliedAt: null,
            },
            data: {
                status: EmployeeUpgradeStatus.APPLIED,
                appliedAt: new Date(),
            },
        });

        if (claim.count !== 1) {
            const latest =
                await tx.employeeUpgrade.findUnique({
                    where: {
                        id: upgrade.id,
                    },
                });

            if (
                latest?.status ===
                EmployeeUpgradeStatus.APPLIED
            ) {
                return latest;
            }

            throw new Error(
                "Upgrade has already been processed",
            );
        }

        const employeeUpdate: Prisma.UserUpdateInput = {};

        for (const field of upgrade.changedFields) {
            if (!isAllowedField(field)) continue;

            const value = proposedData[field];

            switch (field) {
                case "designation":
                    employeeUpdate.designation =
                        value as string | null;
                    break;

                case "categoryId": {
                    const categoryId =
                        value as string | null;

                    employeeUpdate.category = categoryId
                        ? {
                            connect: {
                                id: categoryId,
                            },
                        }
                        : {
                            disconnect: true,
                        };

                    break;
                }

                case "grossSalary":
                    employeeUpdate.grossSalary =
                        value as number | null;
                    break;

                case "basicSalary":
                    if (value === undefined) {
                        break;
                    }
                    employeeUpdate.basicSalary =
                        value === null ? null : new Prisma.Decimal(value);
                    break;

                case "dearnessAllowance":
                    employeeUpdate.dearnessAllowance =
                        new Prisma.Decimal(value as number);
                    break;
            }
        }

        const updatedEmployee = await tx.user.update({
            where: {
                id: employee.id,
            },
            data: employeeUpdate,
            select: {
                designation: true,
                categoryId: true,
                grossSalary: true,
                basicSalary: true,
                dearnessAllowance: true,
            },
        });

        const newData: UpgradeData =
            getCurrentEmployeeData(updatedEmployee);

        await tx.employeeCareerHistory.upsert({
            where: {
                upgradeId: upgrade.id,
            },
            update: {},
            create: {
                companyId: upgrade.companyId,
                employeeId: upgrade.employeeId,
                upgradeId: upgrade.id,
                createdById: upgrade.requestedById,
                changeType: upgrade.upgradeType,
                effectiveDate: upgrade.effectiveDate,
                previousData:
                    currentData as Prisma.InputJsonValue,
                newData:
                    newData as Prisma.InputJsonValue,
            },
        });

        return tx.employeeUpgrade.findUniqueOrThrow({
            where: {
                id: upgrade.id,
            },
        });
    });
};


// CREATE UPGRADE REQUEST


export const createUpgradeRequest = async (
    input: CreateUpgradeInput,
) => {
    const {
        companyId,
        employeeId,
        requestedById,
        upgradeType,
        effectiveDate,
        reason,
        remarks,
    } = input;

    if (upgradeType === EmployeeUpgradeType.CORRECTION) {
        throw new Error(
            "Use the correction request endpoint for correcting an applied upgrade",
        );
    }

    if (!companyId || !employeeId || !requestedById) {
        throw new Error(
            "Company, employee and requester are required",
        );
    }

    if (!reason?.trim()) {
        throw new Error("Upgrade reason is required");
    }

    if (
        !(effectiveDate instanceof Date) ||
        Number.isNaN(effectiveDate.getTime())
    ) {
        throw new Error(
            "Valid effective date is required",
        );
    }

    const proposedData = normalizeProposedData(
        input.proposedData,
    );

    const [employee, requester] = await Promise.all([
        prisma.user.findFirst({
            where: {
                id: employeeId,
                companyId,
                isActive: true,
                employmentStatus: EmploymentStatus.ACTIVE,
            },
        }),

        prisma.user.findUnique({
            where: {
                id: requestedById,
            },
            include: {
                role: true,
            },
        }),
    ]);

    if (!employee) {
        throw new Error(
            "Employee not found or inactive in this company",
        );
    }

    if (
        !requester ||
        !requester.role ||
        !requester.isActive
    ) {
        throw new Error(
            "Requester or requester role not found",
        );
    }

    if (isSuperAdminRole(requester.role)) {
        throw new Error(
            "Super Admin cannot initiate company Employee Upgrade requests",
        );
    }

    if (requester.companyId !== companyId) {
        throw new Error(
            "Requester does not belong to this company",
        );
    }

    await validateProposedData(
        companyId,
        employee.branchId,
        proposedData,
    );

    const currentData =
        getCurrentEmployeeData(employee);

    const changedFields = getChangedFields(
        currentData,
        proposedData,
    );

    if (!changedFields.length) {
        throw new Error(
            "Proposed details are same as current details",
        );
    }

    const assignments = await buildApprovalAssignments(
        companyId,
        employee,
        requestedById,
    );

    const upgrade = await prisma.$transaction(
        async (tx) => {
            const createdUpgrade =
                await tx.employeeUpgrade.create({
                    data: {
                        companyId,
                        employeeId,
                        requestedById,
                        upgradeType,
                        status: EmployeeUpgradeStatus.PENDING,
                        currentData:
                            currentData as Prisma.InputJsonValue,
                        proposedData:
                            proposedData as Prisma.InputJsonValue,
                        changedFields,
                        effectiveDate,
                        reason: reason.trim(),
                        remarks: remarks?.trim() || null,
                        submittedAt: new Date(),
                    },
                });

            await tx.upgradeApproval.createMany({
                data: assignments.map((assignment) => ({
                    companyId,
                    upgradeId: createdUpgrade.id,
                    approverId: assignment.approverId,
                    sequence: assignment.sequence,
                    status: UpgradeApprovalStatus.PENDING,
                    workflowStepId:
                        assignment.workflowStepId,
                    stepName: assignment.stepName,
                    approverType: assignment.approverType,
                })),
            });

            return createdUpgrade;
        },
    );

    return getUpgradeRequestById(
        upgrade.id,
        companyId,
        requestedById,
    );
};

// CREATE CORRECTION REQUEST FOR AN APPLIED UPGRADE

export const createCorrectionRequest = async (
    input: CreateCorrectionInput,
) => {
    const {
        originalUpgradeId,
        companyId,
        requestedById,
        effectiveDate,
        reason,
        remarks,
    } = input;

    if (!originalUpgradeId || !companyId || !requestedById) {
        throw new Error(
            "Original upgrade, company and requester are required",
        );
    }

    if (!reason?.trim()) {
        throw new Error("Correction reason is required");
    }

    if (
        !(effectiveDate instanceof Date) ||
        Number.isNaN(effectiveDate.getTime())
    ) {
        throw new Error("Valid effective date is required");
    }

    const originalUpgrade =
        await prisma.employeeUpgrade.findFirst({
            where: {
                id: originalUpgradeId,
                companyId,
                status: EmployeeUpgradeStatus.APPLIED,
                appliedAt: {
                    not: null,
                },
            },
        });

    if (!originalUpgrade) {
        throw new Error(
            "Only an applied upgrade can be corrected",
        );
    }

    const existingCorrection =
        await prisma.employeeUpgrade.findFirst({
            where: {
                correctionOfId: originalUpgradeId,
                companyId,
                status: {
                    in: [
                        EmployeeUpgradeStatus.PENDING,
                        EmployeeUpgradeStatus.APPROVED,
                        EmployeeUpgradeStatus.SENT_BACK,
                    ],
                },
            },
            select: {
                id: true,
            },
        });

    if (existingCorrection) {
        throw new Error(
            "An active correction request already exists for this upgrade",
        );
    }

    const [employee, requester] = await Promise.all([
        prisma.user.findFirst({
            where: {
                id: originalUpgrade.employeeId,
                companyId,
                isActive: true,
                employmentStatus: EmploymentStatus.ACTIVE,
            },
        }),

        prisma.user.findFirst({
            where: {
                id: requestedById,
                companyId,
                isActive: true,
            },
            include: {
                role: true,
            },
        }),
    ]);

    if (!employee) {
        throw new Error(
            "Employee not found or inactive in this company",
        );
    }

    if (!requester?.role) {
        throw new Error("Active requester or requester role not found");
    }

    if (isSuperAdminRole(requester.role)) {
        throw new Error(
            "Super Admin cannot initiate company Employee Upgrade corrections",
        );
    }

    const proposedData = normalizeProposedData(
        input.proposedData,
    );

    await validateProposedData(
        companyId,
        employee.branchId,
        proposedData,
    );

    const currentData = getCurrentEmployeeData(employee);

    const changedFields = getChangedFields(
        currentData,
        proposedData,
    );

    if (!changedFields.length) {
        throw new Error(
            "Proposed details are same as current employee details",
        );
    }

    const assignments = await buildApprovalAssignments(
        companyId,
        employee,
        requestedById,
    );

    const correction = await prisma.$transaction(
        async (tx) => {
            // Recheck original status inside transaction.
            const latestOriginal =
                await tx.employeeUpgrade.findFirst({
                    where: {
                        id: originalUpgradeId,
                        companyId,
                        status: EmployeeUpgradeStatus.APPLIED,
                        appliedAt: {
                            not: null,
                        },
                    },
                    select: {
                        id: true,
                    },
                });

            if (!latestOriginal) {
                throw new Error(
                    "Original upgrade is no longer available for correction",
                );
            }

            const duplicate =
                await tx.employeeUpgrade.findFirst({
                    where: {
                        correctionOfId: originalUpgradeId,
                        status: {
                            in: [
                                EmployeeUpgradeStatus.PENDING,
                                EmployeeUpgradeStatus.APPROVED,
                                EmployeeUpgradeStatus.SENT_BACK,
                            ],
                        },
                    },
                    select: {
                        id: true,
                    },
                });

            if (duplicate) {
                throw new Error(
                    "An active correction request already exists for this upgrade",
                );
            }

            const created =
                await tx.employeeUpgrade.create({
                    data: {
                        companyId,
                        employeeId: originalUpgrade.employeeId,
                        requestedById,
                        correctionOfId: originalUpgradeId,
                        upgradeType: EmployeeUpgradeType.CORRECTION,
                        status: EmployeeUpgradeStatus.PENDING,
                        currentData:
                            currentData as Prisma.InputJsonValue,
                        proposedData:
                            proposedData as Prisma.InputJsonValue,
                        changedFields,
                        effectiveDate,
                        reason: reason.trim(),
                        remarks: remarks?.trim() || null,
                        submittedAt: new Date(),
                    },
                });

            await tx.upgradeApproval.createMany({
                data: assignments.map((assignment) => ({
                    companyId,
                    upgradeId: created.id,
                    approverId: assignment.approverId,
                    sequence: assignment.sequence,
                    status: UpgradeApprovalStatus.PENDING,
                    workflowStepId: assignment.workflowStepId,
                    stepName: assignment.stepName,
                    approverType: assignment.approverType,
                })),
            });

            return created;
        },
    );

    return getUpgradeRequestById(
        correction.id,
        companyId,
        requestedById,
    );
};

// GET UPGRADE REQUESTS


export const getUpgradeRequests = async (
    companyId: string,
    filters: UpgradeListFilters = {},
) => {
    if (!companyId) {
        throw new Error("Company ID is required");
    }

    const {
        status,
        employeeId,
        search,
        page = 1,
        limit = 10,
        approverId,
        approvalView,
        scopeUserId,
    } = filters;

    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(
        100,
        Math.max(1, Math.floor(limit)),
    );

    const where: Prisma.EmployeeUpgradeWhereInput = {
        companyId,

        ...(status ? { status } : {}),
        ...(employeeId ? { employeeId } : {}),

        // OWN dashboard scope: only own employee/requester records.
        // Approval assignments are handled separately by approvalView.
        ...(scopeUserId
            ? {
                OR: [
                    { employeeId: scopeUserId },
                    { requestedById: scopeUserId },
                ],
            }
            : {}),

        ...(search?.trim()
            ? {
                employee: {
                    OR: [
                        {
                            name: {
                                contains: search.trim(),
                                mode: "insensitive",
                            },
                        },
                        {
                            email: {
                                contains: search.trim(),
                                mode: "insensitive",
                            },
                        },
                        {
                            employeeCode: {
                                contains: search.trim(),
                                mode: "insensitive",
                            },
                        },
                    ],
                },
            }
            : {}),

        ...(approverId &&
            approvalView === "COMPLETED"
            ? {
                approvals: {
                    some: {
                        approverId,
                        status: {
                            in: [
                                ...COMPLETED_APPROVAL_STATUSES,
                            ],
                        },
                    },
                },
            }
            : {}),

        ...(approverId &&
            approvalView === "PENDING"
            ? {
                approvals: {
                    some: {
                        approverId,
                        status: UpgradeApprovalStatus.PENDING,
                    },
                },
            }
            : {}),
    };

    const requests =
        await prisma.employeeUpgrade.findMany({
            where,
            orderBy: {
                createdAt: "desc",
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        employeeCode: true,
                        designation: true,
                    },
                },
                requestedBy: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
                approvals: {
                    orderBy: {
                        sequence: "asc",
                    },
                    include: {
                        approver: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        });

    let formattedRequests = requests.map((request) => {
        const firstPending =
            request.approvals.find(
                (approval) =>
                    approval.status ===
                    UpgradeApprovalStatus.PENDING,
            );

        const canAct = Boolean(
            approverId &&
            request.status ===
            EmployeeUpgradeStatus.PENDING &&
            firstPending?.approverId === approverId,
        );

        const myApprovals = approverId
            ? request.approvals.filter(
                (approval) =>
                    approval.approverId === approverId &&
                    COMPLETED_APPROVAL_STATUSES.has(
                        approval.status,
                    ),
            )
            : [];

        return {
            ...request,
            initiatedBy: request.requestedBy,
            canAct,
            myApprovals,
        };
    });

    if (approverId && approvalView === "PENDING") {
        formattedRequests = formattedRequests.filter(
            (request) => request.canAct,
        );
    }

    if (approverId && approvalView === "COMPLETED") {
        formattedRequests = formattedRequests.filter(
            (request) => request.myApprovals.length > 0,
        );
    }

    if (approverId && !approvalView) {
        formattedRequests = formattedRequests.filter(
            (request) => request.canAct,
        );
    }

    const total = formattedRequests.length;
    const skip = (safePage - 1) * safeLimit;

    return {
        data: formattedRequests.slice(
            skip,
            skip + safeLimit,
        ),
        pagination: {
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.ceil(total / safeLimit),
        },
    };
};


// GET SINGLE UPGRADE REQUEST


export const getUpgradeRequestById = async (
    upgradeId: string,
    companyId: string,
    currentUserId?: string,
    ownScope = false,
    approvalOnly = false,
) => {
    if (!upgradeId || !companyId) {
        throw new Error(
            "Upgrade ID and company ID are required",
        );
    }

    const request =
        await prisma.employeeUpgrade.findFirst({
            where: {
                id: upgradeId,
                companyId,

                ...(approvalOnly && currentUserId
                    ? {
                        approvals: {
                            some: {
                                approverId: currentUserId,
                            },
                        },
                    }
                    : {}),

                ...(ownScope && currentUserId
                    ? {
                        OR: [
                            { employeeId: currentUserId },
                            { requestedById: currentUserId },
                        ],
                    }
                    : {}),
            },

            include: {
                employee: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        employeeCode: true,
                        designation: true,
                    },
                },
                requestedBy: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                approvals: {
                    orderBy: {
                        sequence: "asc",
                    },
                    include: {
                        approver: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        });

    if (!request) {
        throw new Error("Upgrade request not found");
    }

    const firstPending =
        request.approvals.find(
            (approval) =>
                approval.status ===
                UpgradeApprovalStatus.PENDING,
        );

    return {
        ...request,
        initiatedBy: request.requestedBy,
        canAct: Boolean(
            currentUserId &&
            request.status ===
            EmployeeUpgradeStatus.PENDING &&
            firstPending?.approverId === currentUserId,
        ),
    };
};


// APPROVE / REJECT / SEND BACK


export const actOnUpgradeRequest = async (
    input: ApprovalActionInput,
) => {
    const {
        upgradeId,
        companyId,
        approverId,
        action,
        comments,
    } = input;

    if (!upgradeId || !companyId || !approverId) {
        throw new Error(
            "Upgrade, company and approver are required",
        );
    }

    if (
        action !== "APPROVE" &&
        action !== "REJECT" &&
        action !== "SEND_BACK"
    ) {
        throw new Error("Invalid approval action");
    }

    if (
        (action === "REJECT" ||
            action === "SEND_BACK") &&
        !comments?.trim()
    ) {
        throw new Error(
            "Comments are required for this action",
        );
    }

    const updatedUpgrade = await prisma.$transaction(
        async (tx) => {
            const approver = await tx.user.findFirst({
                where: {
                    id: approverId,
                    companyId,
                    isActive: true,
                    employmentStatus: EmploymentStatus.ACTIVE,
                },
                include: {
                    role: true,
                },
            });

            if (!approver || !approver.role) {
                throw new Error(
                    "Active company approver not found",
                );
            }

            if (isSuperAdminRole(approver.role)) {
                throw new Error(
                    "Super Admin cannot approve company Employee Upgrade requests",
                );
            }

            // Recheck PBAC permission at service level too.
            const approverWithPermissions =
                await tx.user.findUnique({
                    where: {
                        id: approverId,
                    },
                    include: {
                        role: {
                            include: {
                                permissions: {
                                    include: {
                                        module: true,
                                    },
                                },
                            },
                        },
                    },
                });

            if (
                !approverWithPermissions ||
                !hasModulePermission(
                    approverWithPermissions,
                    MODULES.UPGRADE_APPROVALS,
                    "view",
                    companyId,
                ) ||
                !hasModulePermission(
                    approverWithPermissions,
                    MODULES.UPGRADE_APPROVALS,
                    "edit",
                    companyId,
                )
            ) {
                throw new Error(
                    "You do not have permission to approve upgrade requests",
                );
            }

            const upgrade =
                await tx.employeeUpgrade.findFirst({
                    where: {
                        id: upgradeId,
                        companyId,
                        status: EmployeeUpgradeStatus.PENDING,
                    },
                    include: {
                        approvals: {
                            orderBy: {
                                sequence: "asc",
                            },
                        },
                    },
                });

            if (!upgrade) {
                throw new Error(
                    "Pending upgrade request not found",
                );
            }

            if (upgrade.requestedById === approverId) {
                throw new Error(
                    "You cannot approve your own upgrade request",
                );
            }

            const currentApproval =
                upgrade.approvals.find(
                    (approval) =>
                        approval.status ===
                        UpgradeApprovalStatus.PENDING,
                );

            if (
                !currentApproval ||
                currentApproval.approverId !== approverId
            ) {
                throw new Error(
                    "This request is not assigned to you",
                );
            }

            const approvalStatus =
                action === "APPROVE"
                    ? UpgradeApprovalStatus.APPROVED
                    : action === "REJECT"
                        ? UpgradeApprovalStatus.REJECTED
                        : UpgradeApprovalStatus.SENT_BACK;

            const approvalUpdate =
                await tx.upgradeApproval.updateMany({
                    where: {
                        id: currentApproval.id,
                        approverId,
                        status: UpgradeApprovalStatus.PENDING,
                    },
                    data: {
                        status: approvalStatus,
                        comments: comments?.trim() || null,
                        actedAt: new Date(),
                    },
                });

            if (approvalUpdate.count !== 1) {
                throw new Error(
                    "This approval has already been processed",
                );
            }

            if (action !== "APPROVE") {
                await tx.upgradeApproval.updateMany({
                    where: {
                        upgradeId,
                        status: UpgradeApprovalStatus.PENDING,
                    },
                    data: {
                        status: UpgradeApprovalStatus.SKIPPED,
                    },
                });

                return tx.employeeUpgrade.update({
                    where: {
                        id: upgradeId,
                    },
                    data: {
                        status:
                            action === "REJECT"
                                ? EmployeeUpgradeStatus.REJECTED
                                : EmployeeUpgradeStatus.SENT_BACK,
                    },
                });
            }

            const nextApproval =
                upgrade.approvals.find(
                    (approval) =>
                        approval.sequence >
                        currentApproval.sequence &&
                        approval.status ===
                        UpgradeApprovalStatus.PENDING,
                );

            if (nextApproval) {
                return tx.employeeUpgrade.findUniqueOrThrow({
                    where: {
                        id: upgradeId,
                    },
                });
            }

            return tx.employeeUpgrade.update({
                where: {
                    id: upgradeId,
                },
                data: {
                    status: EmployeeUpgradeStatus.APPROVED,
                    approvedAt: new Date(),
                },
            });
        },
    );

    if (
        updatedUpgrade.status ===
        EmployeeUpgradeStatus.APPROVED &&
        updatedUpgrade.effectiveDate.getTime() <= Date.now()
    ) {
        return applyApprovedUpgrade(upgradeId);
    }

    return getUpgradeRequestById(
        upgradeId,
        companyId,
        approverId,
        false,
        true,
    );
};


// RESUBMIT SENT-BACK REQUEST


export const resubmitUpgradeRequest = async (
    input: ResubmitUpgradeInput,
) => {
    const {
        upgradeId,
        companyId,
        requestedById,
        effectiveDate,
        reason,
        remarks,
    } = input;

    if (!upgradeId || !companyId || !requestedById) {
        throw new Error(
            "Upgrade, company and requester are required",
        );
    }

    if (!reason?.trim()) {
        throw new Error("Upgrade reason is required");
    }

    if (
        !(effectiveDate instanceof Date) ||
        Number.isNaN(effectiveDate.getTime())
    ) {
        throw new Error(
            "Valid effective date is required",
        );
    }

    const existing =
        await prisma.employeeUpgrade.findFirst({
            where: {
                id: upgradeId,
                companyId,
                requestedById,
                status: EmployeeUpgradeStatus.SENT_BACK,
            },
        });

    if (!existing) {
        throw new Error(
            "Sent-back upgrade request not found or you are not authorized to resubmit it",
        );
    }

    const [employee, requester] = await Promise.all([
        prisma.user.findFirst({
            where: {
                id: existing.employeeId,
                companyId,
                isActive: true,
                employmentStatus: EmploymentStatus.ACTIVE,
            },
        }),

        prisma.user.findUnique({
            where: {
                id: requestedById,
            },
            include: {
                role: true,
            },
        }),
    ]);

    if (!employee) {
        throw new Error(
            "Employee not found or inactive in this company",
        );
    }

    if (
        !requester ||
        !requester.role ||
        !requester.isActive
    ) {
        throw new Error(
            "Original requester or role not found",
        );
    }

    if (
        isSuperAdminRole(requester.role) ||
        requester.companyId !== companyId
    ) {
        throw new Error(
            "You cannot resubmit a request for this company",
        );
    }

    const proposedData = normalizeProposedData(
        input.proposedData,
    );

    await validateProposedData(
        companyId,
        employee.branchId,
        proposedData,
    );

    const currentData =
        getCurrentEmployeeData(employee);

    const changedFields = getChangedFields(
        currentData,
        proposedData,
    );

    if (!changedFields.length) {
        throw new Error(
            "Proposed details are same as current employee details",
        );
    }

    const assignments = await buildApprovalAssignments(
        companyId,
        employee,
        requestedById,
    );

    const updatedUpgrade = await prisma.$transaction(
        async (tx) => {
            const claim =
                await tx.employeeUpgrade.updateMany({
                    where: {
                        id: upgradeId,
                        companyId,
                        requestedById,
                        status: EmployeeUpgradeStatus.SENT_BACK,
                    },
                    data: {
                        status: EmployeeUpgradeStatus.PENDING,
                        currentData:
                            currentData as Prisma.InputJsonValue,
                        proposedData:
                            proposedData as Prisma.InputJsonValue,
                        changedFields,
                        effectiveDate,
                        reason: reason.trim(),
                        remarks: remarks?.trim() || null,
                        submittedAt: new Date(),
                        approvedAt: null,
                        appliedAt: null,
                    },
                });

            if (claim.count !== 1) {
                throw new Error(
                    "This request has already been resubmitted",
                );
            }

            const latestApproval =
                await tx.upgradeApproval.findFirst({
                    where: {
                        upgradeId,
                    },
                    orderBy: {
                        sequence: "desc",
                    },
                    select: {
                        sequence: true,
                    },
                });

            const nextSequence =
                (latestApproval?.sequence ?? 0) + 1;

            await tx.upgradeApproval.createMany({
                data: assignments.map(
                    (assignment, index) => ({
                        companyId,
                        upgradeId,
                        approverId: assignment.approverId,
                        sequence: nextSequence + index,
                        status: UpgradeApprovalStatus.PENDING,
                        workflowStepId:
                            assignment.workflowStepId,
                        stepName: assignment.stepName,
                        approverType:
                            assignment.approverType,
                    }),
                ),
            });

            return tx.employeeUpgrade.findUniqueOrThrow({
                where: {
                    id: upgradeId,
                },
            });
        },
    );

    return getUpgradeRequestById(
        updatedUpgrade.id,
        companyId,
        requestedById,
    );
};


// APPLY DUE APPROVED UPGRADES


export const applyDueApprovedUpgrades = async () => {
    const dueUpgrades =
        await prisma.employeeUpgrade.findMany({
            where: {
                status: EmployeeUpgradeStatus.APPROVED,
                appliedAt: null,
                effectiveDate: {
                    lte: new Date(),
                },
            },
            select: {
                id: true,
            },
            orderBy: {
                effectiveDate: "asc",
            },
        });

    const results = await Promise.allSettled(
        dueUpgrades.map(({ id }) =>
            applyApprovedUpgrade(id),
        ),
    );

    return {
        total: dueUpgrades.length,
        applied: results.filter(
            (result) => result.status === "fulfilled",
        ).length,
        failed: results.filter(
            (result) => result.status === "rejected",
        ).length,
    };
};


// EMPLOYEE UPGRADE HISTORY


export interface UpgradeHistoryFilters {
    employeeId?: string;
    search?: string;
    changeType?: EmployeeUpgradeType;
    page?: number;
    limit?: number;
}

export const getEmployeeUpgradeHistory = async (
    companyId: string,
    filters: UpgradeHistoryFilters = {},
) => {
    if (!companyId) {
        throw new Error("Company ID is required");
    }

    const {
        employeeId,
        search,
        changeType,
        page = 1,
        limit = 10,
    } = filters;

    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(
        100,
        Math.max(1, Math.floor(limit)),
    );

    const where: Prisma.EmployeeCareerHistoryWhereInput = {
        companyId,

        ...(employeeId ? { employeeId } : {}),
        ...(changeType ? { changeType } : {}),

        ...(search?.trim()
            ? {
                employee: {
                    OR: [
                        {
                            name: {
                                contains: search.trim(),
                                mode: "insensitive",
                            },
                        },
                        {
                            email: {
                                contains: search.trim(),
                                mode: "insensitive",
                            },
                        },
                        {
                            employeeCode: {
                                contains: search.trim(),
                                mode: "insensitive",
                            },
                        },
                    ],
                },
            }
            : {}),
    };

    const [data, total] = await prisma.$transaction([
        prisma.employeeCareerHistory.findMany({
            where,
            orderBy: [
                { effectiveDate: "desc" },
                { createdAt: "desc" },
            ],
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
            include: {
                employee: {
                    select: {
                        id: true,
                        name: true,
                        employeeCode: true,
                        designation: true,
                    },
                },
                createdBy: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
                upgrade: {
                    select: {
                        status: true,
                    },
                },
            },
        }),

        prisma.employeeCareerHistory.count({
            where,
        }),
    ]);

    return {
        data,
        pagination: {
            total,
            page: safePage,
            limit: safeLimit,
            totalPages: Math.ceil(total / safeLimit),
        },
    };
};



// REVOKE APPROVED EMPLOYEE UPGRADE


export const revokeUpgradeApproval = async (
    input: RevokeApprovalInput,
) => {
    const {
        upgradeId,
        companyId,
        revokedById,
        reason,
    } = input;

    if (!upgradeId || !companyId || !revokedById) {
        throw new Error(
            "Upgrade, company and user are required",
        );
    }

    if (!reason?.trim()) {
        throw new Error(
            "Revocation reason is required",
        );
    }

    return prisma.$transaction(async (tx) => {
        // Verify active Company Admin
        const admin = await tx.user.findFirst({
            where: {
                id: revokedById,
                companyId,
                isActive: true,
                employmentStatus: EmploymentStatus.ACTIVE,
            },
            include: {
                role: true,
            },
        });

        if (!admin?.role || !isCompanyAdminRole(admin.role)) {
            throw new Error(
                "Only Company Admin can revoke an approved upgrade",
            );
        }

        // Verify PBAC permissions
        const adminWithPermissions =
            await tx.user.findUnique({
                where: {
                    id: revokedById,
                },
                include: {
                    role: {
                        include: {
                            permissions: {
                                include: {
                                    module: true,
                                },
                            },
                        },
                    },
                },
            });

        if (
            !adminWithPermissions ||
            !hasModulePermission(
                adminWithPermissions,
                MODULES.UPGRADE_APPROVALS,
                "view",
                companyId,
            ) ||
            !hasModulePermission(
                adminWithPermissions,
                MODULES.UPGRADE_APPROVALS,
                "edit",
                companyId,
            )
        ) {
            throw new Error(
                "You do not have permission to revoke upgrade approvals",
            );
        }

        // Atomically revoke only an approved, unapplied request
        const result = await tx.employeeUpgrade.updateMany({
            where: {
                id: upgradeId,
                companyId,
                status: EmployeeUpgradeStatus.APPROVED,
                appliedAt: null,
            },
            data: {
                status: EmployeeUpgradeStatus.REVOKED,
                revokedById,
                revokedAt: new Date(),
                revokeReason: reason.trim(),
            },
        });

        if (result.count !== 1) {
            throw new Error(
                "Only approved and unapplied upgrade requests can be revoked",
            );
        }

        return tx.employeeUpgrade.findUniqueOrThrow({
            where: {
                id: upgradeId,
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        name: true,
                        employeeCode: true,
                    },
                },
                revokedBy: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
                approvals: {
                    orderBy: {
                        sequence: "asc",
                    },
                },
            },
        });
    });
};

