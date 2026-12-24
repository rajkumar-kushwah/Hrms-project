
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

import type {
    GratuityConfiguration,
} from "@/types/gratuityConfiguration.types";

import {
    type CreateGratuityConfigurationInput,
} from "@/validation/gratuityConfiguration.validation";

import { GratuityConfigurationForm } from "../gratuity/GratuityConfigurationForm";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    configuration: GratuityConfiguration | null;
    onSave: (payload: CreateGratuityConfigurationInput) => void;
    isSaving: boolean;
}

export function GratuityConfigurationDialog({
    open,
    onOpenChange,
    configuration,
    onSave,
    isSaving,
}: Props) {
    const isEditing = Boolean(configuration);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>
                        {isEditing
                            ? "Edit Gratuity Configuration"
                            : "Create Gratuity Configuration"}
                    </DialogTitle>

                    <DialogDescription>
                        Define the contract type and applicability period
                        for your company's gratuity policy.
                    </DialogDescription>
                </DialogHeader>

                <GratuityConfigurationForm
                    key={configuration?.id ?? "new-configuration"}
                    configuration={configuration}
                    onSave={onSave}
                    onCancel={() => onOpenChange(false)}
                    isSaving={isSaving}
                />
            </DialogContent>
        </Dialog>
    );
}
