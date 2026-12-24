import dayjs from "dayjs";
import { z } from "zod";
import type {
    FnfCreatePayload,
    FnfExitPayload,
    FnfLine,
    FnfLineCategory,
    FnfLinePayload,
    FnfLineType,
    FnfManualCategory,
    FnfSettlement,
    FnfStatus,
} from "@/types/Fnf.types";

// Routes badle (jaise Payroll ke neeche le jana) to sirf yahan badlo
// Routes badle to sirf yahan update karo
export const FNF_PATH = "/payroll/fnf";
export const GRATUITY_SETTLEMENTS_PATH = "/payroll/gratuity/settlements";

export type Option<T = string> = {
    label: string;
    value: T;
    className?: string;
};

const emptyToNull = (value?: string | null): string | null => {
    const trimmed = value?.trim();
    return trimmed || null;
};


// Options aur labels


export const fnfStatusOptions: Option<FnfStatus>[] = [
    { value: "DRAFT", label: "Draft", className: "border-muted-foreground/30 bg-muted text-muted-foreground" },
    { value: "SUBMITTED", label: "Pending approval", className: "border-amber-600/30 bg-amber-500/10 text-amber-700" },
    { value: "APPROVED", label: "Approved", className: "border-blue-600/30 bg-blue-500/10 text-blue-700" },
    { value: "PAID", label: "Paid", className: "border-green-600/30 bg-green-500/10 text-green-700" },
    { value: "CANCELLED", label: "Cancelled", className: "border-red-600/30 bg-red-500/10 text-red-700" },
];

export const fnfStatusOf = (status: FnfStatus) => fnfStatusOptions.find((option) => option.value === status);

export const categoryLabels: Record<FnfLineCategory, string> = {
    LAST_SALARY: "Last salary",
    LEAVE_ENCASHMENT: "Leave encashment",
    GRATUITY: "Gratuity",
    BONUS: "Bonus",
    INCENTIVE: "Incentive",
    NOTICE_RECOVERY: "Notice recovery",
    ADVANCE_RECOVERY: "Advance recovery",
    ASSET_RECOVERY: "Asset recovery",
    TAX_ADJUSTMENT: "Tax adjustment",
    OTHER: "Other",
};

export const manualCategoryOptions: Option<FnfManualCategory>[] = [
    "LEAVE_ENCASHMENT",
    "BONUS",
    "INCENTIVE",
    "ADVANCE_RECOVERY",
    "ASSET_RECOVERY",
    "TAX_ADJUSTMENT",
    "OTHER",
].map((value) => ({ value: value as FnfManualCategory, label: categoryLabels[value as FnfLineCategory] }));

export const lineTypeOptions: Option<FnfLineType>[] = [
    { value: "EARNING", label: "Earning" },
    { value: "DEDUCTION", label: "Deduction" },
];

export const lineTypeClass: Record<FnfLineType, string> = {
    EARNING: "border-green-600/30 bg-green-500/10 text-green-700",
    DEDUCTION: "border-amber-600/30 bg-amber-500/10 text-amber-700",
};


// Helpers


export const formatMoney = (amount: number | null | undefined) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
        Number(amount ?? 0),
    );

const OPEN: FnfStatus[] = ["DRAFT", "SUBMITTED", "APPROVED"];

export const isWagesOverdue = (f: Pick<FnfSettlement, "status" | "wagesDueDate">) =>
    OPEN.includes(f.status) && dayjs(f.wagesDueDate).isBefore(dayjs(), "day");

export const isGratuityOverdue = (f: Pick<FnfSettlement, "status" | "gratuityAmount" | "gratuityDueDate" | "gratuity">) =>
    f.gratuityAmount > 0 &&
    f.status !== "CANCELLED" &&
    f.gratuity?.status !== "PAID" &&
    dayjs(f.gratuityDueDate).isBefore(dayjs(), "day");

// totalEarnings me gratuity bhi hai, wages wala hissa alag nikalte hain
export const wagesEarnings = (f: Pick<FnfSettlement, "totalEarnings" | "gratuityAmount">) =>
    Math.round((f.totalEarnings - f.gratuityAmount) * 100) / 100;


// Exit details (naya FNF aur edit dono)


const EXIT_REASONS = ["RESIGNATION", "RETIREMENT", "TERMINATION", "DEATH", "DISABILITY", "OTHER"] as const;

const days = (label: string) =>
    z.number({ error: `${label} is required.` }).int("Whole days only.").min(0, "Cannot be negative.").max(365, "Maximum 365.");

