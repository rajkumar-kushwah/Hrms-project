import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import { z } from "zod";

dayjs.extend(utc);

// undefined ko undefined hi rehne do (update me field nahi chhedna), khaali string -> null
const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const optionalText = (max: number) => z.string().trim().max(max).nullish().transform(blankToNull);

const dateSchema = z.iso.date("Enter a valid date");

const atLeastOne = (data: object) => Object.values(data).some((value) => value !== undefined);

const MAX_AMOUNT = 999_999_999_999; // Decimal(14, 2) ki limit

const EXIT_REASONS = ["RESIGNATION", "RETIREMENT", "TERMINATION", "DEATH", "DISABILITY", "OTHER"] as const;
const PAYMENT_METHODS = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"] as const;
const FNF_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "PAID", "CANCELLED"] as const;

// LAST_SALARY, NOTICE_RECOVERY aur GRATUITY auto lines hain, HR inhe haath se nahi jodta
export const MANUAL_CATEGORIES = [
    "LEAVE_ENCASHMENT",
    "BONUS",
    "INCENTIVE",
    "ADVANCE_RECOVERY",
    "ASSET_RECOVERY",
    "TAX_ADJUSTMENT",
    "OTHER",
] as const;

export const fnfIdSchema = z.object({ id: z.uuid("Invalid FNF ID") });
export const fnfLineParamsSchema = z.object({
    id: z.uuid("Invalid FNF ID"),
    lineId: z.uuid("Invalid line ID"),
});


// Exit details


const exitFields = {
    exitReason: z.enum(EXIT_REASONS),
    resignationDate: dateSchema,
    lastWorkingDate: dateSchema,
    noticePeriodDays: z.number().int().min(0).max(365),
    noticeServedDays: z.number().int().min(0).max(365),
    waiveNoticeRecovery: z.boolean(),
    notes: optionalText(1000),
};

export interface ExitRuleInput {
    resignationDate: string;
    lastWorkingDate: string;
    noticePeriodDays: number;
    noticeServedDays: number;
}

// Create aur update dono yahi use karte hain
export const checkExitRules = (v: ExitRuleInput): string | null => {
    if (v.lastWorkingDate < v.resignationDate) return "Last working day cannot be before the resignation date";
    if (v.noticeServedDays > v.noticePeriodDays) return "Notice served cannot be more than the notice period";
    return null;
};

export const createFnfSchema = z
    .object({
        employeeId: z.uuid("Select a valid employee"),
        exitReason: exitFields.exitReason,
        resignationDate: exitFields.resignationDate,
        lastWorkingDate: exitFields.lastWorkingDate,
        noticePeriodDays: exitFields.noticePeriodDays.default(0),
        noticeServedDays: exitFields.noticeServedDays.default(0),
        waiveNoticeRecovery: exitFields.waiveNoticeRecovery.default(false),
        notes: exitFields.notes,
    })
    .superRefine((data, ctx) => {
        const message = checkExitRules(data);
        if (message) ctx.addIssue({ code: "custom", path: ["lastWorkingDate"], message });
    });

// Update me koi default nahi. Rules service me purani values ke saath mila ke check hote hain
export const updateFnfSchema = z
    .object(exitFields)
    .partial()
    .refine(atLeastOne, "Send at least one field to update");


// Manual lines


export const fnfLineSchema = z
    .object({
        category: z.enum(MANUAL_CATEGORIES),
        type: z.enum(["EARNING", "DEDUCTION"]).optional(), // sirf OTHER ke liye
        label: optionalText(150),
        days: z.number().positive().max(365).optional(), // sirf leave encashment
        amount: z.number().positive().max(MAX_AMOUNT).optional(),
        notes: optionalText(500),
    })
    .superRefine((line, ctx) => {
        if (line.category === "LEAVE_ENCASHMENT") {
            if (line.days === undefined) {
                ctx.addIssue({ code: "custom", path: ["days"], message: "Enter the number of leave days" });
            }
            return;
        }

        if (line.amount === undefined) {
            ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the amount" });
        }
        if (line.category === "OTHER") {
            if (!line.type) ctx.addIssue({ code: "custom", path: ["type"], message: "Choose earning or deduction" });
            if (!line.label) ctx.addIssue({ code: "custom", path: ["label"], message: "Enter a label" });
        }
    });


// Workflow


export const reviewFnfSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("APPROVE"), comments: optionalText(500) }),
    z.object({
        action: z.literal("REJECT"),
        rejectionReason: z.string().trim().min(3, "Rejection reason is required").max(500),
    }),
]);

export const payFnfSchema = z.object({
    paymentRef: z.string().trim().min(3, "Payment reference is required").max(100),
    paymentMethod: z.enum(PAYMENT_METHODS).nullish(),
    paidAt: dateSchema
        .refine((value) => value <= dayjs.utc().format("YYYY-MM-DD"), "Payment date cannot be in the future")
        .optional(), // na diya to aaj
});

export const cancelFnfSchema = z.object({
    reason: z.string().trim().min(3, "Cancellation reason is required").max(500),
});

export const getFnfListSchema = z.object({
    search: z.string().trim().optional(),
    status: z.enum(["ALL", ...FNF_STATUSES]).default("ALL"),
    employeeId: z.uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(["fnfCode", "lastWorkingDate", "netPayable", "createdAt"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateFnfInput = z.output<typeof createFnfSchema>;
export type UpdateFnfInput = z.output<typeof updateFnfSchema>;
export type FnfLineInput = z.output<typeof fnfLineSchema>;
export type ReviewFnfInput = z.output<typeof reviewFnfSchema>;
export type PayFnfInput = z.output<typeof payFnfSchema>;
export type GetFnfListInput = z.output<typeof getFnfListSchema>;