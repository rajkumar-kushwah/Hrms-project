
import type { Request, Response } from "express";

import * as EmployeeUpgradeService from "../services/employeeUpgrade.service.js";

import {
    getCompanyId,
    getModuleDataScope,
    hasModulePermission,
    isSuperAdminRole,
} from "../utilis/roleUtils.js";

import { MODULES } from "../utilis/moduleUtils.js";

import {
    EmployeeUpgradeStatus,
    EmployeeUpgradeType,
} from "@prisma/client";

import type { ApprovalAction } from "../services/employeeUpgrade.service.js";


// HELPERS


const getParamId = (
    value: string | string[] | undefined,
): string | null => {
    if (typeof value !== "string" || !value.trim()) {
        return null;
    }

    return value.trim();
};

const getStringQuery = (value: unknown): string | undefined =>
    typeof value === "string" && value.trim()
        ? value.trim()
        : undefined;

const isApprovalAction = (
    value: unknown,
): value is ApprovalAction =>
    value === "APPROVE" ||
    value === "REJECT" ||
    value === "SEND_BACK";

const getPagination = (req: Request) => {
    const pageValue = getStringQuery(req.query.page);
    const limitValue = getStringQuery(req.query.limit);

    const page = pageValue ? Number(pageValue) : 1;
    const limit = limitValue ? Number(limitValue) : 10;

    if (
        !Number.isInteger(page) ||
        !Number.isInteger(limit) ||
        page < 1 ||
        limit < 1 ||
        limit > 100
    ) {
        return null;
    }

    return { page, limit };
};

// Super Admin is not allowed in Employee Upgrade.
// Company users always use their authenticated session company.
const isUpgradeAccessAllowed = (req: Request): boolean =>
    Boolean(req.user?.id) && !isSuperAdminRole(req.user);

const getSelectedCompany = (req: Request): string | null => {
    if (!isUpgradeAccessAllowed(req)) {
        return null;
    }

    const companyId = getCompanyId(req);

    return typeof companyId === "string" && companyId.trim()
        ? companyId.trim()
        : null;
};

const companyError = () => "Company not found.";

const denySuperAdminAccess = (res: Response) =>
    res.status(403).json({
        success: false,
        message: "Super Admin cannot access Employee Upgrade.",
    });

const denyPermission = (
    res: Response,
    message = "You do not have permission to perform this action.",
) =>
    res.status(403).json({
        success: false,
        message,
    });


// CREATE REQUEST


export const createUpgradeRequest = async (
    req: Request,
    res: Response,
) => {
    try {
        const requestedById = req.user?.id;

        if (!requestedById) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (
            !hasModulePermission(
                req.user,
                MODULES.UPGRADE_DASHBOARD,
                "create",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                "You do not have permission to create upgrade requests.",
            );
        }

        const {
            employeeId,
            upgradeType,
            proposedData,
            effectiveDate,
            reason,
            remarks,
        } = req.body;

        if (
            typeof employeeId !== "string" ||
            !employeeId.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid employee ID is required.",
            });
        }

        if (
            typeof upgradeType !== "string" ||
            !Object.values(EmployeeUpgradeType).includes(
                upgradeType as EmployeeUpgradeType,
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid employee upgrade type.",
            });
        }

        if (
            !proposedData ||
            typeof proposedData !== "object" ||
            Array.isArray(proposedData)
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid proposed employee details are required.",
            });
        }

        if (
            typeof effectiveDate !== "string" ||
            Number.isNaN(Date.parse(effectiveDate))
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid effective date is required.",
            });
        }

        if (
            typeof reason !== "string" ||
            !reason.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Upgrade reason is required.",
            });
        }

        if (
            remarks !== undefined &&
            remarks !== null &&
            typeof remarks !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Remarks must be a string.",
            });
        }

        const upgrade =
            await EmployeeUpgradeService.createUpgradeRequest({
                companyId,
                employeeId: employeeId.trim(),
                requestedById,
                upgradeType: upgradeType as EmployeeUpgradeType,
                proposedData,
                effectiveDate: new Date(effectiveDate),
                reason: reason.trim(),
                remarks:
                    typeof remarks === "string"
                        ? remarks.trim() || null
                        : null,
            });

        if (upgradeType === EmployeeUpgradeType.CORRECTION) {
            return res.status(400).json({
                success: false,
                message: "Use the correction request endpoint for corrections.",
            });
        }
        return res.status(201).json({
            success: true,
            message: "Employee upgrade request created successfully.",
            data: upgrade,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to create employee upgrade request";

        const lower = message.toLowerCase();

        const statusCode =
            lower.includes("not found") ? 404 :
                lower.includes("cannot") ||
                    lower.includes("not belong") ? 403 :
                    400;

        return res.status(statusCode).json({
            success: false,
            message,
        });
    }
};


