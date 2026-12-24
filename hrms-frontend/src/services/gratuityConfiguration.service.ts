
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";

import type {
    GratuityConfiguration,
    GratuityConfigurationFilters,
    GratuityConfigurationPayload,
} from "@/types/gratuityConfiguration.types";

// Constants

const BASE = "/gratuity/configurations";

const DEFAULT_FILTERS: GratuityConfigurationFilters = {
    status: "ALL",
    page: 1,
    limit: 100,
    sortBy: "name",
    sortOrder: "asc",
};

// API Response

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

// React Query Keys

const KEYS = {
    all: ["gratuity"] as const,
    configurations: ["gratuity", "configurations"] as const,
    list: (filters: GratuityConfigurationFilters) =>
        [...KEYS.configurations, filters] as const,
    detail: (id: string) =>
        [...KEYS.configurations, id] as const,
};

// API Service

export const gratuityConfigurationService = {
    list: async (
        filters: GratuityConfigurationFilters = DEFAULT_FILTERS,
    ): Promise<PaginatedResponse<GratuityConfiguration>> => {
        const response = await api.get<PaginatedResponse<GratuityConfiguration>>(
            BASE,
            {
                params: {
                    ...DEFAULT_FILTERS,
                    ...filters,
                },
            },
        );

        return response.data;
    },

    getById: async (id: string): Promise<GratuityConfiguration> => {
        const response = await api.get<ApiResponse<GratuityConfiguration>>(
            `${BASE}/${id}`,
        );

        return response.data.data;
    },

    create: async (
        payload: GratuityConfigurationPayload,
    ): Promise<GratuityConfiguration> => {
        const response = await api.post<ApiResponse<GratuityConfiguration>>(
            BASE,
            payload,
        );

        return response.data.data;
    },

    update: async (
        id: string,
        payload: Partial<GratuityConfigurationPayload>,
    ): Promise<GratuityConfiguration> => {
        const response = await api.patch<ApiResponse<GratuityConfiguration>>(
            `${BASE}/${id}`,
            payload,
        );

        return response.data.data;
    },

    setActive: async (
        id: string,
        isActive: boolean,
    ): Promise<GratuityConfiguration> => {
        const response = await api.patch<ApiResponse<GratuityConfiguration>>(
            `${BASE}/${id}/status`,
            { isActive },
        );

        return response.data.data;
    },
};

// React Query Refresh

const useRefreshConfigurations = () => {
    const queryClient = useQueryClient();

    return () =>
        queryClient.invalidateQueries({
            queryKey: KEYS.all,
        });
};

// Queries

export const useGratuityConfigurations = (
    filters: GratuityConfigurationFilters = DEFAULT_FILTERS,
    enabled = true,
) =>
    useQuery({
        queryKey: KEYS.list(filters),
        queryFn: () => gratuityConfigurationService.list(filters),
        enabled,
    });

export const useGratuityConfiguration = (
    id: string,
    enabled = true,
) =>
    useQuery({
        queryKey: KEYS.detail(id),
        queryFn: () => gratuityConfigurationService.getById(id),
        enabled: enabled && Boolean(id),
    });

// Mutations

export const useSaveGratuityConfiguration = () => {
    const refresh = useRefreshConfigurations();

    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id?: string;
            payload: GratuityConfigurationPayload;
        }) =>
            id
                ? gratuityConfigurationService.update(id, payload)
                : gratuityConfigurationService.create(payload),

        onSuccess: refresh,
    });
};

export const useSetGratuityConfigurationActive = () => {
    const refresh = useRefreshConfigurations();

    return useMutation({
        mutationFn: ({
            id,
            isActive,
        }: {
            id: string;
            isActive: boolean;
        }) =>
            gratuityConfigurationService.setActive(id, isActive),

        onSuccess: refresh,
    });
};
