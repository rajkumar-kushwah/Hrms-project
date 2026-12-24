import { z } from "zod";

const salaryFieldSchema = z.string().refine(
    (value) => {
        if (!value.trim()) return true;

        const salary = Number(value);

        return (
            Number.isFinite(salary) &&
            salary >= 0 &&
            salary <= 100000000
        );
    },
    {
        message: "Salary must be a valid amount between 0 and 100000000",
    },
);

export const proposedUpgradeDataSchema = z.object({
    designation: z.string()
        .refine(
            (value) => !value.trim() || value.trim().length >= 2,
            "Designation must be at least 2 characters",
        )
        .refine(
            (value) => !value.trim() || value.trim().length <= 100,
            "Designation must not exceed 100 characters",
        ),

    grossSalary: salaryFieldSchema,
    basicSalary: salaryFieldSchema,
    dearnessAllowance: salaryFieldSchema,

    categoryId: z.string(),
});

export const initiateUpgradeSchema = z.object({
    selectedEmployeeId: z.string().min(1, "Please select an employee"),
    upgradeType: z.string().min(1, "Please select an upgrade type"),
    effectiveDate: z.string().min(1, "Effective date is required"),

    proposedData: proposedUpgradeDataSchema,

    reason: z.string()
        .trim()
        .min(1, "Reason is required")
        .max(1000, "Reason cannot exceed 1000 characters"),

    remarks: z.string()
        .max(2000, "Remarks cannot exceed 2000 characters"),
});

export type InitiateUpgradeFormValues = z.infer<
    typeof initiateUpgradeSchema
>;