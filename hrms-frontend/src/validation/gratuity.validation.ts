import dayjs from "dayjs";
import { z } from "zod";

// Common helpers

const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const optionalText = (max: number) => z.string().trim().max(max).nullish().transform(blankToNull);

const dateSchema = z.iso.date("Enter a valid date");

const atLeastOne = (data: object) => Object.values(data).some((value) => value !== undefined);

const MAX_AMOUNT = 999_999_999_999;

// Constants

const CONTRACT_TYPES = ["PERMANENT", "FIXED_TERM"] as const;

const EXIT_REASONS = [
    "RESIGNATION",
    "RETIREMENT",
    "TERMINATION",
    "DEATH",
    "DISABILITY",
    "OTHER",
] as const;

const SETTLEMENT_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "PAID", "CANCELLED"] as const;

// Payment Methods

export const paymentMethods = ["NEFT", "RTGS", "IMPS", "UPI", "CHEQUE", "OTHER"] as const;

export type GratuityPaymentMethod = (typeof paymentMethods)[number];

export const paymentReferenceLabels = {
    NEFT: "NEFT UTR",
    RTGS: "RTGS UTR",
    IMPS: "IMPS Transaction ID",
    UPI: "UPI Transaction ID",
    CHEQUE: "Cheque Number",
    OTHER: "Payment Reference",
} satisfies Record<GratuityPaymentMethod, string>;

const rtgsUtrRegex = /^[A-Z]{4}R[A-Z0-9]\d{8}[A-Z0-9]{8}$/;

const paymentReferenceRegex = /^[A-Z0-9/-]+$/;

// Common ID Schema

export const benefitIdSchema = z.object({
    id: z.uuid("Invalid ID"),
});

// Gratuity Rules

const ruleFields = {
    configurationId: z.uuid("Select a valid gratuity configuration"),

    name: z.string().trim().min(2, "Rule name is required").max(150),

    contractType: z.enum(CONTRACT_TYPES),

    minServiceYears: z.number("Minimum service is required").min(0).max(50),

    wageDays: z.number("Wage days are required").int().min(1).max(31),

    monthDays: z.number("Working days are required").int().min(1).max(31),

    percent: z.number("Percentage is required").gt(0, "Percentage must be greater than 0").max(100),

    ceilingAmount: z.number("Ceiling is required").positive().max(MAX_AMOUNT),
};

export const checkRuleDays = (rule: { wageDays: number; monthDays: number }) =>
    rule.wageDays > rule.monthDays ? "Wage days cannot be more than working days per month" : null;

export const createGratuityRuleSchema = z
    .object({
        configurationId: ruleFields.configurationId,
        name: ruleFields.name,
        contractType: ruleFields.contractType.default("PERMANENT"),
        minServiceYears: ruleFields.minServiceYears.optional(),
        wageDays: ruleFields.wageDays.default(15),
        monthDays: ruleFields.monthDays.default(26),
        percent: ruleFields.percent.default(100),
        ceilingAmount: ruleFields.ceilingAmount.default(2_000_000),
    })
    .superRefine((data, ctx) => {
        const message = checkRuleDays(data);

        if (message) {
            ctx.addIssue({
                code: "custom",
                path: ["wageDays"],
                message,
            });
        }
    })
    .transform((data) => ({
        ...data,
        minServiceYears: data.minServiceYears ?? (data.contractType === "FIXED_TERM" ? 1 : 5),
    }));

export const updateGratuityRuleSchema = z
    .object(ruleFields)
    .partial()
    .superRefine((data, ctx) => {
        if (!atLeastOne(data)) {
            ctx.addIssue({
                code: "custom",
                message: "Send at least one field to update",
            });
        }

        if (data.wageDays !== undefined && data.monthDays !== undefined) {
            const message = checkRuleDays({
                wageDays: data.wageDays,
                monthDays: data.monthDays,
            });

            if (message) {
                ctx.addIssue({
                    code: "custom",
                    path: ["wageDays"],
                    message,
                });
            }
        }
    });

export const updateGratuityRuleStatusSchema = z.object({
    isActive: z.boolean(),
});

