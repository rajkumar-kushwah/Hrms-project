
import { z } from "zod";

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .nullish()
        .transform((value) => value || null);

const positiveAmount = (message: string) =>
    z.coerce.number<number>().positive(message);

const percentage = (message: string) =>
    z.coerce
        .number<number>()
        .min(0, message)
        .max(100, "Percentage cannot exceed 100");

const dateSchema = z.iso.date("Enter a valid date");

const benefitPlanFields = {
    providerId: z.uuid("Select a valid provider"),

    name: z.string().trim().min(2, "Plan name is required").max(150),
    description: optionalText(1000),

    coverageAmount: positiveAmount(
        "Coverage amount must be greater than 0",
    ),
    premiumPerEmployee: positiveAmount(
        "Premium must be greater than 0",
    ),

    premiumFrequency: z.enum([
        "MONTHLY",
        "QUARTERLY",
        "ANNUAL",
        "ONE_TIME",
    ]),

    currency: z
        .string()
        .trim()
        .length(3, "Enter a 3-letter currency code")
        .transform((value) => value.toUpperCase())
        .default("INR"),

    policyStartDate: dateSchema,
    policyEndDate: dateSchema,

    waitingPeriodDays: z.coerce.number<number>().int().min(0).default(0),

    employerSharePercent: percentage(
        "Employer share cannot be negative",
    ),

    minTenureDays: z.coerce.number<number>().int().min(0).default(0),

    eligibleEmployeeTypes: z
        .array(
            z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"]),
        )
        .min(1, "Select at least one employee type"),

    coversSpouse: z.boolean().default(false),
    coversChildren: z.boolean().default(false),
    coversParents: z.boolean().default(false),

    maxChildren: z.coerce.number<number>().int().min(0).default(0),

    coverageType: z.enum([
        "INDIVIDUAL",
        "FAMILY_FLOATER",
        "FAMILY_INDIVIDUAL",
    ]),

    maxSpouse: z.coerce.number<number>().int().min(0).default(0),
    maxParents: z.coerce.number<number>().int().min(0).default(0),

    isActive: z.boolean().default(true),
};

const createBenefitPlanBaseSchema = z.object(benefitPlanFields);

export const createBenefitPlanSchema =
    createBenefitPlanBaseSchema.refine(
        (data) => data.policyEndDate >= data.policyStartDate,
        {
            message: "Policy end date must be after or equal to start date",
            path: ["policyEndDate"],
        },
    );

export const updateBenefitPlanSchema = z
    .object(benefitPlanFields)
    .partial()
    .superRefine((data, ctx) => {
        if (
            data.policyStartDate &&
            data.policyEndDate &&
            data.policyEndDate < data.policyStartDate
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Policy end date must be after or equal to start date",
                path: ["policyEndDate"],
            });
        }

        if (
            Object.values(data).every((value) => value === undefined)
        ) {
            ctx.addIssue({
                code: "custom",
                message: "Send at least one field to update",
            });
        }
    });

export const benefitPlanIdSchema = z.object({
    id: z.uuid("Invalid benefit plan ID"),
});

export const updateBenefitPlanStatusSchema = z.object({
    isActive: z.boolean(),
});

export const getBenefitPlansSchema = z.object({
    search: z.string().trim().optional(),
    providerId: z.uuid().optional(),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),

    coverageType: z
        .enum(["INDIVIDUAL", "FAMILY_FLOATER", "FAMILY_INDIVIDUAL"])
        .optional(),

    page: z.coerce.number<number>().int().min(1).default(1),
    limit: z.coerce.number<number>().int().min(1).max(100).default(10),

    sortBy: z
        .enum([
            "name",
            "code",
            "coverageAmount",
            "premiumPerEmployee",
            "createdAt",
        ])
        .default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Form input types (React Hook Form)
export type CreateBenefitPlanFormValues = z.input<
    typeof createBenefitPlanSchema
>;

// API payload types (validated Zod output)
export type CreateBenefitPlanInput = z.output<
    typeof createBenefitPlanSchema
>;

export type UpdateBenefitPlanInput = z.output<
    typeof updateBenefitPlanSchema
>;

export type GetBenefitPlansInput = z.output<
    typeof getBenefitPlansSchema
>;

export type UpdateBenefitPlanStatusInput = z.output<
    typeof updateBenefitPlanStatusSchema
>;
