
import { prisma } from "../config/db.js";

type PayrollPeriod = {
    month: number;
    year: number;
};

const validatePeriod = ({ month, year }: PayrollPeriod): void => {
    if (!Number.isInteger(month) || month < 1 || month > 12) {
        throw new Error("Month must be between 1 and 12");
    }

    if (!Number.isInteger(year) || year < 2000 || year > 9999) {
        throw new Error("Invalid payroll year");
    }
};

const validateCompanyId = (companyId: string): void => {
    if (!companyId?.trim()) {
        throw new Error("Company context is required");
    }
};

const validateUserIds = (userIds: string[]): string[] => {
    if (
        !Array.isArray(userIds) ||
        userIds.length === 0 ||
        userIds.some(
            (id) => typeof id !== "string" || !id.trim()
        )
    ) {
        throw new Error("Valid employee IDs are required");
    }

    const ids = userIds.map((id) => id.trim());

    if (new Set(ids).size !== ids.length) {
        throw new Error("Duplicate employee IDs are not allowed");
    }

    return ids;
};

const getCompanyPayrollWhere = (
    userId: string,
    companyId: string,
    month: number,
    year: number
) => ({
    userId,
    month,
    year,
    user: {
        is: {
            companyId,
        },
    },
});

// Prevent recalculation of Confirmed / Paid payroll.
export const getLockedPayrollIfExists = async (
    userId: string,
    companyId: string,
    month: number,
    year: number
) => {
    validatePeriod({ month, year });
    validateCompanyId(companyId);

    return prisma.payroll.findFirst({
        where: {
            ...getCompanyPayrollWhere(
                userId,
                companyId,
                month,
                year
            ),
            status: {
                not: "DRAFT",
            },
        },
    });
};

// Draft -> Confirmed
export const confirmPayroll = async (
    userIds: string[],
    companyId: string,
    month: number,
    year: number
) => {
    validatePeriod({ month, year });
    validateCompanyId(companyId);

    const ids = validateUserIds(userIds);

    const results = await Promise.all(
        ids.map(async (userId) => {
            try {
                const result = await prisma.payroll.updateMany({
                    where: {
                        ...getCompanyPayrollWhere(
                            userId,
                            companyId,
                            month,
                            year
                        ),
                        status: "DRAFT",
                    },
                    data: {
                        status: "CONFIRMED",
                        confirmedAt: new Date(),
                    },
                });

                return {
                    userId,
                    success: result.count === 1,
                    reason:
                        result.count === 0
                            ? "Payroll not found or is not in Draft status"
                            : undefined,
                };
            } catch (error: unknown) {
                return {
                    userId,
                    success: false,
                    reason:
                        error instanceof Error
                            ? error.message
                            : "Unable to confirm payroll",
                };
            }
        })
    );

    const failed = results
        .filter((result) => !result.success)
        .map(({ userId, reason }) => ({
            userId,
            reason: reason ?? "Unable to confirm payroll",
        }));

    return {
        confirmedCount: results.length - failed.length,
        failed,
    };
};

// Confirmed -> Paid
export const markPayrollAsPaid = async (
    userIds: string[],
    companyId: string,
    month: number,
    year: number,
    paymentRef?: string
) => {
    validatePeriod({ month, year });
    validateCompanyId(companyId);

    const ids = validateUserIds(userIds);
    const normalizedPaymentRef = paymentRef?.trim();

    if (normalizedPaymentRef && normalizedPaymentRef.length > 100) {
        throw new Error("Payment reference cannot exceed 100 characters");
    }

    const results = await Promise.all(
        ids.map(async (userId) => {
            try {
                const result = await prisma.payroll.updateMany({
                    where: {
                        ...getCompanyPayrollWhere(
                            userId,
                            companyId,
                            month,
                            year
                        ),
                        status: "CONFIRMED",
                    },
                    data: {
                        status: "PAID",
                        paidAt: new Date(),
                        ...(normalizedPaymentRef
                            ? { paymentRef: normalizedPaymentRef }
                            : {}),
                    },
                });

                return {
                    userId,
                    success: result.count === 1,
                    reason:
                        result.count === 0
                            ? "Payroll not found or is not Confirmed"
                            : undefined,
                };
            } catch (error: unknown) {
                return {
                    userId,
                    success: false,
                    reason:
                        error instanceof Error
                            ? error.message
                            : "Unable to mark payroll as paid",
                };
            }
        })
    );

    const failed = results
        .filter((result) => !result.success)
        .map(({ userId, reason }) => ({
            userId,
            reason: reason ?? "Unable to mark payroll as paid",
        }));

    return {
        paidCount: results.length - failed.length,
        failed,
    };
};

// Confirmed -> Draft
// Paid payroll cannot be reverted.
export const revertPayrollToDraft = async (
    userId: string,
    companyId: string,
    month: number,
    year: number
) => {
    validatePeriod({ month, year });
    validateCompanyId(companyId);

    if (!userId?.trim()) {
        throw new Error("Valid employee ID is required");
    }

    const where = getCompanyPayrollWhere(
        userId,
        companyId,
        month,
        year
    );

    const result = await prisma.payroll.updateMany({
        where: {
            ...where,
            status: "CONFIRMED",
        },
        data: {
            status: "DRAFT",
            confirmedAt: null,
        },
    });

    if (result.count === 0) {
        const existing = await prisma.payroll.findFirst({
            where,
            select: {
                status: true,
            },
        });

        if (!existing) {
            throw new Error("Payroll record not found");
        }

        if (existing.status === "PAID") {
            throw new Error("Cannot revert a Paid payroll to Draft");
        }

        throw new Error("Only Confirmed payroll can be reverted");
    }

    return prisma.payroll.findUnique({
        where: {
            userId_month_year: {
                userId,
                month,
                year,
            },
        },
    });
};
