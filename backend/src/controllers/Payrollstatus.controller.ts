
import type { Request, Response } from "express";
import * as PayrollStatusService from "../services/Payrollstatus.service.js";
import {
    getCompanyId,
    isAdminRole,
} from "../utilis/roleUtils.js";
import { prisma } from "../config/db.js";
import { logger } from "../config/logger.js";

const getErrorMessage = (error: unknown): string =>
    error instanceof Error
        ? error.message
        : "An unexpected error occurred";

const getPayrollContext = (req: Request) => {
    if (!isAdminRole(req.user)) {
        return {
            error: "Not authorized to manage payroll",
            companyId: null,
        };
    }

    const companyId = getCompanyId(req);

    if (!companyId) {
        return {
            error: "Please select a company context",
            companyId: null,
        };
    }

    return { error: null, companyId };
};

const getPayrollPeriod = (body: Request["body"]) => {
    const month = body?.month === undefined
        ? new Date().getMonth() + 1
        : Number(body.month);

    const year = body?.year === undefined
        ? new Date().getFullYear()
        : Number(body.year);

    if (
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12 ||
        !Number.isInteger(year) ||
        year < 2000 ||
        year > 9999
    ) {
        return null;
    }

    return { month, year };
};

const validateUserIds = (userIds: unknown): userIds is string[] =>
    Array.isArray(userIds) &&
    userIds.length > 0 &&
    userIds.every(
        (id): id is string =>
            typeof id === "string" && id.trim().length > 0
    ) &&
    new Set(userIds).size === userIds.length;

const verifyCompanyEmployees = async (
    userIds: string[],
    companyId: string
): Promise<boolean> => {
    const employees = await prisma.user.findMany({
        where: {
            id: { in: userIds },
            companyId,
        },
        select: { id: true },
    });

    return employees.length === userIds.length;
};

// POST /api/payroll/confirm
export const confirmPayrollHandler = async (
    req: Request,
    res: Response
) => {
    try {
        const context = getPayrollContext(req);

        if (context.error || !context.companyId) {
            return res.status(403).json({
                success: false,
                message: context.error,
            });
        }

        const userIds: unknown = req.body?.userIds;

        if (!validateUserIds(userIds)) {
            return res.status(400).json({
                success: false,
                message: "Valid unique userIds are required",
            });
        }

        const period = getPayrollPeriod(req.body);

        if (!period) {
            return res.status(400).json({
                success: false,
                message: "Invalid month or year",
            });
        }

        const belongsToCompany = await verifyCompanyEmployees(
            userIds,
            context.companyId
        );

        if (!belongsToCompany) {
            return res.status(404).json({
                success: false,
                message: "One or more employees were not found in this company",
            });
        }

        const data = await PayrollStatusService.confirmPayroll(
            userIds,
            context.companyId,
            period.month,
            period.year
        );

        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error: unknown) {
        logger.error(
            { err: getErrorMessage(error) },
            "Confirm payroll failed"
        );

        return res.status(500).json({
            success: false,
            message: getErrorMessage(error),
        });
    }
};

// POST /api/payroll/mark-paid
export const markPaidHandler = async (
    req: Request,
    res: Response
) => {
    try {
        const context = getPayrollContext(req);

        if (context.error || !context.companyId) {
            return res.status(403).json({
                success: false,
                message: context.error,
            });
        }

        const userIds: unknown = req.body?.userIds;

        if (!validateUserIds(userIds)) {
            return res.status(400).json({
                success: false,
                message: "Valid unique userIds are required",
            });
        }

        const period = getPayrollPeriod(req.body);

        if (!period) {
            return res.status(400).json({
                success: false,
                message: "Invalid month or year",
            });
        }

        const paymentRef = req.body?.paymentRef;

        if (
            paymentRef !== undefined &&
            (
                typeof paymentRef !== "string" ||
                paymentRef.trim().length > 100
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid payment reference",
            });
        }

        const belongsToCompany = await verifyCompanyEmployees(
            userIds,
            context.companyId
        );

        if (!belongsToCompany) {
            return res.status(404).json({
                success: false,
                message: "One or more employees were not found in this company",
            });
        }

        const data = await PayrollStatusService.markPayrollAsPaid(
            userIds,
            context.companyId,
            period.month,
            period.year,
            paymentRef?.trim() || undefined
        );
        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error: unknown) {
        logger.error(
            { err: getErrorMessage(error) },
            "Mark payroll as paid failed"
        );

        return res.status(500).json({
            success: false,
            message: getErrorMessage(error),
        });
    }
};

// POST /api/payroll/employee/:userId/revert-to-draft
export const revertToDraftHandler = async (
    req: Request,
    res: Response
) => {
    try {
        const context = getPayrollContext(req);

        if (context.error || !context.companyId) {
            return res.status(403).json({
                success: false,
                message: context.error,
            });
        }

        const userId = req.params.userId;

        if (typeof userId !== "string" || !userId.trim()) {
            return res.status(400).json({
                success: false,
                message: "Valid employee ID is required",
            });
        }

        const period = getPayrollPeriod(req.body);

        if (!period) {
            return res.status(400).json({
                success: false,
                message: "Invalid month or year",
            });
        }

        const belongsToCompany = await verifyCompanyEmployees(
            [userId],
            context.companyId
        );

        if (!belongsToCompany) {
            return res.status(404).json({
                success: false,
                message: "Employee not found in this company",
            });
        }

        const data = await PayrollStatusService.revertPayrollToDraft(
            userId,
            context.companyId,
            period.month,
            period.year
        );

        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error: unknown) {
        logger.error(
            { err: getErrorMessage(error) },
            "Revert payroll failed"
        );

        return res.status(400).json({
            success: false,
            message: getErrorMessage(error),
        });
    }
};