// GET REQUESTS / APPROVAL VIEWS


export const getUpgradeRequests = async (
    req: Request,
    res: Response,
) => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        const approvalViewValue = getStringQuery(
            req.query.approvalView,
        );

        if (
            approvalViewValue &&
            approvalViewValue !== "PENDING" &&
            approvalViewValue !== "COMPLETED"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid approval view.",
            });
        }

        const approvalView =
            approvalViewValue === "PENDING" ||
                approvalViewValue === "COMPLETED"
                ? approvalViewValue
                : undefined;

        // Approval list uses upgrade_approvals permission.
        // Dashboard list uses upgrade_dashboard permission.
        const moduleName = approvalView
            ? MODULES.UPGRADE_APPROVALS
            : MODULES.UPGRADE_DASHBOARD;

        if (
            !hasModulePermission(
                req.user,
                moduleName,
                "view",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                approvalView
                    ? "You do not have permission to view upgrade approvals."
                    : "You do not have permission to view employee upgrades.",
            );
        }

        const statusValue = getStringQuery(req.query.status);
        const employeeId = getStringQuery(req.query.employeeId);
        const search = getStringQuery(req.query.search);

        if (
            statusValue &&
            !Object.values(EmployeeUpgradeStatus).includes(
                statusValue as EmployeeUpgradeStatus,
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid upgrade status.",
            });
        }

        const pagination = getPagination(req);

        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters.",
            });
        }

        // Apply dashboard data scope only to dashboard listing.
        // Approval listing is restricted by approverId in the service.
        const scope = approvalView
            ? undefined
            : getModuleDataScope(
                req.user,
                MODULES.UPGRADE_DASHBOARD,
                companyId,
            );

        const status =
            approvalView === "PENDING"
                ? EmployeeUpgradeStatus.PENDING
                : statusValue
                    ? statusValue as EmployeeUpgradeStatus
                    : undefined;

        const filters: EmployeeUpgradeService.UpgradeListFilters = {
            ...pagination,

            ...(status ? { status } : {}),
            ...(search ? { search } : {}),

            ...(scope === "OWN"
                ? { scopeUserId: userId }
                : {}),

            ...(scope !== "OWN" && !approvalView && employeeId
                ? { employeeId }
                : {}),

            ...(approvalView
                ? {
                    approvalView,
                    approverId: userId,
                }
                : {}),
        };

        const result =
            await EmployeeUpgradeService.getUpgradeRequests(
                companyId,
                filters,
            );

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to fetch employee upgrade requests";

        return res.status(500).json({
            success: false,
            message,
        });
    }
};


// GET REQUEST BY ID


export const getUpgradeRequestById = async (
    req: Request,
    res: Response,
) => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);
        const id = getParamId(req.params.id);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Upgrade request ID is required.",
            });
        }

        const canViewDashboard = hasModulePermission(
            req.user,
            MODULES.UPGRADE_DASHBOARD,
            "view",
            companyId,
        );

        const canViewApprovals = hasModulePermission(
            req.user,
            MODULES.UPGRADE_APPROVALS,
            "view",
            companyId,
        );

        if (!canViewDashboard && !canViewApprovals) {
            return denyPermission(
                res,
                "You do not have permission to view this upgrade request.",
            );
        }

        // Apply OWN scope only when accessing through dashboard permission.
        const scope = canViewDashboard
            ? getModuleDataScope(
                req.user,
                MODULES.UPGRADE_DASHBOARD,
                companyId,
            )
            : undefined;

        const upgrade =
            await EmployeeUpgradeService.getUpgradeRequestById(
                id,
                companyId,
                userId,
                scope === "OWN",
                !canViewDashboard && canViewApprovals,
            );

        return res.status(200).json({
            success: true,
            data: upgrade,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to fetch employee upgrade request";

        const lower = message.toLowerCase();

        const statusCode =
            lower.includes("not found") ? 404 :
                lower.includes("permission") ||
                    lower.includes("not authorized") ? 403 :
                    500;

        return res.status(statusCode).json({
            success: false,
            message,
        });
    }
};


// RESUBMIT SENT-BACK REQUEST


