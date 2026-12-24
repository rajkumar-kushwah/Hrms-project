import type { GratuityStatus } from "@/types/Gratuity.types";

export type FnfStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "PAID" | "CANCELLED";
export type FnfLineType = "EARNING" | "DEDUCTION";
export type FnfExitReason = "RESIGNATION" | "RETIREMENT" | "TERMINATION" | "DEATH" | "DISABILITY" | "OTHER";
export type FnfPaymentMethod = "NEFT" | "RTGS" | "IMPS" | "UPI" | "CHEQUE" | "OTHER";

export type FnfLineCategory =
    | "LAST_SALARY"
    | "LEAVE_ENCASHMENT"
    | "GRATUITY"
    | "BONUS"
    | "INCENTIVE"
    | "NOTICE_RECOVERY"
    | "ADVANCE_RECOVERY"
    | "ASSET_RECOVERY"
    | "TAX_ADJUSTMENT"
    | "OTHER";

// HR jo lines haath se jod sakta hai (baaki 3 auto hain)
export type FnfManualCategory = Exclude<FnfLineCategory, "LAST_SALARY" | "NOTICE_RECOVERY" | "GRATUITY">;

export interface FnfLine {
    id: string;
    fnfId: string;
    type: FnfLineType;
    category: FnfLineCategory;
    label: string;
    days: number | null;
    amount: number;
    isAuto: boolean;
    paidSeparately: boolean; // gratuity: apni settlement se paid hoti hai
    sourceId: string | null;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface FnfGratuityLink {
    id: string;
    settlementCode: string;
    status: GratuityStatus;
    payableAmount: number;
    paidAt: string | null;
}

export interface FnfEmployee {
    id: string;
    name: string | null;
    email: string;
    employeeCode: string | null;
    designation: string | null;
    joiningDate: string | null;
    profilePhoto?: string | null;
    branch: { name: string } | null;
}

export interface FnfSettlement {
    id: string;
    fnfCode: string;
    status: FnfStatus;
    employeeId: string;

    exitReason: FnfExitReason;
    resignationDate: string;
    lastWorkingDate: string;
    noticePeriodDays: number;
    noticeServedDays: number;
    waiveNoticeRecovery: boolean;

    wagesDueDate: string;
    gratuityDueDate: string;

    totalEarnings: number; // gratuity shamil
    totalDeductions: number;
    wagesNet: number; // 2 din wali payment
    gratuityAmount: number; // 30 din wali, alag paid
    netPayable: number;

    notes: string | null;
    rejectionReason: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    paidAt: string | null;
    paymentMethod: FnfPaymentMethod | null;
    paymentRef: string | null;
    createdAt: string;
    updatedAt: string;

    employee: FnfEmployee;
    reviewedBy: { id: string; name: string | null; email: string } | null;
    lines: FnfLine[]; // list API me khaali aati hain
    gratuity: FnfGratuityLink | null;
}

// ---------- Payloads ----------
export interface FnfExitPayload {
    exitReason: FnfExitReason;
    resignationDate: string;
    lastWorkingDate: string;
    noticePeriodDays: number;
    noticeServedDays: number;
    waiveNoticeRecovery: boolean;
    notes: string | null;
}

export interface FnfCreatePayload extends FnfExitPayload {
    employeeId: string;
}

export interface FnfLinePayload {
    category: FnfManualCategory;
    type?: FnfLineType;
    label?: string;
    days?: number;
    amount?: number;
    notes?: string | null;
}

export type FnfReviewBody =
    | { action: "APPROVE"; comments?: string }
    | { action: "REJECT"; rejectionReason: string };

export interface FnfPayBody {
    paidAt: string;
    paymentMethod: FnfPaymentMethod;
    paymentRef: string;
}

// create, update, refresh aur submit warnings bhi dete hain
export interface FnfResult {
    fnf: FnfSettlement;
    warnings: string[];
}