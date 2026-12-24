import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";

import type {
    EmployeeOption,
    GratuityPaymentMethod,
    GratuityPreview,
    GratuityReviewBody,
    GratuityRule,
    GratuityRulePayload,
    GratuitySettlement,
    GratuitySettlementPayload,
} from "@/types/Gratuity.types";
import { getEmployees } from "./employee.service";

// Constants and response types

const BASE = "/gratuity";
const listParams = { limit: 100 };

interface ApiResponse<T> {
    success: boolean;
    message?: string;
    data: T;
}

interface PaginatedResponse<T> {
    success: boolean;
    data: T[];
    total: number;
    page: number;
    limit: number;
}

export interface GratuityPaymentPayload {
    paidAt: string;
    paymentMethod: GratuityPaymentMethod;
    paymentRef: string;
}

// Backend Decimal conversion

type Raw<T, K extends keyof T> = Omit<T, K> & {
    [P in K]: string | number;
};

type RawRule = Raw<GratuityRule, "minServiceYears" | "percent" | "ceilingAmount">;

type RawSettlement = Omit<
    Raw<GratuitySettlement, "wagesBase" | "grossAmount" | "payableAmount">,
    "rule"
> & {
    rule: Omit<GratuitySettlement["rule"], "minServiceYears"> & {
        minServiceYears: string | number;
    };
};

interface RawEmployee {
    id: string;
    name: string | null;
    employeeCode: string | null;
    joiningDate: string | null;
    basicSalary: string | number | null;
    dearnessAllowance: string | number | null;
    employmentType: string | null;
    isActive?: boolean;
}

const toRule = (rule: RawRule): GratuityRule => ({
    ...rule,
    minServiceYears: Number(rule.minServiceYears),
    percent: Number(rule.percent),
    ceilingAmount: Number(rule.ceilingAmount),
});

const toSettlement = (settlement: RawSettlement): GratuitySettlement => ({
    ...settlement,
    wagesBase: Number(settlement.wagesBase),
    grossAmount: Number(settlement.grossAmount),
    payableAmount: Number(settlement.payableAmount),
    rule: {
        ...settlement.rule,
        minServiceYears: Number(settlement.rule.minServiceYears),
    },
});

// API Service

export const gratuityService = {
    rules: {
        list: async (configurationId?: string): Promise<GratuityRule[]> => {
            const response = await api.get<PaginatedResponse<RawRule>>(`${BASE}/rules`, {
                params: {
                    ...listParams,
                    ...(configurationId ? { configurationId } : {}),
                    sortBy: "name",
                    sortOrder: "asc",
                },
            });

            return response.data.data.map(toRule);
        },

        create: async (payload: GratuityRulePayload): Promise<GratuityRule> => {
            const response = await api.post<ApiResponse<RawRule>>(`${BASE}/rules`, payload);

            return toRule(response.data.data);
        },

        update: async (
            id: string,
            payload: Partial<GratuityRulePayload>,
        ): Promise<GratuityRule> => {
            const response = await api.patch<ApiResponse<RawRule>>(`${BASE}/rules/${id}`, payload);

            return toRule(response.data.data);
        },

        setActive: async (id: string, isActive: boolean): Promise<GratuityRule> => {
            const response = await api.patch<ApiResponse<RawRule>>(`${BASE}/rules/${id}/status`, {
                isActive,
            });

            return toRule(response.data.data);
        },

        remove: async (id: string): Promise<void> => {
            await api.delete(`${BASE}/rules/${id}`);
        },
    },

    settlements: {
        list: async (): Promise<GratuitySettlement[]> => {
            const response = await api.get<PaginatedResponse<RawSettlement>>(
                `${BASE}/settlements`,
                { params: listParams },
            );

            return response.data.data.map(toSettlement);
        },

        create: async (payload: GratuitySettlementPayload): Promise<GratuitySettlement> => {
            const response = await api.post<ApiResponse<RawSettlement>>(
                `${BASE}/settlements`,
                payload,
            );

            return toSettlement(response.data.data);
        },

        update: async (
            id: string,
            payload: Partial<GratuitySettlementPayload>,
        ): Promise<GratuitySettlement> => {
            const response = await api.patch<ApiResponse<RawSettlement>>(
                `${BASE}/settlements/${id}`,
                payload,
            );

            return toSettlement(response.data.data);
        },

        preview: async (payload: GratuitySettlementPayload): Promise<GratuityPreview> => {
            const response = await api.post<ApiResponse<GratuityPreview>>(
                `${BASE}/settlements/preview`,
                payload,
            );

            return response.data.data;
        },

        submit: async (id: string): Promise<GratuitySettlement> => {
            const response = await api.patch<ApiResponse<RawSettlement>>(
                `${BASE}/settlements/${id}/submit`,
            );

            return toSettlement(response.data.data);
        },

        review: async (id: string, body: GratuityReviewBody): Promise<GratuitySettlement> => {
            const response = await api.patch<ApiResponse<RawSettlement>>(
                `${BASE}/settlements/${id}/review`,
                body,
            );

            return toSettlement(response.data.data);
        },

        pay: async (id: string, body: GratuityPaymentPayload): Promise<GratuitySettlement> => {
            const response = await api.patch<ApiResponse<RawSettlement>>(
                `${BASE}/settlements/${id}/pay`,
                body,
            );

            return toSettlement(response.data.data);
        },

        cancel: async (id: string, reason: string): Promise<GratuitySettlement> => {
            const response = await api.patch<ApiResponse<RawSettlement>>(
                `${BASE}/settlements/${id}/cancel`,
                { reason },
            );

            return toSettlement(response.data.data);
        },

        remove: async (id: string): Promise<void> => {
            await api.delete(`${BASE}/settlements/${id}`);
        },
    },

    employees: {
        list: async (): Promise<EmployeeOption[]> => {
            const response = await getEmployees();

            const employees = response.data.data as RawEmployee[];

            return employees
                .filter((employee) => employee.isActive !== false)
                .map((employee) => ({
                    id: employee.id,
                    name: employee.name ?? "Unnamed",
                    employeeCode: employee.employeeCode ?? "—",
                    joiningDate: employee.joiningDate,
                    basicSalary: Number(employee.basicSalary ?? 0),
                    dearnessAllowance: Number(employee.dearnessAllowance ?? 0),
                    employmentType: employee.employmentType,
                }));
        },
    },
};

