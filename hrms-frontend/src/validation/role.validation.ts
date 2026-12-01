
import { z } from "zod";

// ======================================================
// PERMISSION SCHEMA
// ======================================================

const permissionSchema = z.object({
    moduleId: z.number().int().positive("Invalid module ID"),

    canView: z.boolean(),
    canCreate: z.boolean(),
    canEdit: z.boolean(),
    canDelete: z.boolean(),

    dataScope: z.enum(["OWN", "COMPANY", "ALL"]),
});

// ======================================================
// ROLE SCHEMA
// ======================================================

export const roleSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Role name is required")
        .max(50, "Role name cannot exceed 50 characters"),

    description: z
        .string()
        .trim()
        .max(200, "Description cannot exceed 200 characters"),

    permissions: z
        .array(permissionSchema)
        .min(1, "At least one module permission is required")
        .refine(
            (permissions) =>
                permissions.some(
                    (permission) =>
                        permission.canView ||
                        permission.canCreate ||
                        permission.canEdit ||
                        permission.canDelete
                ),
            {
                message: "At least one permission must be selected",
            }
        ),
});
