
export type GratuityConfigurationContractType = "LIMITED" | "UNLIMITED";

export type GratuityConfigurationStatus = "ALL" | "ACTIVE" | "INACTIVE";

export interface GratuityConfiguration {
    id: string;
    name: string;
    contractType: GratuityConfigurationContractType;
    startDate: string | null;
    endDate: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    _count?: {
        rules: number;
    };
}

export interface GratuityConfigurationPayload {
    name: string;
    contractType: GratuityConfigurationContractType;
    startDate?: string | null;
    endDate?: string | null;
}

export interface GratuityConfigurationFilters {
    search?: string;
    status?: GratuityConfigurationStatus;
    contractType?: GratuityConfigurationContractType;
    page?: number;
    limit?: number;
    sortBy?: "name" | "contractType" | "createdAt";
    sortOrder?: "asc" | "desc";
}

export interface GratuityConfigurationStatusPayload {
    isActive: boolean;
}