// React Query

const KEYS = {
    all: ["gratuity"] as const,
    rules: ["gratuity", "rules"] as const,
    settlements: ["gratuity", "settlements"] as const,
    employees: ["gratuity", "employees"] as const,
};

const useRefresh = () => {
    const queryClient = useQueryClient();

    return () =>
        queryClient.invalidateQueries({
            queryKey: KEYS.all,
        });
};

// Queries

export const useGratuityRules = (
    configurationId: string | undefined,
    enabled = true,
) =>
    useQuery({
        queryKey: [...KEYS.rules, configurationId],
        queryFn: () => gratuityService.rules.list(configurationId),
        enabled: enabled && (configurationId === undefined || Boolean(configurationId)),

    });

export const useGratuitySettlements = (enabled = true) =>
    useQuery({
        queryKey: KEYS.settlements,
        queryFn: gratuityService.settlements.list,
        enabled,
    });

export const useGratuityEmployees = (enabled = true) =>
    useQuery({
        queryKey: KEYS.employees,
        queryFn: gratuityService.employees.list,
        enabled,
    });

export const useGratuityPreview = (payload: GratuitySettlementPayload | null) =>
    useQuery({
        queryKey: [...KEYS.all, "preview", payload],
        queryFn: () => {
            if (!payload) {
                throw new Error("Gratuity preview payload is required");
            }

            return gratuityService.settlements.preview(payload);
        },
        enabled: payload !== null,
        retry: false,
    });

// Mutations

export const useSaveGratuityRule = () => {
    const refresh = useRefresh();

    return useMutation({
        mutationFn: ({ id, payload }: { id?: string; payload: GratuityRulePayload }) =>
            id ? gratuityService.rules.update(id, payload) : gratuityService.rules.create(payload),
        onSuccess: refresh,
    });
};

export const useSetGratuityRuleActive = () => {
    const refresh = useRefresh();

    return useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            gratuityService.rules.setActive(id, isActive),
        onSuccess: refresh,
    });
};

export const useDeleteGratuityRule = () => {
    const refresh = useRefresh();

    return useMutation({
        mutationFn: gratuityService.rules.remove,
        onSuccess: refresh,
    });
};

export const useSaveGratuitySettlement = () => {
    const refresh = useRefresh();

    return useMutation({
        mutationFn: ({ id, payload }: { id?: string; payload: GratuitySettlementPayload }) =>
            id
                ? gratuityService.settlements.update(id, payload)
                : gratuityService.settlements.create(payload),
        onSuccess: refresh,
    });
};

// Settlement Workflow

export const useSettlementWorkflow = () => {
    const refresh = useRefresh();

    return {
        submit: useMutation({
            mutationFn: gratuityService.settlements.submit,
            onSuccess: refresh,
        }),

        review: useMutation({
            mutationFn: ({ id, body }: { id: string; body: GratuityReviewBody }) =>
                gratuityService.settlements.review(id, body),
            onSuccess: refresh,
        }),

        pay: useMutation({
            mutationFn: ({ id, body }: { id: string; body: GratuityPaymentPayload }) =>
                gratuityService.settlements.pay(id, body),
            onSuccess: refresh,
        }),

        cancel: useMutation({
            mutationFn: ({ id, reason }: { id: string; reason: string }) =>
                gratuityService.settlements.cancel(id, reason),
            onSuccess: refresh,
        }),

        remove: useMutation({
            mutationFn: gratuityService.settlements.remove,
            onSuccess: refresh,
        }),
    };
};
