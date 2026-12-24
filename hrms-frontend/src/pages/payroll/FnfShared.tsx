import type { ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import dayjs from "dayjs";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";


import { useGratuityEmployees } from "@/services/gratuity.service";
import { useCreateFnf, useUpdateFnf } from "@/services/fnf.service";
import { exitReasonOptions } from "@/validation/gratuity.validation";
import {
    exitDefaults,
    exitSchema,
    toCreatePayload,
    toExitForm,
    toExitPayload,
    type ExitFormValues,
} from "@/validation/fnf.validation";
import type { FnfResult, FnfSettlement } from "@/types/Fnf.types";

export const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function Field({
    id,
    label,
    error,
    hint,
    className,
    children,
}: {
    id: string;
    label: string;
    error?: string | undefined;
    hint?: string | undefined;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={cn("space-y-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            {children}
            {error ? (
                <p className="text-xs text-destructive">{error}</p>
            ) : hint ? (
                <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
        </div>
    );
}


const formatDate = (value?: string | null) =>
    value ? dayjs(value).format("DD MMM YYYY") : "—";


export function Detail({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <div className="mt-1 text-sm font-semibold">{value}</div>
        </div>
    );
}


// Exit details form: naya FNF (fnf = null) aur edit (fnf = record), dono


interface ExitDialogProps {
    open: boolean;
    fnf: FnfSettlement | null;
    onClose: () => void;
    onSaved: (result: FnfResult) => void;
}

export function FnfExitFormDialog({ open, fnf, onClose, onSaved }: ExitDialogProps) {
    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
                {open && <ExitForm fnf={fnf} onClose={onClose} onSaved={onSaved} />}
            </DialogContent>
        </Dialog>
    );
}

function ExitForm({ fnf, onClose, onSaved }: Omit<ExitDialogProps, "open">) {
    const { data: employees = [] } = useGratuityEmployees();
    const create = useCreateFnf();
    const update = useUpdateFnf();
    const pending = create.isPending || update.isPending;

    const {
        register,
        handleSubmit,
        control,
        formState: { errors },
    } = useForm<ExitFormValues>({
        resolver: zodResolver(exitSchema),
        defaultValues: fnf ? toExitForm(fnf) : exitDefaults(),
        mode: "onTouched",
    });

    const employeeId = useWatch({ control, name: "employeeId" });
    const exitReason = useWatch({ control, name: "exitReason" });
    const selected = employees.find((employee) => employee.id === employeeId);

    const handlers = (message: string) => ({
        onSuccess: (result: FnfResult) => {
            toast.success(message);
            onSaved(result);
            onClose();
        },
        onError: (err: Error) => {
            toast.error(err.message);
        },
    });

    const onSubmit = (values: ExitFormValues) => {
        if (fnf) update.mutate({ id: fnf.id, payload: toExitPayload(values) }, handlers("Exit details updated"));
        else create.mutate(toCreatePayload(values), handlers("FNF settlement created"));
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <DialogHeader>
                <DialogTitle>{fnf ? `Edit exit details · ${fnf.fnfCode}` : "New FNF settlement"}</DialogTitle>
                <DialogDescription>
                    Last salary, notice recovery and gratuity are filled in automatically after you save.
                </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                    id="employeeId"
                    label="Employee *"
                    error={errors.employeeId?.message}
                    hint={selected?.joiningDate ? `Joined ${formatDate(selected.joiningDate)}` : undefined}
                >
                    {fnf ? (
                        // disabled select ki value form me nahi jati, isliye edit me sirf naam dikhate hain
                        <Input
                            id="employeeId"
                            readOnly
                            className="bg-muted"
                            value={fnf.employee.name ?? fnf.employee.email}
                        />
                    ) : (
                        <select id="employeeId" className={selectClass} {...register("employeeId")}>
                            <option value="">Choose employee</option>
                            {employees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                    {employee.name} ({employee.employeeCode})
                                </option>
                            ))}
                        </select>
                    )}
                </Field>

                <Field id="exitReason" label="Exit Reason *" error={errors.exitReason?.message}>
                    <select id="exitReason" className={selectClass} {...register("exitReason")}>
                        {exitReasonOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </Field>

                <Field id="resignationDate" label="Resignation Date *" error={errors.resignationDate?.message}>
                    <Input id="resignationDate" type="date" {...register("resignationDate")} />
                </Field>

                <Field
                    id="lastWorkingDate"
                    label="Last Working Day *"
                    error={errors.lastWorkingDate?.message}
                    hint="Wages are due 2 working days after this date."
                >
                    <Input
                        id="lastWorkingDate"
                        type="date"
                        min={selected?.joiningDate ? dayjs(selected.joiningDate).format("YYYY-MM-DD") : undefined}
                        {...register("lastWorkingDate")}
                    />
                </Field>

                <Field id="noticePeriodDays" label="Notice Period (days) *" error={errors.noticePeriodDays?.message}>
                    <Input
                        id="noticePeriodDays"
                        type="number"
                        min={0}
                        {...register("noticePeriodDays", { valueAsNumber: true })}
                    />
                </Field>

                <Field
                    id="noticeServedDays"
                    label="Notice Served (days) *"
                    error={errors.noticeServedDays?.message}
                    hint="Shortfall is recovered as gross ÷ 30 per day."
                >
                    <Input
                        id="noticeServedDays"
                        type="number"
                        min={0}
                        {...register("noticeServedDays", { valueAsNumber: true })}
                    />
                </Field>

                {exitReason === "RESIGNATION" ? (
                    <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
                        <input type="checkbox" className="h-4 w-4 accent-primary" {...register("waiveNoticeRecovery")} />
                        Waive notice period recovery
                    </label>
                ) : (
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                        Notice recovery is calculated only for resignations.
                    </p>
                )}

                <Field id="notes" label="Notes (optional)" error={errors.notes?.message} className="sm:col-span-2">
                    <Textarea id="notes" rows={2} placeholder="Remarks..." {...register("notes")} />
                </Field>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                    {pending ? "Saving..." : fnf ? "Save changes" : "Create FNF"}
                </Button>
            </DialogFooter>
        </form>
    );
}