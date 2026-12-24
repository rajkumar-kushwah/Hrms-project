import { z } from "zod";

// undefined ko undefined hi rehne do (update me field nahi chhedna), khaali string -> null
const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const optionalText = (max: number) => z.string().trim().max(max).nullish().transform(blankToNull);

const dateSchema = z.iso.date("Enter a valid date");

const atLeastOne = (data: object) => Object.values(data).some((value) => value !== undefined);

const MAX_AMOUNT = 999_999_999_999; // Decimal(14, 2) ki limit

const CONTRACT_TYPES = ["PERMANENT", "FIXED_TERM"] as const;
const EXIT_REASONS = ["RESIGNATION", "RETIREMENT", "TERMINATION", "DEATH", "DISABILITY", "OTHER"] as const;
const SETTLEMENT_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "PAID", "CANCELLED"] as const;

export const benefitIdSchema = z.object({ id: z.uuid("Invalid ID") });

// =============================================================================
// Rules (defaults yahan nahi, warna PATCH me bhi lag jate hain)
// =============================================================================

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
        minServiceYears: ruleFields.minServiceYears.optional(), // na diya to permanent 5, fixed-term 1
        wageDays: ruleFields.wageDays.default(15),
        monthDays: ruleFields.monthDays.default(26),
        percent: ruleFields.percent.default(100),
        ceilingAmount: ruleFields.ceilingAmount.default(2_000_000),
    })
    .superRefine((data, ctx) => {
        const message = checkRuleDays(data);
        if (message) ctx.addIssue({ code: "custom", path: ["wageDays"], message });
    })
    .transform((data) => ({
        ...data,
        minServiceYears: data.minServiceYears ?? (data.contractType === "FIXED_TERM" ? 1 : 5),
    }));

export const updateGratuityRuleSchema = z
    .object(ruleFields)
    .partial()
    .refine(atLeastOne, "Send at least one field to update");

export const updateGratuityRuleStatusSchema = z.object({ isActive: z.boolean() });

export const getGratuityRulesSchema = z.object({
    configurationId: z.uuid().optional(),
    search: z.string().trim().optional(),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    contractType: z.enum(CONTRACT_TYPES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(["name", "minServiceYears", "ceilingAmount", "createdAt"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// =============================================================================
// Settlements
// =============================================================================
// Gratuity Settlements

const settlementFields = {
    employeeId: z.uuid("Select a valid employee"),

    ruleId: z.uuid("Select a valid gratuity rule"),

    exitDate: dateSchema,

    exitReason: z.enum(EXIT_REASONS),

    notes: optionalText(1000).default(null),
};

export const createGratuitySettlementSchema =
    z.object(settlementFields);

export const updateGratuitySettlementSchema = z
    .object({
        ruleId: settlementFields.ruleId,
        exitDate: settlementFields.exitDate,
        exitReason: settlementFields.exitReason,
        notes: settlementFields.notes,
    })
    .partial()
    .refine(atLeastOne, "Send at least one field to update",);


export const reviewGratuitySettlementSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("APPROVE"), comments: optionalText(500) }),
    z.object({
        action: z.literal("REJECT"),
        rejectionReason: z.string().trim().min(3, "Rejection reason is required").max(500),
    }),
]);

export const payGratuitySettlementSchema = z.object({
    paymentRef: optionalText(100),
    paidAt: dateSchema.optional(), // na diya to aaj
});

export const cancelGratuitySettlementSchema = z.object({
    reason: z.string().trim().min(3, "Cancellation reason is required").max(500),
});

export const getGratuitySettlementsSchema = z.object({
    search: z.string().trim().optional(),
    status: z.enum(["ALL", ...SETTLEMENT_STATUSES]).default("ALL"),
    employeeId: z.uuid().optional(),
    ruleId: z.uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(["settlementCode", "exitDate", "payableAmount", "createdAt"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateGratuityRuleInput = z.output<typeof createGratuityRuleSchema>;
export type UpdateGratuityRuleInput = z.output<typeof updateGratuityRuleSchema>;
export type GetGratuityRulesInput = z.output<typeof getGratuityRulesSchema>;
export type CreateGratuitySettlementInput = z.output<typeof createGratuitySettlementSchema>;
export type UpdateGratuitySettlementInput = z.output<typeof updateGratuitySettlementSchema>;
export type ReviewGratuitySettlementInput = z.output<typeof reviewGratuitySettlementSchema>;
export type PayGratuitySettlementInput = z.output<typeof payGratuitySettlementSchema>;
export type GetGratuitySettlementsInput = z.output<typeof getGratuitySettlementsSchema>;






const CONFIGURATION_CONTRACT_TYPES = ["LIMITED", "UNLIMITED"] as const;

const configurationFields = {
    name: z.string().trim().min(2, "Configuration name is required").max(150),
    contractType: z.enum(CONFIGURATION_CONTRACT_TYPES),
    startDate: dateSchema.nullable().optional(),
    endDate: dateSchema.nullable().optional(),
};

const validateConfigurationDates = (
    data: z.output<z.ZodObject<typeof configurationFields>>,
    ctx: z.RefinementCtx,
) => {
    if (data.contractType === "LIMITED") {
        if (!data.startDate) {
            ctx.addIssue({
                code: "custom",
                path: ["startDate"],
                message: "Start date is required for limited configuration",
            });
        }

        if (!data.endDate) {
            ctx.addIssue({
                code: "custom",
                path: ["endDate"],
                message: "End date is required for limited configuration",
            });
        }

        if (data.startDate && data.endDate && data.endDate < data.startDate) {
            ctx.addIssue({
                code: "custom",
                path: ["endDate"],
                message: "End date cannot be before start date",
            });
        }
    }
};

export const createGratuityConfigurationSchema = z
    .object(configurationFields)
    .superRefine(validateConfigurationDates);

export const updateGratuityConfigurationSchema = z
    .object(configurationFields)
    .partial()
    .refine(atLeastOne, "Send at least one field to update");

export const updateGratuityConfigurationStatusSchema = z.object({
    isActive: z.boolean(),
});

export const getGratuityConfigurationsSchema = z.object({
    search: z.string().trim().optional(),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    contractType: z.enum(CONFIGURATION_CONTRACT_TYPES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(["name", "contractType", "createdAt"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateGratuityConfigurationInput =
    z.output<typeof createGratuityConfigurationSchema>;

export type UpdateGratuityConfigurationInput =
    z.output<typeof updateGratuityConfigurationSchema>;

export type GetGratuityConfigurationsInput =
    z.output<typeof getGratuityConfigurationsSchema>;
