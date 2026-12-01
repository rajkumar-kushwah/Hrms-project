
import { api } from "../api/axios";

import type {
    EmployeeUpgradeStatus,
} from "@/types/employeeUpgrade.types";

const BASE_URL = "/employee-upgrades";


// GET UPGRADE REQUESTS


export const getUpgradeRequests = (
    status?: EmployeeUpgradeStatus,
    approvalView?: "PENDING" | "COMPLETED",
) =>
    api.get(BASE_URL, {
        params: {
            ...(status ? { status } : {}),
            ...(approvalView ? { approvalView } : {}),
        },
    });


// GET PENDING APPROVALS


export const getPendingUpgradeApprovals = () =>
    getUpgradeRequests(undefined, "PENDING");


// CREATE UPGRADE REQUEST


export const createUpgradeRequest = (
    data: Record<string, unknown>,
) =>
    api.post(BASE_URL, data);


// GET REQUEST BY ID


export const getUpgradeRequestById = (id: string) =>
    api.get(`${BASE_URL}/${id}`);


// APPROVE / REJECT / SEND BACK


export const actOnUpgradeRequest = (
    id: string,
    data: {
        action: "APPROVE" | "REJECT" | "SEND_BACK";
        comments?: string;
    },
) =>
    api.post(`${BASE_URL}/${id}/action`, data);


// RESUBMIT SENT-BACK REQUEST


export const resubmitUpgradeRequest = (
    id: string,
    data: Record<string, unknown>,
) =>
    api.put(`${BASE_URL}/${id}/resubmit`, data);


// EMPLOYEE UPGRADE HISTORY


export const getEmployeeUpgradeHistory = (
    params?: {
        page?: number;
        limit?: number;
        search?: string;
        employeeId?: string;
        changeType?: string;
    },
) =>
    api.get(`${BASE_URL}/history`, {
        params,
    });


// REVOKE APPROVED REQUEST


export const revokeUpgradeApproval = (
    id: string,
    reason: string,
) =>
    api.post(`${BASE_URL}/${id}/revoke`, {
        reason,
    });


export const createCorrectionRequest = (
    originalUpgradeId: string,
    data: {
        proposedData: {
            designation?: string | null;
            categoryId?: string | null;
            grossSalary?: number | null;
        };
        effectiveDate: string;
        reason: string;
        remarks?: string | null;
    },
) =>
    api.post(
        `${BASE_URL}/${originalUpgradeId}/correction`,
        data,
    );