
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

import { GratuityRuleForm } from "../gratuity/GratuityRuleForm";

import type { GratuityRule } from "@/types/Gratuity.types";
import type { CreateGratuityRuleInput } from "@/validation/gratuity.validation";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    configurationId: string;
    rule: GratuityRule | null;
    onSave: (payload: CreateGratuityRuleInput) => void;
    isSaving: boolean;
}

export function GratuityRuleDialog({
    open,
    onOpenChange,
    configurationId,
    rule,
    onSave,
    isSaving,
}: Props) {
    const isEditing = Boolean(rule);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {isEditing ? "Edit Gratuity Rule" : "Create Gratuity Rule"}
                    </DialogTitle>

                    <DialogDescription>
                        Configure employee contract eligibility and gratuity
                        calculation parameters for this configuration.
                    </DialogDescription>
                </DialogHeader>

                <GratuityRuleForm
                    key={`${configurationId}-${rule?.id ?? "new"}`}
                    configurationId={configurationId}
                    rule={rule}
                    onSave={onSave}
                    onCancel={() => onOpenChange(false)}
                    isSaving={isSaving}
                />
            </DialogContent>
        </Dialog>
    );
}
