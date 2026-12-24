import type { z } from "zod";

import type {
    createBenefitProviderSchema,
    getBenefitProvidersSchema,
    updateBenefitProviderSchema,
    updateBenefitProviderStatusSchema,
} from "@/validation/benefitProvider.validation";

export type BenefitProviderType = "INSURANCE_COMPANY" | "TPA" | "BROKER";

export type BenefitProviderFormValues = z.infer<typeof createBenefitProviderSchema>;

export type CreateBenefitProviderInput = z.input<typeof createBenefitProviderSchema>;

export type UpdateBenefitProviderInput = z.infer<typeof updateBenefitProviderSchema>;

export type UpdateBenefitProviderStatusInput = z.infer<typeof updateBenefitProviderStatusSchema>;

export type BenefitProviderFilters = z.infer<typeof getBenefitProvidersSchema>;

export type BenefitProviderStatus = "ACTIVE" | "INACTIVE";

export type BenefitProviderStatusFilter = "ALL" | BenefitProviderStatus;

export interface BenefitProvider {
    id: string;
    companyId: string;
    name: string;
    code: string;
    providerType: BenefitProviderType;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
    website: string | null;
    address: string | null;
    countryCode: string | null;
    notes: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    _count?: {
        plans: number;
    };
}

export interface BenefitProviderPlanSummary {
    id: string;
    name: string;
    code: string;
    isActive: boolean;
}

export interface BenefitProviderDetails extends BenefitProvider {
    plans: BenefitProviderPlanSummary[];
}

export interface BenefitProvidersResponse {
    success: boolean;
    data: BenefitProvider[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export interface BenefitProviderResponse {
    success: boolean;
    message?: string;
    data: BenefitProvider | BenefitProviderDetails;
}