export const getGratuityRulesSchema = z.object({
    search: z.string().trim().optional(),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    contractType: z.enum(CONTRACT_TYPES).optional(),
    configurationId: z.uuid().optional(),

    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    
    sortBy: z.enum(["name", "minServiceYears", "ceilingAmount", "createdAt"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Gratuity Settlements

const settlementFields = {
    employeeId: z.uuid("Select a valid employee"),
    ruleId: z.uuid("Select a valid gratuity rule"),
    exitDate: dateSchema,
    exitReason: z.enum(EXIT_REASONS),
    notes: optionalText(1000).default(null),
};

export const createGratuitySettlementSchema = z.object(settlementFields);

export const updateGratuitySettlementSchema = z
    .object({
        ruleId: settlementFields.ruleId,
        exitDate: settlementFields.exitDate,
        exitReason: settlementFields.exitReason,
        notes: settlementFields.notes,
    })
    .partial()
    .refine(atLeastOne, "Send at least one field to update");

// Preview and Create use the same schema

export const reviewGratuitySettlementSchema = z.discriminatedUnion("action", [
    z.object({
        action: z.literal("APPROVE"),
        comments: optionalText(500),
    }),

    z.object({
        action: z.literal("REJECT"),
        rejectionReason: z.string().trim().min(3, "Rejection reason is required").max(500),
    }),
]);

// Payment Validation - Backend

export const paymentReferenceLength: Record<GratuityPaymentMethod, { min: number; max: number }> = {
    NEFT: { min: 16, max: 16 },
    RTGS: { min: 22, max: 22 },
    IMPS: { min: 12, max: 12 },
    UPI: { min: 12, max: 12 },
    CHEQUE: { min: 6, max: 10 },
    OTHER: { min: 3, max: 100 },
};

export const payGratuitySettlementSchema = z
    .object({
        paidAt: dateSchema.optional(),

        paymentMethod: z.enum(paymentMethods, {
            error: "Please select a payment method.",
        }),

        paymentRef: z
            .string()
            .trim()
            .min(1, "Payment reference is required.")
            .regex(paymentReferenceRegex, "Only letters, numbers, / and - are allowed."),
    })
    .superRefine(({ paymentMethod, paymentRef }, ctx) => {
        const { min, max } = paymentReferenceLength[paymentMethod];

        if (paymentRef.length < min) {
            ctx.addIssue({
                code: "custom",
                path: ["paymentRef"],
                message: `Payment reference must contain at least ${min} characters.`,
            });
        }

        if (paymentRef.length > max) {
            ctx.addIssue({
                code: "custom",
                path: ["paymentRef"],
                message: `Payment reference cannot exceed ${max} characters.`,
            });
        }

        if (paymentMethod === "RTGS" && !rtgsUtrRegex.test(paymentRef.toUpperCase())) {
            ctx.addIssue({
                code: "custom",
                path: ["paymentRef"],
                message: "Enter a valid 22-character RTGS UTR format.",
            });
        }
    });
// Cancel Settlement

export const cancelGratuitySettlementSchema = z.object({
    reason: z.string().trim().min(3, "Cancellation reason is required").max(500),
});

// Get Settlements

export const getGratuitySettlementsSchema = z.object({
    search: z.string().trim().optional(),
    status: z.enum(["ALL", ...SETTLEMENT_STATUSES]).default("ALL"),
    employeeId: z.uuid().optional(),
    ruleId: z.uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z
        .enum(["settlementCode", "exitDate", "payableAmount", "createdAt"])
        .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Payment Form - Frontend

export const makePaySchema = (minDate: string) =>
    z
        .object({
            paidAt: dateSchema
                .refine(
                    (value) => !dayjs(value).isAfter(dayjs(), "day"),
                    "Payment date cannot be in the future.",
                )
                .refine(
                    (value) => !dayjs(value).isBefore(dayjs(minDate), "day"),
                    `Payment date cannot be before ${dayjs(minDate).format("DD MMM YYYY")}.`,
                ),

            paymentMethod: z.enum(paymentMethods, {
                error: "Please select a payment method.",
            }),

            paymentRef: z
                .string()
                .trim()
                .min(1, "Payment reference is required.")
                .regex(paymentReferenceRegex, "Only letters, numbers, / and - are allowed."),
        })
        .superRefine(({ paymentMethod, paymentRef }, ctx) => {
            const { min, max } = paymentReferenceLength[paymentMethod];

            if (paymentRef.length < min) {
                ctx.addIssue({
                    code: "custom",
                    path: ["paymentRef"],
                    message: `Payment reference must contain at least ${min} characters.`,
                });
            }

            if (paymentRef.length > max) {
                ctx.addIssue({
                    code: "custom",
                    path: ["paymentRef"],
                    message: `Payment reference cannot exceed ${max} characters.`,
                });
            }

            if (paymentMethod === "RTGS" && !rtgsUtrRegex.test(paymentRef.toUpperCase())) {
                ctx.addIssue({
                    code: "custom",
                    path: ["paymentRef"],
                    message: "Enter a valid 22-character RTGS UTR format.",
                });
            }

            if (["IMPS", "UPI", "CHEQUE"].includes(paymentMethod) && !/^\d+$/.test(paymentRef)) {
                ctx.addIssue({
                    code: "custom",
                    path: ["paymentRef"],
                    message: "Only numeric digits are allowed.",
                });
            }
        });

// Export Types

export type PayFormValues = z.infer<ReturnType<typeof makePaySchema>>;

export type CreateGratuityRuleInput = z.output<typeof createGratuityRuleSchema>;

export type UpdateGratuityRuleInput = z.output<typeof updateGratuityRuleSchema>;

export type GetGratuityRulesInput = z.output<typeof getGratuityRulesSchema>;

export type CreateGratuitySettlementInput = z.output<typeof createGratuitySettlementSchema>;

export type UpdateGratuitySettlementInput = z.output<typeof updateGratuitySettlementSchema>;

export type ReviewGratuitySettlementInput = z.output<typeof reviewGratuitySettlementSchema>;

export type PayGratuitySettlementInput = z.output<typeof payGratuitySettlementSchema>;

export type GetGratuitySettlementsInput = z.output<typeof getGratuitySettlementsSchema>;

// Exit Reason Options

export const exitReasonOptions = [
    { label: "Resignation", value: "RESIGNATION" },
    { label: "Retirement", value: "RETIREMENT" },
    { label: "Termination", value: "TERMINATION" },
    { label: "Death", value: "DEATH" },
    { label: "Disability", value: "DISABILITY" },
    { label: "Other", value: "OTHER" },
] as const;

// Settlement Status Options

export const settlementStatusOptions = [
    { label: "All Status", value: "ALL", className: "" },
    { label: "Draft", value: "DRAFT", className: "bg-gray-100 text-gray-700" },
    { label: "Submitted", value: "SUBMITTED", className: "bg-yellow-100 text-yellow-700" },
    { label: "Approved", value: "APPROVED", className: "bg-blue-100 text-blue-700" },
    { label: "Paid", value: "PAID", className: "bg-green-100 text-green-700" },
    { label: "Cancelled", value: "CANCELLED", className: "bg-red-100 text-red-700" },
] as const;

// Settlement Form

export const settlementSchema = createGratuitySettlementSchema;

export type SettlementFormValues = z.input<typeof settlementSchema>;

export const settlementDefaults: SettlementFormValues = {
    employeeId: "",
    ruleId: "",
    exitDate: new Date().toISOString().slice(0, 10),
    exitReason: "RESIGNATION",

    notes: "",
};

// Settlement Form to API Payload

export const toSettlementPayload = (
    values: SettlementFormValues,
): CreateGratuitySettlementInput => ({
    employeeId: values.employeeId,
    ruleId: values.ruleId,
    exitDate: values.exitDate,
    exitReason: values.exitReason,

    notes: values.notes?.trim() || null,
});

// Preview Payload

export const toPreviewPayload = (
    values: Partial<SettlementFormValues> | undefined,
): CreateGratuitySettlementInput | null => {
    if (
        !values?.employeeId ||
        !values.ruleId ||
        !values.exitDate ||
        !values.exitReason
    ) {
        return null;
    }

    return {
        employeeId: values.employeeId,
        ruleId: values.ruleId,
        exitDate: values.exitDate,
        exitReason: values.exitReason,
        notes: values.notes?.trim() || null,
    };
};

// Existing Settlement to Form

export const toSettlementForm = (settlement: {
    employeeId: string;
    ruleId: string;
    exitDate: string | Date;
    exitReason: (typeof EXIT_REASONS)[number];
    notes?: string | null;
}): SettlementFormValues => ({
    employeeId: settlement.employeeId,
    ruleId: settlement.ruleId,
    exitDate: new Date(settlement.exitDate).toISOString().slice(0, 10),
    exitReason: settlement.exitReason,
    notes: settlement.notes ?? "",
});

// Reject / Cancel Reason Form

export const reasonSchema = z.object({
    reason: z.string().trim().min(3, "Reason is required").max(500),
});

export type ReasonFormValues = z.infer<typeof reasonSchema>;

