
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import type { GratuityRule } from "@/types/Gratuity.types";

import {
    createGratuityRuleSchema,
    type CreateGratuityRuleInput,
} from "@/validation/gratuity.validation";

interface Props {
    configurationId: string;
    rule: GratuityRule | null;
    onSave: (payload: CreateGratuityRuleInput) => void;
    onCancel: () => void;
    isSaving: boolean;
}

type ContractType = "PERMANENT" | "FIXED_TERM";

type RuleFormInput = z.input<typeof createGratuityRuleSchema>;

const getDefaultValues = (configurationId: string): RuleFormInput => ({
    configurationId,
    name: "",
    contractType: "PERMANENT",
    minServiceYears: 5,
    wageDays: 15,
    monthDays: 26,
    percent: 100,
    ceilingAmount: 2_000_000,
});

export function GratuityRuleForm({
    configurationId,
    rule,
    onSave,
    onCancel,
    isSaving,
}: Props) {
    const {
        register,
        handleSubmit,
        setValue,
        watch,
        reset,
        formState: { errors, isDirty },
    } = useForm<RuleFormInput, unknown, CreateGratuityRuleInput>({
        resolver: zodResolver(createGratuityRuleSchema),
        defaultValues: getDefaultValues(configurationId),
        mode: "onTouched",
        reValidateMode: "onChange",
    });

    const contractType = watch("contractType");

    useEffect(() => {
        if (rule) {
            reset({
                configurationId: rule.configurationId,
                name: rule.name,
                contractType: rule.contractType,
                minServiceYears: rule.minServiceYears,
                wageDays: rule.wageDays,
                monthDays: rule.monthDays,
                percent: rule.percent,
                ceilingAmount: rule.ceilingAmount,
            });
            return;
        }

        reset(getDefaultValues(configurationId));
    }, [configurationId, rule, reset]);

    const handleContractChange = (value: ContractType) => {
        setValue("contractType", value, {
            shouldDirty: true,
            shouldTouch: true,
            shouldValidate: true,
        });

        setValue("minServiceYears", value === "PERMANENT" ? 5 : 1, {
            shouldDirty: true,
            shouldTouch: true,
            shouldValidate: true,
        });
    };

    const submitForm = (values: CreateGratuityRuleInput) => {
        onSave({
            ...values,
            configurationId,
        });
    };

    return (
        <form onSubmit={handleSubmit(submitForm)} className="space-y-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="name">Rule Name *</Label>
                    <Input
                        id="name"
                        placeholder="Enter gratuity rule name"
                        aria-invalid={!!errors.name}
                        {...register("name")}
                    />
                    {errors.name?.message && (
                        <p className="text-xs text-destructive">
                            {errors.name.message}
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="contractType">Contract Type *</Label>
                    <Select
                        value={contractType ?? "PERMANENT"}
                        onValueChange={(value) =>
                            handleContractChange(value as ContractType)
                        }
                    >
                        <SelectTrigger id="contractType">
                            <SelectValue placeholder="Select contract type" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="PERMANENT">Permanent</SelectItem>
                            <SelectItem value="FIXED_TERM">Fixed Term</SelectItem>
                        </SelectContent>
                    </Select>
                    {errors.contractType?.message && (
                        <p className="text-xs text-destructive">
                            {errors.contractType.message}
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="minServiceYears">Minimum Service (Years) *</Label>
                    <Input
                        id="minServiceYears"
                        type="number"
                        min={0}
                        step="0.01"
                        aria-invalid={!!errors.minServiceYears}
                        {...register("minServiceYears", { valueAsNumber: true })}
                    />
                    {errors.minServiceYears?.message && (
                        <p className="text-xs text-destructive">
                            {errors.minServiceYears.message}
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="wageDays">Employee Wage Days *</Label>
                    <Input
                        id="wageDays"
                        type="number"
                        min={1}
                        step="1"
                        aria-invalid={!!errors.wageDays}
                        {...register("wageDays", { valueAsNumber: true })}
                    />
                    {errors.wageDays?.message && (
                        <p className="text-xs text-destructive">
                            {errors.wageDays.message}
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="monthDays">Working Days Per Month *</Label>
                    <Input
                        id="monthDays"
                        type="number"
                        min={1}
                        step="1"
                        aria-invalid={!!errors.monthDays}
                        {...register("monthDays", { valueAsNumber: true })}
                    />
                    {errors.monthDays?.message && (
                        <p className="text-xs text-destructive">
                            {errors.monthDays.message}
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="percent">Gratuity Percentage (%) *</Label>
                    <Input
                        id="percent"
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        aria-invalid={!!errors.percent}
                        {...register("percent", { valueAsNumber: true })}
                    />
                    {errors.percent?.message && (
                        <p className="text-xs text-destructive">
                            {errors.percent.message}
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="ceilingAmount">Maximum Gratuity Ceiling (₹) *</Label>
                    <Input
                        id="ceilingAmount"
                        type="number"
                        min={0}
                        step="0.01"
                        aria-invalid={!!errors.ceilingAmount}
                        {...register("ceilingAmount", { valueAsNumber: true })}
                    />
                    {errors.ceilingAmount?.message && (
                        <p className="text-xs text-destructive">
                            {errors.ceilingAmount.message}
                        </p>
                    )}
                </div>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-sm font-medium">Calculation Formula</p>
                <p className="mt-1 text-xs text-muted-foreground">
                    Gratuity = Wage Base × (Wage Days ÷ Month Days) ×
                    Counted Service Years × Percentage
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                    The payable amount is limited by the configured maximum ceiling.
                </p>
            </div>

            <div className="flex justify-end gap-2 border-t pt-4">
                <Button
                    type="button"
                    variant="outline"
                    onClick={onCancel}
                    disabled={isSaving}
                >
                    Cancel
                </Button>

                <Button
                    type="submit"
                    variant="add"
                    disabled={isSaving || (Boolean(rule) && !isDirty)}
                >
                    {isSaving
                        ? "Saving..."
                        : rule
                          ? "Update Rule"
                          : "Create Rule"}
                </Button>
            </div>
        </form>
    );
}
