
import dayjs from "dayjs";
import { z } from "zod";

const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const optionalText = (max: number) =>
    z.string().trim().max(max).nullish().transform(blankToNull);

const dateSchema = z.iso.date("Enter a valid date");

export const dependentSchema = z.object({
    firstName: z
        .string()
        .trim()
        .min(2, "First name is required")
        .max(100, "First name cannot exceed 100 characters"),

    lastName: optionalText(100),

    relationship: z.enum([
        "SPOUSE",
        "CHILD",
        "FATHER",
        "MOTHER",
        "FATHER_IN_LAW",
        "MOTHER_IN_LAW",
        "OTHER",
    ]),

    dateOfBirth: dateSchema.refine(
        (value) => !dayjs(value).isAfter(dayjs(), "day"),
        "Date of birth cannot be in the future",
    ),

    gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullish(),

    isCovered: z.boolean().default(true),
});

export const createBenefitEnrollmentSchema = z
    .object({
        employeeId: z.uuid("Select a valid employee"),

        planId: z.uuid("Select a valid benefit plan"),

        enrollmentType: z
            .enum([
                "NEW_HIRE",
                "OPEN_ENROLLMENT",
                "LIFE_EVENT",
                "ADMIN_ENROLLMENT",
            ])
            .default("ADMIN_ENROLLMENT"),

        enrollmentDate: dateSchema.optional(),

        effectiveDate: dateSchema,

        endDate: dateSchema.nullish(),

        notes: optionalText(1000),

        dependents: z
            .array(dependentSchema)
            .max(10, "Maximum 10 dependents are allowed")
            .default([]),
    })
    .superRefine((data, ctx) => {
        if (data.endDate && data.endDate < data.effectiveDate) {
            ctx.addIssue({
                code: "custom",
                path: ["endDate"],
                message:
                    "End date must be after or equal to effective date",
            });
        }

        if (
            data.enrollmentDate &&
            data.effectiveDate < data.enrollmentDate
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["effectiveDate"],
                message:
                    "Coverage cannot start before the enrollment date",
            });
        }
    });

export const updateBenefitEnrollmentSchema = z
    .object({
        effectiveDate: dateSchema.optional(),

        endDate: dateSchema.nullish(),

        notes: optionalText(1000),

        dependents: z
            .array(dependentSchema)
            .max(10, "Maximum 10 dependents are allowed")
            .optional(),
    })
    .refine(
        (data) =>
            Object.values(data).some(
                (value) => value !== undefined,
            ),
        "Send at least one field to update",
    );

export const reviewBenefitEnrollmentSchema = z.discriminatedUnion(
    "action",
    [
        z.object({
            action: z.literal("APPROVE"),
            comments: optionalText(500),
        }),

        z.object({
            action: z.literal("REJECT"),
            rejectionReason: z
                .string()
                .trim()
                .min(3, "Rejection reason is required")
                .max(500, "Rejection reason cannot exceed 500 characters"),
        }),
    ],
);

export const cancelBenefitEnrollmentSchema = z.object({
    reason: z
        .string()
        .trim()
        .min(3, "Cancellation reason is required")
        .max(500, "Reason cannot exceed 500 characters"),
});

export const benefitEnrollmentIdSchema = z.object({
    id: z.uuid("Invalid enrollment ID"),
});

export const getBenefitEnrollmentsSchema = z.object({
    search: z.string().trim().optional(),

    employeeId: z.uuid().optional(),

    planId: z.uuid().optional(),

    status: z
        .enum([
            "ALL",
            "DRAFT",
            "PENDING",
            "ACTIVE",
            "REJECTED",
            "CANCELLED",
            "EXPIRED",
        ])
        .default("ALL"),

    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),

    sortBy: z
        .enum([
            "enrollmentCode",
            "enrollmentDate",
            "effectiveDate",
            "createdAt",
        ])
        .default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Input types: React Hook Form ke liye
export type CreateBenefitEnrollmentFormValues = z.input<
    typeof createBenefitEnrollmentSchema
>;

export type UpdateBenefitEnrollmentFormValues = z.input<
    typeof updateBenefitEnrollmentSchema
>;

// Output types: validated API payload ke liye
export type DependentInput = z.output<typeof dependentSchema>;

export type CreateBenefitEnrollmentInput = z.output<
    typeof createBenefitEnrollmentSchema
>;

export type UpdateBenefitEnrollmentInput = z.output<
    typeof updateBenefitEnrollmentSchema
>;

export type ReviewBenefitEnrollmentInput = z.output<
    typeof reviewBenefitEnrollmentSchema
>;

export type CancelBenefitEnrollmentInput = z.output<
    typeof cancelBenefitEnrollmentSchema
>;

export type GetBenefitEnrollmentsInput = z.output<
    typeof getBenefitEnrollmentsSchema
>;
