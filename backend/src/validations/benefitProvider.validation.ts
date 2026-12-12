import { z } from "zod";
import { isValidPhoneNumber } from "libphonenumber-js";

const blankToNull = (value: string | null | undefined) =>
    value === undefined ? undefined : value || null;

const optionalText = (max: number) =>
    z.string().trim().max(max).nullish().transform(blankToNull);

const optionalFormat = (format: z.ZodType, message: string) =>
    z
        .string()
        .trim()
        .refine(
            (value) => value === "" || format.safeParse(value).success,
            message,
        )
        .nullish()
        .transform(blankToNull);

const optionalPhone = z
    .string()
    .trim()
    .refine(
        (value) => value === "" || isValidPhoneNumber(value),
        "Enter a valid phone number with country code",
    )
    .nullish()
    .transform(blankToNull);

export const createBenefitProviderSchema = z.object({
    name: z.string().trim().min(2, "Provider name is required").max(150),
    providerType: z.enum(["INSURANCE_COMPANY", "TPA", "BROKER"]),
    contactPerson: optionalText(100),
    email: optionalFormat(z.email(), "Enter a valid email address"),
    phone: optionalPhone,
    website: optionalFormat(z.url(), "Enter a valid website URL"),
    address: optionalText(500),
    countryCode: optionalFormat(
        z.string().regex(/^[A-Za-z]{2}$/),
        "Use a 2-letter country code",
    ).transform((value) =>
        value == null ? value : value.toUpperCase(),
    ),
    notes: optionalText(1000),
});

export const updateBenefitProviderSchema = createBenefitProviderSchema
    .partial()
    .refine(
        (data) => Object.values(data).some((value) => value !== undefined),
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
    providerType: z.enum(["INSURANCE_COMPANY", "TPA", "BROKER"]).optional(),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(["name", "code", "providerType", "createdAt"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateBenefitProviderInput = z.infer<typeof createBenefitProviderSchema>;
export type UpdateBenefitProviderInput = z.infer<typeof updateBenefitProviderSchema>;
export type GetBenefitProvidersInput = z.infer<typeof getBenefitProvidersSchema>;