export const resubmitUpgradeRequest = async (
    req: Request,
    res: Response,
) => {
    try {
        const requestedById = req.user?.id;

        if (!requestedById) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);
        const id = getParamId(req.params.id);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Upgrade request ID is required.",
            });
        }

        if (
            !hasModulePermission(
                req.user,
                MODULES.UPGRADE_DASHBOARD,
                "edit",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                "You do not have permission to resubmit upgrade requests.",
            );
        }

        const {
            proposedData,
            effectiveDate,
            reason,
            remarks,
        } = req.body;

        if (
            !proposedData ||
            typeof proposedData !== "object" ||
            Array.isArray(proposedData)
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid proposed employee details are required.",
            });
        }

        if (
            typeof effectiveDate !== "string" ||
            Number.isNaN(Date.parse(effectiveDate))
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid effective date is required.",
            });
        }

        if (
            typeof reason !== "string" ||
            !reason.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Upgrade reason is required.",
            });
        }

        if (
            remarks !== undefined &&
            remarks !== null &&
            typeof remarks !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Remarks must be a string.",
            });
        }

        const upgrade =
            await EmployeeUpgradeService.resubmitUpgradeRequest({
                upgradeId: id,
                companyId,
                requestedById,
                proposedData,
                effectiveDate: new Date(effectiveDate),
                reason: reason.trim(),
                remarks:
                    typeof remarks === "string"
                        ? remarks.trim() || null
                        : null,
            });

        return res.status(200).json({
            success: true,
            message: "Upgrade request resubmitted successfully.",
            data: upgrade,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to resubmit upgrade request";

        const lower = message.toLowerCase();

        const statusCode =
            lower.includes("not found") ? 404 :
                lower.includes("not authorized") ||
                    lower.includes("cannot") ||
                    lower.includes("permission") ? 403 :
                    400;

        return res.status(statusCode).json({
            success: false,
            message,
        });
    }
};


// APPROVE / REJECT / SEND BACK


export const actOnUpgradeRequest = async (
    req: Request,
    res: Response,
) => {
    try {
        const approverId = req.user?.id;

        if (!approverId) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);
        const id = getParamId(req.params.id);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Upgrade request ID is required.",
            });
        }

        if (
            !hasModulePermission(
                req.user,
                MODULES.UPGRADE_APPROVALS,
                "edit",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                "You do not have permission to process upgrade approvals.",
            );
        }

        const { action: actionValue, comments } = req.body;

        if (!isApprovalAction(actionValue)) {
            return res.status(400).json({
                success: false,
                message: "Invalid approval action.",
            });
        }

        if (
            comments !== undefined &&
            comments !== null &&
            typeof comments !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Comments must be a string.",
            });
        }

        if (
            (actionValue === "REJECT" ||
                actionValue === "SEND_BACK") &&
            (
                typeof comments !== "string" ||
                !comments.trim()
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Comments are required for this action.",
            });
        }

        const upgrade =
            await EmployeeUpgradeService.actOnUpgradeRequest({
                upgradeId: id,
                companyId,
                approverId,
                action: actionValue,
                comments:
                    typeof comments === "string"
                        ? comments.trim() || null
                        : null,
            });

        return res.status(200).json({
            success: true,
            message:
                actionValue === "APPROVE"
                    ? "Upgrade approval processed successfully."
                    : actionValue === "REJECT"
                        ? "Upgrade request rejected successfully."
                        : "Upgrade request sent back successfully.",
            data: upgrade,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to process upgrade approval";

        const lower = message.toLowerCase();

        const statusCode =
            lower.includes("not found") ? 404 :
                lower.includes("not assigned") ||
                    lower.includes("cannot approve") ||
                    lower.includes("permission") ||
                    lower.includes("not authorized") ? 403 :
                    400;

        return res.status(statusCode).json({
            success: false,
            message,
        });
    }
};


// EMPLOYEE UPGRADE HISTORY


