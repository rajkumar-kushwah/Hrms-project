
import type { Request, Response } from "express";
import { z } from "zod";

import {
    getLeaveReportService,
    exportLeaveReportService,
} from "../services/leaveReport.service.js";

import {
    getCompanyId,
    isSuperAdminRole,
    isAdminRole,
} from "../utilis/roleUtils.js";

import {
    isDatabaseUnavailable,
    sendDatabaseUnavailable,
} from "../utilis/dbErrors.js";

import type { AuthenticatedUser } from "../types/user.types.js";
import { logger } from "../config/logger.js";

type AuthenticatedRequest = Request & {
    user?: AuthenticatedUser;
};

const querySchema = z.object({
    startDate: z.string().date().optional(),
    endDate: z.string().date().optional(),
    search: z.string().trim().optional(),
    status: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});


const getReportFilters = (filters: z.infer<typeof querySchema>) => {
    const startDate = filters.startDate
        ? new Date(`${filters.startDate}T00:00:00.000`)
        : undefined;

    const endDate = filters.endDate
        ? new Date(`${filters.endDate}T23:59:59.999`)
        : undefined;

    return {
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
        ...(filters.search ? { search: filters.search } : {}),
        ...(filters.status && filters.status !== "all"
            ? { status: filters.status }
            : {}),
    };
};


const getAuthorizedCompanyId = (
    req: Request,
    res: Response,
    user: AuthenticatedUser
): string | null => {
    if (!isAdminRole(user)) {
        res.status(403).json({
            success: false,
            message: "Not authorized.",
        });
        return null;
    }

    const companyId = getCompanyId(req);

    if (!companyId) {
        res.status(400).json({
            success: false,
            message: isSuperAdminRole(user)
                ? "Please select a company."
                : "Company not found in session.",
        });
        return null;
    }

    return companyId;
};

const validateDateRange = (
    startDate: Date | undefined,
    endDate: Date | undefined,
    res: Response
): boolean => {
    if (startDate && endDate && startDate > endDate) {
        res.status(400).json({
            success: false,
            message: "Start date cannot be after end date.",
        });
        return false;
    }

    return true;
};

export const getLeaveReport = async (
    req: Request,
    res: Response
) => {
    try {
        const user = (req as AuthenticatedRequest).user;

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized.",
            });
        }

        const parsed = querySchema.safeParse(req.query);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid report filters.",
                errors: parsed.error.flatten(),
            });
        }

        const companyId = getAuthorizedCompanyId(req, res, user);

        if (!companyId) return;

        const filters = getReportFilters(parsed.data);

        if (!validateDateRange(filters.startDate, filters.endDate, res)) {
            return;
        }

        const result = await getLeaveReportService({
            companyId,
            ...filters,
            page: parsed.data.page,
            limit: parsed.data.limit,
        });

        return res.status(200).json({
            success: true,
            message: "Leave report fetched successfully.",
            data: result,
        });
    } catch (error: unknown) {
        if (isDatabaseUnavailable(error)) {
            return sendDatabaseUnavailable(res);
        }

        logger.error({ err: error }, "Leave report failed");

        return res.status(500).json({
            success: false,
            message: "Failed to fetch leave report.",
        });
    }
};

export const exportLeaveReport = async (
    req: Request,
    res: Response
) => {
    try {
        const user = (req as AuthenticatedRequest).user;

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized.",
            });
        }

        const parsed = querySchema.safeParse(req.query);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid report filters.",
                errors: parsed.error.flatten(),
            });
        }

        const companyId = getAuthorizedCompanyId(req, res, user);

        if (!companyId) return;

        const filters = getReportFilters(parsed.data);

        if (!validateDateRange(filters.startDate, filters.endDate, res)) {
            return;
        }

        const buffer = await exportLeaveReportService({
            companyId,
            ...filters,
        });

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        res.setHeader(
            "Content-Disposition",
            'attachment; filename="leave-report.xlsx"'
        );

        return res.status(200).send(buffer);
    } catch (error: unknown) {
        if (isDatabaseUnavailable(error)) {
            return sendDatabaseUnavailable(res);
        }

        logger.error({ err: error }, "Leave report export failed");

        return res.status(500).json({
            success: false,
            message: "Failed to export leave report.",
        });
    }
};
