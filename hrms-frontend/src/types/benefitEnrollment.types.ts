import type {
    CreateBenefitEnrollmentFormValues,
    UpdateBenefitEnrollmentFormValues,
    CreateBenefitEnrollmentInput,
    UpdateBenefitEnrollmentInput,
    ReviewBenefitEnrollmentInput,
    CancelBenefitEnrollmentInput,
    GetBenefitEnrollmentsInput,
} from "@/validation/benefitEnrollment.validation";

export type BenefitEnrollmentStatus =
    | "DRAFT"
    | "PENDING"
    | "ACTIVE"
    | "REJECTED"
    | "CANCELLED"
    | "EXPIRED";

export type BenefitEnrollmentType =
    | "NEW_HIRE"
    | "OPEN_ENROLLMENT"
    | "LIFE_EVENT"
    | "ADMIN_ENROLLMENT";

export type BenefitDependentRelationship =
    | "SPOUSE"
    | "CHILD"
    | "FATHER"
    | "MOTHER"
    | "FATHER_IN_LAW"
    | "MOTHER_IN_LAW"
    | "OTHER";

export type BenefitDependentGender = "MALE" | "FEMALE" | "OTHER";

export interface BenefitEnrollmentEmployee {
    id: string;
    name: string;
    email: string;
    employeeCode: string;
    designation: string | null;
    employmentType: string | null;
    joiningDate: string | null;
    branch: {
        name: string;
    } | null;
}

export interface BenefitEnrollmentProvider {
    id: string;
    name: string;
    code: string;
    providerType: "INSURANCE_COMPANY" | "TPA" | "BROKER";
}

export interface BenefitEnrollmentPlan {
    id: string;
    name: string;
    code: string;
    coverageType: "INDIVIDUAL" | "FAMILY_FLOATER" | "FAMILY_INDIVIDUAL";
    premiumPerEmployee: number | string;
    premiumFrequency: "MONTHLY" | "QUARTERLY" | "ANNUAL" | "ONE_TIME";
    currency: string;
    provider: BenefitEnrollmentProvider;
}

export interface BenefitDependent {
    id: string;
    enrollmentId: string;
    firstName: string;
    lastName: string | null;
    relationship: BenefitDependentRelationship;
    dateOfBirth: string;
    gender: BenefitDependentGender | null;
    isCovered: boolean;
}

export interface BenefitEnrollmentUser {
    id: string;
    name: string;
    email: string;
}

export interface BenefitEnrollment {
    id: string;
    companyId: string;
    employeeId: string;
    planId: string;
    enrollmentCode: string;
    enrollmentType: BenefitEnrollmentType;
    status: BenefitEnrollmentStatus;
    enrollmentDate: string;
    effectiveDate: string;
    endDate: string | null;
    totalPremium: number | string;
    employeeContribution: number | string;
    employerContribution: number | string;
    premiumFrequency: "MONTHLY" | "QUARTERLY" | "ANNUAL" | "ONE_TIME";
    currency: string;
    policyNumber: string | null;
    memberId: string | null;
    notes: string | null;
    rejectionReason: string | null;
    createdById: string | null;
    reviewedById: string | null;
    reviewedAt: string | null;
    createdAt: string;
    updatedAt: string;
    employee: BenefitEnrollmentEmployee;
    plan: BenefitEnrollmentPlan;
    dependents: BenefitDependent[];
    createdBy: BenefitEnrollmentUser | null;
    reviewedBy: BenefitEnrollmentUser | null;
}

export interface BenefitEnrollmentPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface BenefitEnrollmentsResponse {
    success: boolean;
    data: BenefitEnrollment[];
    pagination: BenefitEnrollmentPagination;
}

export interface BenefitEnrollmentResponse {
    success: boolean;
    message?: string;
    data: BenefitEnrollment;
}

export interface BenefitEnrollmentDeleteResponse {
    success: boolean;
    message: string;
}

export type {
    CreateBenefitEnrollmentFormValues,
    UpdateBenefitEnrollmentFormValues,
    CreateBenefitEnrollmentInput,
    UpdateBenefitEnrollmentInput,
    ReviewBenefitEnrollmentInput,
    CancelBenefitEnrollmentInput,
    GetBenefitEnrollmentsInput,
};