export const getEmployeeUpgradeHistory = async (
    req: Request,
    res: Response,
) => {
    try {
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (
            !hasModulePermission(
                req.user,
                MODULES.UPGRADE_DASHBOARD,
                "view",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                "You do not have permission to view employee upgrade history.",
            );
        }

        const scope = getModuleDataScope(
            req.user,
            MODULES.UPGRADE_DASHBOARD,
            companyId,
        );

        const pagination = getPagination(req);

        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters.",
            });
        }

        const search = getStringQuery(req.query.search);
        const changeType = getStringQuery(req.query.changeType);
        const requestedEmployeeId = getStringQuery(
            req.query.employeeId,
        );

        if (
            changeType &&
            !Object.values(EmployeeUpgradeType).includes(
                changeType as EmployeeUpgradeType,
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid upgrade type.",
            });
        }

        // OWN: user can only see their own employee history.
        // COMPANY / ALL: can see company history, subject to PBAC permission.
        const employeeId =
            scope === "OWN"
                ? userId
                : requestedEmployeeId;

        const result =
            await EmployeeUpgradeService.getEmployeeUpgradeHistory(
                companyId,
                {
                    ...pagination,
                    ...(employeeId ? { employeeId } : {}),
                    ...(search ? { search } : {}),
                    ...(changeType
                        ? {
                            changeType:
                                changeType as EmployeeUpgradeType,
                        }
                        : {}),
                },
            );

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to fetch employee upgrade history";

        return res.status(500).json({
            success: false,
            message,
        });
    }
};


// CREATE CORRECTION REQUEST

export const createCorrectionRequest = async (
    req: Request,
    res: Response,
) => {
    try {
        const requestedById = req.user?.id;

        if (!requestedById) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);
        const originalUpgradeId = getParamId(req.params.id);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (!originalUpgradeId) {
            return res.status(400).json({
                success: false,
                message: "Original upgrade ID is required.",
            });
        }

        if (
            !hasModulePermission(
                req.user,
                MODULES.UPGRADE_DASHBOARD,
                "create",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                "You do not have permission to create correction requests.",
            );
        }

        const {
            proposedData,
            effectiveDate,
            reason,
            remarks,
        } = req.body;

        if (
            !proposedData ||
            typeof proposedData !== "object" ||
            Array.isArray(proposedData)
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid proposed employee details are required.",
            });
        }

        if (
            typeof effectiveDate !== "string" ||
            Number.isNaN(Date.parse(effectiveDate))
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid effective date is required.",
            });
        }

        if (
            typeof reason !== "string" ||
            !reason.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Correction reason is required.",
            });
        }

        if (
            remarks !== undefined &&
            remarks !== null &&
            typeof remarks !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Remarks must be a string.",
            });
        }

        const correction =
            await EmployeeUpgradeService.createCorrectionRequest({
                originalUpgradeId,
                companyId,
                requestedById,
                proposedData,
                effectiveDate: new Date(effectiveDate),
                reason: reason.trim(),
                remarks:
                    typeof remarks === "string"
                        ? remarks.trim() || null
                        : null,
            });

        return res.status(201).json({
            success: true,
            message: "Correction request created successfully.",
            data: correction,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to create correction request";

        const lower = message.toLowerCase();

        const statusCode =
            lower.includes("not found") ? 404 :
                lower.includes("cannot") ||
                    lower.includes("not belong") ||
                    lower.includes("not authorized") ||
                    lower.includes("permission") ? 403 :
                    400;

        return res.status(statusCode).json({
            success: false,
            message,
        });
    }
};

// REVOKE APPROVAL


export const revokeUpgradeApproval = async (
    req: Request,
    res: Response,
) => {
    try {
        const revokedById = req.user?.id;

        if (!revokedById) {
            return res.status(401).json({
                success: false,
                message: "User authentication is required.",
            });
        }

        if (isSuperAdminRole(req.user)) {
            return denySuperAdminAccess(res);
        }

        const companyId = getSelectedCompany(req);
        const id = getParamId(req.params.id);

        if (!companyId) {
            return res.status(400).json({
                success: false,
                message: companyError(),
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Upgrade request ID is required.",
            });
        }

        if (
            !hasModulePermission(
                req.user,
                MODULES.UPGRADE_APPROVALS,
                "edit",
                companyId,
            )
        ) {
            return denyPermission(
                res,
                "You do not have permission to revoke upgrade approvals.",
            );
        }

        const { reason } = req.body;

        if (typeof reason !== "string" || !reason.trim()) {
            return res.status(400).json({
                success: false,
                message: "Revocation reason is required.",
            });
        }

        const upgrade =
            await EmployeeUpgradeService.revokeUpgradeApproval({
                upgradeId: id,
                companyId,
                revokedById,
                reason: reason.trim(),
            });

        return res.status(200).json({
            success: true,
            message: "Upgrade approval revoked successfully.",
            data: upgrade,
        });
    } catch (error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : "Failed to revoke upgrade approval";

        const lower = message.toLowerCase();

        const statusCode =
            lower.includes("not found") ? 404 :
                lower.includes("permission") ||
                    lower.includes("not authorized") ||
                    lower.includes("company admin") ? 403 :
                    400;

        return res.status(statusCode).json({
            success: false,
            message,
        });
    }
};
