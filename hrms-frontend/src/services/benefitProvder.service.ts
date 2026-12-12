
import type {
    BenefitProvider,
    BenefitProviderDetails,
    BenefitProviderFilters,
    BenefitProviderResponse,
    BenefitProvidersResponse,
    CreateBenefitProviderInput,
    UpdateBenefitProviderInput,
    UpdateBenefitProviderStatusInput,
} from "@/types/benefitsProvider.types";

import { api } from "@/api/axios";

const BASE_URL = "/benefit-providers";

// Get all providers with search, filters and pagination
export const getBenefitProviders = async (
    filters: Partial<BenefitProviderFilters> = {},
): Promise<BenefitProvidersResponse> => {
    const { data } = await api.get<BenefitProvidersResponse>(BASE_URL, {
        params: filters,
    });

    return data;
};

// Get provider details by ID
export const getBenefitProviderById = async (
    id: string,
): Promise<BenefitProviderDetails> => {
    const { data } = await api.get<BenefitProviderResponse>(
        `${BASE_URL}/${id}`,
    );

    return data.data as BenefitProviderDetails;
};

// Create new provider
export const createBenefitProvider = async (
    payload: CreateBenefitProviderInput,
): Promise<BenefitProvider> => {
    const { data } = await api.post<BenefitProviderResponse>(
        BASE_URL,
        payload,
    );

    return data.data as BenefitProvider;
};

// Update provider
export const updateBenefitProvider = async (
    id: string,
    payload: UpdateBenefitProviderInput,
): Promise<BenefitProvider> => {
    const { data } = await api.patch<BenefitProviderResponse>(
        `${BASE_URL}/${id}`,
        payload,
    );

    return data.data as BenefitProvider;
};

// Activate / Deactivate provider
export const updateBenefitProviderStatus = async (
    id: string,
    payload: UpdateBenefitProviderStatusInput,
): Promise<BenefitProvider> => {
    const { data } = await api.patch<BenefitProviderResponse>(
        `${BASE_URL}/${id}/status`,
        payload,
    );

    return data.data as BenefitProvider;
};

// Delete provider
export const deleteBenefitProvider = async (
    id: string,
): Promise<string> => {
    const { data } = await api.delete<BenefitProviderResponse>(
        `${BASE_URL}/${id}`,
    );

    return data.message ?? "Benefit provider deleted successfully";
};
