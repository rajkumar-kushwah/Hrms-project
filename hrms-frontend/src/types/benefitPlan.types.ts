
import type {
    CreateBenefitPlanFormValues,
    CreateBenefitPlanInput,
    UpdateBenefitPlanInput,
    GetBenefitPlansInput,
    UpdateBenefitPlanStatusInput,
} from "@/validation/benefitPlan.validation";

export type {
    CreateBenefitPlanFormValues,
    CreateBenefitPlanInput,
    UpdateBenefitPlanInput,
    GetBenefitPlansInput,
    UpdateBenefitPlanStatusInput,
};

export type BenefitPremiumFrequency =
    | "MONTHLY"
    | "QUARTERLY"
    | "ANNUAL"
    | "ONE_TIME";

export type BenefitCoverageType =
    | "INDIVIDUAL"
    | "FAMILY_FLOATER"
    | "FAMILY_INDIVIDUAL";

export type BenefitEmployeeType =
    | "FULL_TIME"
    | "PART_TIME"
    | "CONTRACT"
    | "INTERN";

export type BenefitPlanStatus = "ACTIVE" | "INACTIVE";
export type BenefitPlanStatusFilter = "ALL" | BenefitPlanStatus;

export interface BenefitPlanProvider {
    id: string;
    name: string;
    code: string;
    providerType: "INSURANCE_COMPANY" | "TPA" | "BROKER";
    email?: string | null;
    phone?: string | null;
    isActive: boolean;
}

export interface BenefitPlan {
    id: string;
    companyId: string;
    providerId: string;
    name: string;
    code: string;
    description: string | null;
    coverageAmount: string | number;
    premiumPerEmployee: string | number;
    premiumFrequency: BenefitPremiumFrequency;
    currency: string;
    policyStartDate: string;
    policyEndDate: string;
    waitingPeriodDays: number;
    employerSharePercent: string | number;
    minTenureDays: number;
    eligibleEmployeeTypes: BenefitEmployeeType[];
    coversSpouse: boolean;
    coversChildren: boolean;
    coversParents: boolean;
    maxChildren: number;
    coverageType: BenefitCoverageType;
    maxSpouse: number;
    maxParents: number;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    provider?: BenefitPlanProvider;
    _count?: {
        enrollments: number;
    };
}

export interface BenefitPlansResponse {
    success: boolean;
    data: BenefitPlan[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export interface BenefitPlanResponse {
    success: boolean;
    message?: string;
    data: BenefitPlan;
}
