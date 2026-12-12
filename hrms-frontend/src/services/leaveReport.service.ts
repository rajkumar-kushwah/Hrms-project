
import { api } from "@/api/axios";
import type {
    LeaveReportResponse,
    LeaveReportFilters,
} from "@/types/leaveReport.types";

type ApiResponse<T> = {
    success: boolean;
    message: string;
    data: T;
};

const getCompanyHeaders = (companyId?: string | null) =>
    companyId ? { "x-company-id": companyId } : {};

export const getLeaveReport = async (
    filters: LeaveReportFilters,
    companyId?: string | null,
): Promise<LeaveReportResponse> => {
    const response = await api.get<ApiResponse<LeaveReportResponse>>(
        "/leave-report",
        {
            params: filters,
            headers: getCompanyHeaders(companyId),
        },
    );

    return response.data.data;
};

export const exportLeaveReport = async (
    filters: Partial<LeaveReportFilters>,
    companyId?: string | null,
): Promise<Blob> => {
    const response = await api.get<Blob>("/leave-report/export", {
        params: filters,
        headers: getCompanyHeaders(companyId),
        responseType: "blob",
    });

    return response.data;
};
