
import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";

const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const nameRegex = /^[\p{L}]+(?:\s+[\p{L}]+)*$/u;

const optionalText = (min: number, max: number, field: string) =>
    z.string()
        .trim()
        .max(max, `${field} must not exceed ${max} characters`)
        .refine(
            (value) => value === "" || value.length >= min,
            `${field} must be at least ${min} characters`,
        )
        .nullish()
        .transform(blankToNull);

const optionalName = (field: string, max: number) =>
    z.string()
        .trim()
        .max(max, `${field} must not exceed ${max} characters`)
        .refine(
            (value) =>
                value === "" ||
                (value.length >= 2 && nameRegex.test(value)),
            `${field} must contain at least 2 characters and only letters and spaces`,
        )
        .nullish()
        .transform(blankToNull);

const optionalFormat = (format: z.ZodType, message: string) =>
    z.string()
        .trim()
        .refine(
            (value) => value === "" || format.safeParse(value).success,
            message,
        )
        .nullish()
        .transform(blankToNull);

const optionalPhone = z.string()
    .trim()
    .refine(
        (value) => value === "" || isValidPhoneNumber(value),
        "Enter a valid phone number with country code",
    )
    .nullish()
    .transform(blankToNull);

export const createBenefitProviderSchema = z.object({
    name: z.string()
        .trim()
        .min(2, "Provider name must be at least 2 characters")
        .max(150, "Provider name must not exceed 150 characters"),

    providerType: z.enum([
        "INSURANCE_COMPANY",
        "TPA",
        "BROKER",
    ]),

    contactPerson: optionalName("Contact Person", 100),

    email: optionalFormat(
        z.email(),
        "Enter a valid email address",
    ),

    phone: optionalPhone,

    website: optionalFormat(
        z.url(),
        "Enter a valid website URL",
    ),

    address: optionalText(3, 255, "Address"),

    city: optionalName("City", 100),

    countryCode: optionalFormat(
        z.string().regex( /^[A-Za-z]{2}$/, "Use a valid 2-letter country code",
        ),
        "Use a valid 2-letter country code",
    ).transform((value) =>
        value == null ? value : value.toUpperCase(),
    ),

    notes: optionalText(0, 1000, "Notes"),
});

export const updateBenefitProviderSchema =
    createBenefitProviderSchema
        .partial()
        .refine(
            (data) =>
                Object.values(data).some(
                    (value) => value !== undefined,
                ),
            "Send at least one field to update",
        );

export const updateBenefitProviderStatusSchema = z.object({
    isActive: z.boolean(),
});

export const benefitProviderIdSchema = z.object({
    id: z.uuid("Invalid provider ID"),
});

export const getBenefitProvidersSchema = z.object({
    search: z.string().trim().optional(),

    providerType: z.enum([
        "INSURANCE_COMPANY",
        "TPA",
        "BROKER",
    ]).optional(),

    status: z.enum([
        "ALL",
        "ACTIVE",
        "INACTIVE",
    ]).default("ALL"),

    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),

    sortBy: z.enum([
        "name",
        "code",
        "providerType",
        "createdAt",
    ]).default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateBenefitProviderInput =
    z.output<typeof createBenefitProviderSchema>;

export type UpdateBenefitProviderInput =
    z.output<typeof updateBenefitProviderSchema>;

export type GetBenefitProvidersInput =
    z.infer<typeof getBenefitProvidersSchema>;
