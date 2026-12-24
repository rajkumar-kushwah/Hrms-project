
import { z } from "zod";

const CONFIGURATION_TYPES = ["LIMITED", "UNLIMITED"] as const;

const dateSchema = z.iso.date("Enter a valid date");

const optionalDate = z
    .union([dateSchema, z.literal(""), z.null()])
    .optional()
    .transform((value) => value === "" ? null : value);

const configurationFields = {
    name: z.string()
        .trim()
        .min(2, "Configuration name is required")
        .max(150, "Configuration name cannot exceed 150 characters"),

    contractType: z.enum(CONFIGURATION_TYPES),

    startDate: optionalDate,

    endDate: optionalDate,
};

const validateConfigurationDates = (
    data: {
        contractType: "LIMITED" | "UNLIMITED";
        startDate?: string | null;
        endDate?: string | null;
    },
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
    }

    if (
        data.startDate &&
        data.endDate &&
        data.endDate < data.startDate
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["endDate"],
            message: "End date cannot be before start date",
        });
    }
};

// Create

export const createGratuityConfigurationSchema = z
    .object(configurationFields)
    .superRefine(validateConfigurationDates);

// Update

export const updateGratuityConfigurationSchema = z
    .object(configurationFields)
    .partial()
    .superRefine((data, ctx) => {
        if (!Object.values(data).some((value) => value !== undefined)) {
            ctx.addIssue({
                code: "custom",
                message: "Send at least one field to update",
            });
        }

        if (
            data.startDate &&
            data.endDate &&
            data.endDate < data.startDate
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["endDate"],
                message: "End date cannot be before start date",
            });
        }
    });

// Status

export const updateGratuityConfigurationStatusSchema = z.object({
    isActive: z.boolean(),
});

// List filters

export const getGratuityConfigurationsSchema = z.object({
    search: z.string().trim().optional(),

    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),

    contractType: z.enum(CONFIGURATION_TYPES).optional(),

    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),

    sortBy: z.enum(["name", "contractType", "createdAt"]).default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Export types

export type CreateGratuityConfigurationInput =
    z.output<typeof createGratuityConfigurationSchema>;

export type UpdateGratuityConfigurationInput =
    z.output<typeof updateGratuityConfigurationSchema>;

export type GetGratuityConfigurationsInput =
    z.output<typeof getGratuityConfigurationsSchema>;

// Form defaults

export type ConfigurationFormValues =
    z.input<typeof createGratuityConfigurationSchema>;

export const configurationDefaults: ConfigurationFormValues = {
    name: "",
    contractType: "UNLIMITED",
    startDate: null,
    endDate: null,
};
