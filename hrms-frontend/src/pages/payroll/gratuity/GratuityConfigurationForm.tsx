
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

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

import type {
    GratuityConfiguration,
} from "@/types/gratuityConfiguration.types";

import {
    createGratuityConfigurationSchema,
    type CreateGratuityConfigurationInput,
    type ConfigurationFormValues,
} from "@/validation/gratuityConfiguration.validation";

interface Props {
    configuration: GratuityConfiguration | null;
    onSave: (payload: CreateGratuityConfigurationInput) => void;
    onCancel: () => void;
    isSaving: boolean;
}

const defaultValues: ConfigurationFormValues = {
    name: "",
    contractType: "UNLIMITED",
    startDate: "",
    endDate: "",
};

export function GratuityConfigurationForm({
    configuration,
    onSave,
    onCancel,
    isSaving,
}: Props) {
    const {
        register,
        handleSubmit,
        reset,
        setValue,
        control,
        formState: { errors, isDirty },
    } = useForm<
        ConfigurationFormValues,
        unknown,
        CreateGratuityConfigurationInput
    >({
        resolver: zodResolver(createGratuityConfigurationSchema),
        defaultValues,
        mode: "onTouched",
        reValidateMode: "onChange",
    });

    const contractType = useWatch({
        control,
        name: "contractType",
    });

    useEffect(() => {
        if (!configuration) {
            reset(defaultValues);
            return;
        }

        reset({
            name: configuration.name,
            contractType: configuration.contractType,
            startDate: configuration.startDate?.slice(0, 10) ?? "",
            endDate: configuration.endDate?.slice(0, 10) ?? "",
        });
    }, [configuration, reset]);

    const handleContractTypeChange = (
        value: "LIMITED" | "UNLIMITED",
    ) => {
        setValue("contractType", value, {
            shouldDirty: true,
            shouldTouch: true,
            shouldValidate: true,
        });

        if (value === "UNLIMITED") {
            setValue("startDate", "", {
                shouldDirty: true,
                shouldValidate: true,
            });

            setValue("endDate", "", {
                shouldDirty: true,
                shouldValidate: true,
            });
        }
    };

    const submitForm = (values: CreateGratuityConfigurationInput) => {
        onSave(values);
    };

    return (
        <form
            onSubmit={handleSubmit(submitForm)}
            className="space-y-5"
            noValidate
        >
            <div className="space-y-2">
                <Label htmlFor="configuration-name">
                    Configuration Name *
                </Label>

                <Input
                    id="configuration-name"
                    placeholder="e.g. Standard Gratuity Policy"
                    aria-invalid={Boolean(errors.name)}
                    {...register("name")}
                />

                {errors.name?.message && (
                    <p className="text-xs text-destructive">
                        {errors.name.message}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="configuration-contract-type">
                    Contract Type *
                </Label>

                <Select
                    value={contractType}
                    onValueChange={handleContractTypeChange}
                >
                    <SelectTrigger id="configuration-contract-type">
                        <SelectValue placeholder="Select contract type" />
                    </SelectTrigger>

                    <SelectContent>
                        <SelectItem value="LIMITED">
                            Limited
                        </SelectItem>

                        <SelectItem value="UNLIMITED">
                            Unlimited
                        </SelectItem>
                    </SelectContent>
                </Select>

                {errors.contractType?.message && (
                    <p className="text-xs text-destructive">
                        {errors.contractType.message}
                    </p>
                )}
            </div>

            {contractType === "LIMITED" && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                        <Label htmlFor="configuration-start-date">
                            Start Date *
                        </Label>

                        <Input
                            id="configuration-start-date"
                            type="date"
                            aria-invalid={Boolean(errors.startDate)}
                            {...register("startDate")}
                        />

                        {errors.startDate?.message && (
                            <p className="text-xs text-destructive">
                                {errors.startDate.message}
                            </p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="configuration-end-date">
                            End Date *
                        </Label>

                        <Input
                            id="configuration-end-date"
                            type="date"
                            min={undefined}
                            aria-invalid={Boolean(errors.endDate)}
                            {...register("endDate")}
                        />

                        {errors.endDate?.message && (
                            <p className="text-xs text-destructive">
                                {errors.endDate.message}
                            </p>
                        )}
                    </div>
                </div>
            )}

            <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-sm font-medium">
                    Configuration Information
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                    {contractType === "LIMITED"
                        ? "This configuration applies within the specified start and end dates."
                        : "This configuration has no fixed end date."}
                </p>

                <p className="mt-2 text-xs text-muted-foreground">
                    Calculation rules can be added to this configuration
                    after it is created.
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
                    disabled={
                        isSaving ||
                        (Boolean(configuration) && !isDirty)
                    }
                >
                    {isSaving
                        ? "Saving..."
                        : configuration
                            ? "Update Configuration"
                            : "Create Configuration"}
                </Button>
            </div>
        </form>
    );
}
