import { z } from "zod";

// undefined ko undefined hi rehne do (update me field nahi chhedna), khaali string -> null
const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const optionalText = (max: number) =>
    z.string().trim().max(max).nullish().transform(blankToNull);

const dateSchema = z.iso.date("Enter a valid date");

const MAX_AMOUNT = 999_999_999_999; // Decimal(14, 2) ki limit

const COVERAGE_TYPES = ["INDIVIDUAL", "FAMILY_FLOATER", "FAMILY_INDIVIDUAL"] as const;
const EMPLOYEE_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"] as const;

// =============================================================================
// Fields (defaults yahan nahi, warna PATCH me bhi lag jate hain)
// =============================================================================

const planFields = {
    providerId: z.uuid("Select a valid provider"),
    name: z.string().trim().min(2, "Plan name is required").max(150),
    description: optionalText(1000),

    coverageAmount: z
        .number("Coverage amount is required")
        .positive("Coverage amount must be greater than 0")
        .max(MAX_AMOUNT, "Amount is too large"),
    premiumPerEmployee: z
        .number("Premium is required")
        .min(0, "Premium cannot be negative")
        .max(MAX_AMOUNT, "Amount is too large"),
    premiumFrequency: z.enum(["MONTHLY", "QUARTERLY", "ANNUAL", "ONE_TIME"]),
    currency: z
        .string()
        .trim()
        .length(3, "Enter a 3-letter currency code")
        .transform((value) => value.toUpperCase()),
    employerSharePercent: z
        .number("Employer share is required")
        .min(0, "Employer share cannot be negative")
        .max(100, "Percentage cannot exceed 100"),

    policyStartDate: dateSchema,
    policyEndDate: dateSchema,
    waitingPeriodDays: z.number().int().min(0).max(365),

    minTenureDays: z.number().int().min(0).max(3650),
    eligibleEmployeeTypes: z
        .array(z.enum(EMPLOYEE_TYPES))
        .min(1, "Select at least one employee type")
        .transform((types) => [...new Set(types)]),

    coverageType: z.enum(COVERAGE_TYPES),
    coversSpouse: z.boolean(),
    coversChildren: z.boolean(),
    coversParents: z.boolean(),
    maxSpouse: z.number().int().min(0).max(1, "A plan covers one spouse"),
    maxChildren: z.number().int().min(0).max(10, "Maximum 10 children"),
    maxParents: z.number().int().min(0).max(4, "Maximum 4 parents"),
};

// =============================================================================
// Business rules (create aur update dono yahi use karte hain)
// =============================================================================

export interface PlanRuleInput {
    coverageType: (typeof COVERAGE_TYPES)[number];
    coversSpouse: boolean;
    coversChildren: boolean;
    coversParents: boolean;
    maxSpouse: number;
    maxChildren: number;
    maxParents: number;
    policyStartDate?: string | undefined;
    policyEndDate?: string | undefined;
}

export const checkPlanRules = (plan: PlanRuleInput) => {
    const issues: { path: string; message: string }[] = [];

    if (plan.policyStartDate && plan.policyEndDate && plan.policyEndDate <= plan.policyStartDate) {
        issues.push({ path: "policyEndDate", message: "Policy end date must be after the start date" });
    }

    const family = [
        { covers: "coversSpouse", max: "maxSpouse", label: "spouse" },
        { covers: "coversChildren", max: "maxChildren", label: "children" },
        { covers: "coversParents", max: "maxParents", label: "parents" },
    ] as const;

    for (const { covers, max, label } of family) {
        if (plan.coverageType === "INDIVIDUAL" && plan[covers]) {
            issues.push({ path: covers, message: "Individual plans cannot cover dependents" });
        }
        if (plan[covers] && plan[max] < 1) {
            issues.push({ path: max, message: `Enter at least 1 for ${label}` });
        }
        if (!plan[covers] && plan[max] > 0) {
            issues.push({ path: max, message: `Enable ${label} coverage first` });
        }
    }

    return issues;
};

// =============================================================================
// Schemas
// =============================================================================

// Create me defaults aur rules. Naye plan ki code (PLN-0001) aur isActive backend sambhalta hai
export const createBenefitPlanSchema = z
    .object({
        ...planFields,
        currency: planFields.currency.default("INR"),
        waitingPeriodDays: planFields.waitingPeriodDays.default(0),
        minTenureDays: planFields.minTenureDays.default(0),
        coversSpouse: planFields.coversSpouse.default(false),
        coversChildren: planFields.coversChildren.default(false),
        coversParents: planFields.coversParents.default(false),
        maxSpouse: planFields.maxSpouse.default(0),
        maxChildren: planFields.maxChildren.default(0),
        maxParents: planFields.maxParents.default(0),
    })
    .superRefine((data, ctx) => {
        for (const issue of checkPlanRules(data)) {
            ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
        }
    });

// Update me koi default nahi. Rules service me purane plan ke saath mila ke check hote hain
export const updateBenefitPlanSchema = z
    .object(planFields)
    .partial()
    .refine(
        (data) => Object.values(data).some((value) => value !== undefined),
        "Send at least one field to update",
    );

export const updateBenefitPlanStatusSchema = z.object({
    isActive: z.boolean(),
});

export const benefitPlanIdSchema = z.object({
    id: z.uuid("Invalid benefit plan ID"),
});

export const getBenefitPlansSchema = z.object({
    search: z.string().trim().optional(),
    providerId: z.uuid().optional(),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    coverageType: z.enum(COVERAGE_TYPES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z
        .enum(["name", "code", "coverageAmount", "premiumPerEmployee", "createdAt"])
        .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateBenefitPlanInput = z.output<typeof createBenefitPlanSchema>;
export type UpdateBenefitPlanInput = z.output<typeof updateBenefitPlanSchema>;
export type GetBenefitPlansInput = z.output<typeof getBenefitPlansSchema>;