
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/axios";

import type {
    FnfSettlement,
    FnfLine,
    FnfGratuityLink,
    FnfCreatePayload,
    FnfExitPayload,
    FnfLinePayload,
    FnfReviewBody,
    FnfPayBody,
    FnfResult,
} from "@/types/Fnf.types";

// ---------- API Types ----------

interface ApiResponse<T> {
    success: boolean;
    message?: string;
    data: T;
    warnings?: string[];
}

interface ApiListResponse<T> {
    success: boolean;
    data: T[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

type Money =
    | "totalEarnings"
    | "totalDeductions"
    | "wagesNet"
    | "gratuityAmount"
    | "netPayable";

type RawLine = Omit<FnfLine, "days" | "amount"> & {
    days: string | number | null;
    amount: string | number;
};

type RawGratuity = Omit<FnfGratuityLink, "payableAmount"> & {
    payableAmount: string | number;
};

type RawFnf = Omit<FnfSettlement, Money | "lines" | "gratuity"> & {
    [K in Money]: string | number;
} & {
    lines?: RawLine[];
    gratuity?: RawGratuity | null;
};

// ---------- Helpers ----------

const BASE = "/fnf";
const QUERY_KEY = ["fnf"];

const toNumber = (value: string | number | null): number | null =>
    value === null ? null : Number(value);

const toLine = (line: RawLine): FnfLine => ({
    ...line,
    days: toNumber(line.days),
    amount: Number(line.amount),
});

const toGratuity = (
    gratuity?: RawGratuity | null,
): FnfGratuityLink | null =>
    gratuity
        ? {
            ...gratuity,
            payableAmount: Number(gratuity.payableAmount),
        }
        : null;

const toFnf = (fnf: RawFnf): FnfSettlement => ({
    ...fnf,
    totalEarnings: Number(fnf.totalEarnings),
    totalDeductions: Number(fnf.totalDeductions),
    wagesNet: Number(fnf.wagesNet),
    gratuityAmount: Number(fnf.gratuityAmount),
    netPayable: Number(fnf.netPayable),
    lines: fnf.lines?.map(toLine) ?? [],
    gratuity: toGratuity(fnf.gratuity),
});

// ---------- API Functions ----------

export const fnfService = {
    list: async () => {
        const { data } = await api.get<ApiListResponse<RawFnf>>(BASE, {
            params: { limit: 100 },
        });

        return {
            data: data.data.map(toFnf),
            pagination: data.pagination,
        };
    },

    get: async (id: string) => {
        const { data } = await api.get<ApiResponse<RawFnf>>(
            `${BASE}/${id}`,
        );

        return toFnf(data.data);
    },

    create: async (payload: FnfCreatePayload) => {
        const { data } = await api.post<ApiResponse<RawFnf>>(BASE, payload);

        return {
            fnf: toFnf(data.data),
            warnings: data.warnings ?? [],
        };
    },

    update: async (id: string, payload: FnfExitPayload) => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}`,
            payload,
        );

        return {
            fnf: toFnf(data.data),
            warnings: data.warnings ?? [],
        };
    },

    refresh: async (id: string): Promise<FnfResult> => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}/refresh`,
        );