export const exitSchema = z
    .object({
        employeeId: z.string().min(1, "Select an employee."),
        exitReason: z.enum(EXIT_REASONS),
        resignationDate: z.string().min(1, "Resignation date is required."),
        lastWorkingDate: z.string().min(1, "Last working day is required."),
        noticePeriodDays: days("Notice period"),
        noticeServedDays: days("Notice served"),
        waiveNoticeRecovery: z.boolean(),
        notes: z.string().trim().max(1000, "Maximum 1000 characters."),
    })
    .superRefine((v, ctx) => {
        if (v.lastWorkingDate && v.resignationDate && v.lastWorkingDate < v.resignationDate) {
            ctx.addIssue({
                code: "custom",
                path: ["lastWorkingDate"],
                message: "Last working day cannot be before the resignation date.",
            });
        }
        if (v.noticeServedDays > v.noticePeriodDays) {
            ctx.addIssue({
                code: "custom",
                path: ["noticeServedDays"],
                message: "Notice served cannot be more than the notice period.",
            });
        }
    });

export type ExitFormValues = z.infer<typeof exitSchema>;

export const exitDefaults = (): ExitFormValues => ({
    employeeId: "",
    exitReason: "RESIGNATION",
    resignationDate: dayjs().format("YYYY-MM-DD"),
    lastWorkingDate: dayjs().format("YYYY-MM-DD"),
    noticePeriodDays: 0,
    noticeServedDays: 0,
    waiveNoticeRecovery: false,
    notes: "",
});

export const toExitForm = (f: FnfSettlement): ExitFormValues => ({
    employeeId: f.employeeId,
    exitReason: f.exitReason,
    resignationDate: f.resignationDate.slice(0, 10),
    lastWorkingDate: f.lastWorkingDate.slice(0, 10),
    noticePeriodDays: f.noticePeriodDays,
    noticeServedDays: f.noticeServedDays,
    waiveNoticeRecovery: f.waiveNoticeRecovery,
    notes: f.notes ?? "",
});

export const toExitPayload = (v: ExitFormValues): FnfExitPayload => ({
    exitReason: v.exitReason,
    resignationDate: v.resignationDate,
    lastWorkingDate: v.lastWorkingDate,
    noticePeriodDays: v.noticePeriodDays,
    noticeServedDays: v.noticeServedDays,
    waiveNoticeRecovery: v.waiveNoticeRecovery,
    notes: emptyToNull(v.notes),
});

export const toCreatePayload = (v: ExitFormValues): FnfCreatePayload => ({
    employeeId: v.employeeId,
    ...toExitPayload(v),
});


// Manual line (bonus, advance, asset recovery...)
// Number inputs string me rakhe hain, taaki khaali field NaN na bane


const isPositive = (value: string) => value !== "" && Number.isFinite(Number(value)) && Number(value) > 0;

export const lineSchema = z
    .object({
        category: z.enum([
            "LEAVE_ENCASHMENT",
            "BONUS",
            "INCENTIVE",
            "ADVANCE_RECOVERY",
            "ASSET_RECOVERY",
            "TAX_ADJUSTMENT",
            "OTHER",
        ]),
        type: z.enum(["EARNING", "DEDUCTION"]),
        label: z.string().trim().max(150, "Maximum 150 characters."),
        days: z.string().trim(),
        amount: z.string().trim(),
        notes: z.string().trim().max(500, "Maximum 500 characters."),
    })
    .superRefine((v, ctx) => {
        if (v.category === "LEAVE_ENCASHMENT") {
            if (!isPositive(v.days) || Number(v.days) > 365) {
                ctx.addIssue({ code: "custom", path: ["days"], message: "Enter leave days between 0 and 365." });
            }
            return;
        }

        if (!isPositive(v.amount)) {
            ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount greater than 0." });
        }
        if (v.category === "OTHER" && !v.label) {
            ctx.addIssue({ code: "custom", path: ["label"], message: "Enter a label for this line." });
        }
    });

export type LineFormValues = z.infer<typeof lineSchema>;

export const lineDefaults: LineFormValues = {
    category: "BONUS",
    type: "EARNING",
    label: "",
    days: "",
    amount: "",
    notes: "",
};

export const toLineForm = (line: FnfLine): LineFormValues => ({
    category: line.category as FnfManualCategory,
    type: line.type,
    label: line.label,
    days: line.days === null ? "" : String(line.days),
    amount: line.category === "LEAVE_ENCASHMENT" ? "" : String(line.amount),
    notes: line.notes ?? "",
});

export const toLinePayload = (v: LineFormValues): FnfLinePayload => {
    const common = {
        category: v.category,
        notes: emptyToNull(v.notes),
        ...(v.label ? { label: v.label } : {}),
    };

    // Leave encashment ka amount server nikalta hai: (Basic + DA) / 26 x din
    if (v.category === "LEAVE_ENCASHMENT") return { ...common, days: Number(v.days) };

    return {
        ...common,
        amount: Number(v.amount),
        ...(v.category === "OTHER" ? { type: v.type } : {}),
    };
};