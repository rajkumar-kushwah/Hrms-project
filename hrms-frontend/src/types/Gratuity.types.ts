
export type GratuityContractType = "PERMANENT" | "FIXED_TERM";

export type GratuityExitReason =
    | "RESIGNATION"
    | "RETIREMENT"
    | "TERMINATION"
    | "DEATH"
    | "DISABILITY"
    | "OTHER";

export type GratuityStatus =
    | "DRAFT"
    | "SUBMITTED"
    | "APPROVED"
    | "PAID"
    | "CANCELLED";

export type GratuityPaymentMethod =
    | "NEFT"
    | "RTGS"
    | "IMPS"
    | "UPI"
    | "CHEQUE"
    | "OTHER";

// Gratuity Rules

export interface GratuityRule {
    id: string;
    configurationId: string;
    name: string;
    contractType: GratuityContractType;
    minServiceYears: number;
    wageDays: number;
    monthDays: number;
    percent: number;
    ceilingAmount: number;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
    _count?: {
        settlements: number;
    };
}

export type GratuityRulePayload = Omit<
    GratuityRule,
    "id" | "isActive" | "createdAt" | "updatedAt" | "_count"
>;

// Gratuity Settlements

export interface GratuitySettlement {
    id: string;
    settlementCode: string;
    status: GratuityStatus;
    employeeId: string;
    ruleId: string;
    joiningDate: string;
    exitDate: string;
    exitReason: GratuityExitReason;
    wagesBase: number;
    yearsCounted: number;
    grossAmount: number;
    payableAmount: number;
    notes: string | null;
    rejectionReason: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    paidAt: string | null;
    paymentMethod: GratuityPaymentMethod | null;
    paymentRef: string | null;
    createdAt: string;
    updatedAt: string;

    employee: {
        id: string;
        name: string | null;
        email: string;
        employeeCode: string | null;
        designation: string | null;
        employmentType: string | null;
        branch: {
            name: string;
        } | null;
    };

    rule: {
        id: string;
        name: string;
        contractType: GratuityContractType;
        minServiceYears: number;
    };

    reviewedBy: {
        id: string;
        name: string | null;
        email: string;
    } | null;
}

export interface GratuitySettlementPayload {
    employeeId: string;
    ruleId: string;
    exitDate: string;
    exitReason: GratuityExitReason;
    notes: string | null;
}

// Gratuity Preview

export interface GratuityPreview {
    eligible: boolean;
    joiningDate: string;
    ruleName: string;
    basicSalary: number;
    dearnessAllowance: number;
    wagesBase: number;
    serviceYears: number;
    minServiceYears: number;
    yearsCounted: number;
    grossAmount: number;
    payableAmount: number;
    ceilingApplied: boolean;
}

// Payment

export interface GratuityPaymentPayload {
    paidAt: string;
    paymentMethod: GratuityPaymentMethod;
    paymentRef: string;
}

// Review

export type GratuityReviewBody =
    | {
          action: "APPROVE";
          comments?: string;
      }
    | {
          action: "REJECT";
          rejectionReason: string;
      };

// Employee Options

export interface EmployeeOption {
    id: string;
    name: string;
    employeeCode: string;
    joiningDate: string | null;
    basicSalary: number;
    dearnessAllowance: number;
    employmentType: string | null;
}