        return {
            fnf: toFnf(data.data),
            warnings: data.warnings ?? [],
        };
    },

    submit: async (id: string) => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}/submit`,
        );

        return {
            fnf: toFnf(data.data),
            warnings: data.warnings ?? [],
        };
    },

    addLine: async (id: string, payload: FnfLinePayload) => {
        const { data } = await api.post<ApiResponse<RawFnf>>(
            `${BASE}/${id}/lines`,
            payload,
        );

        return toFnf(data.data);
    },

    updateLine: async (
        id: string,
        lineId: string,
        payload: Partial<FnfLinePayload>,
    ) => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}/lines/${lineId}`,
            payload,
        );

        return toFnf(data.data);
    },

    removeLine: async (id: string, lineId: string) => {
        const { data } = await api.delete<ApiResponse<RawFnf>>(
            `${BASE}/${id}/lines/${lineId}`,
        );

        return toFnf(data.data);
    },

    review: async (id: string, payload: FnfReviewBody) => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}/review`,
            payload,
        );

        return toFnf(data.data);
    },

    pay: async (id: string, payload: FnfPayBody) => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}/pay`,
            payload,
        );

        return toFnf(data.data);
    },

    cancel: async (id: string, reason?: string) => {
        const { data } = await api.patch<ApiResponse<RawFnf>>(
            `${BASE}/${id}/cancel`,
            { reason },
        );

        return toFnf(data.data);
    },

    remove: async (id: string) => {
        const { data } = await api.delete<ApiResponse<null>>(
            `${BASE}/${id}`,
        );

        return data;
    },
};

// ---------- React Query Hooks ----------

export const useFnfList = () =>
    useQuery({
        queryKey: QUERY_KEY,
        queryFn: fnfService.list,
    });

export const useFnf = (id?: string, canView = true) =>
    useQuery({
        queryKey: [...QUERY_KEY, id],
        queryFn: () => {
            if (!id) throw new Error("FNF ID is required");
            return fnfService.get(id);
        },
        enabled: Boolean(id) && canView,
    });

export const useCreateFnf = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: fnfService.create,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        },
    });
};

export const useUpdateFnf = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: FnfExitPayload;
        }) => fnfService.update(id, payload),
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: QUERY_KEY });
            queryClient.invalidateQueries({
                queryKey: [...QUERY_KEY, variables.id],
            });
        },
    });
};

export const useRefreshFnf = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: fnfService.refresh,
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: QUERY_KEY });
            queryClient.invalidateQueries({
                queryKey: [...QUERY_KEY, id],
            });
        },
    });
};

export const useFnfWorkflow = () => {
    const queryClient = useQueryClient();

    const invalidate = (id: string) => {
        queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        queryClient.invalidateQueries({
            queryKey: [...QUERY_KEY, id],
        });
    };

    const submit = useMutation<FnfResult, Error, string>({
        mutationFn: fnfService.submit,
        onSuccess: (_, id) => invalidate(id),
    });

    const refresh = useMutation<FnfResult, Error, string>({
        mutationFn: fnfService.refresh,
        onSuccess: (_, id) => invalidate(id),
    });

    const addLine = useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: FnfLinePayload;
        }) => fnfService.addLine(id, payload),
        onSuccess: (_, variables) => invalidate(variables.id),
    });

    const updateLine = useMutation({
        mutationFn: ({
            id,
            lineId,
            payload,
        }: {
            id: string;
            lineId: string;
            payload: Partial<FnfLinePayload>;
        }) => fnfService.updateLine(id, lineId, payload),
        onSuccess: (_, variables) => invalidate(variables.id),
    });

    const removeLine = useMutation({
        mutationFn: ({
            id,
            lineId,
        }: {
            id: string;
            lineId: string;
        }) => fnfService.removeLine(id, lineId),
        onSuccess: (_, variables) => invalidate(variables.id),
    });

    const review = useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: FnfReviewBody;
        }) => fnfService.review(id, payload),
        onSuccess: (_, variables) => invalidate(variables.id),
    });

    const pay = useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: FnfPayBody;
        }) => fnfService.pay(id, payload),
        onSuccess: (_, variables) => invalidate(variables.id),
    });

    const cancel = useMutation({
        mutationFn: ({
            id,
            reason,
        }: {
            id: string;
            reason?: string;
        }) => fnfService.cancel(id, reason),
        onSuccess: (_, variables) => invalidate(variables.id),
    });

    const remove = useMutation({
        mutationFn: fnfService.remove,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        },
    });

    return {
        refresh,
        submit,
        addLine,
        updateLine,
        removeLine,
        review,
        pay,
        cancel,
        remove,
    };
};