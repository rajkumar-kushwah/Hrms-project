import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
    AlertTriangle,
    ArrowLeft,
    Banknote,
    CalendarClock,
    Check,
    CheckCircle2,
    Edit,
    ExternalLink,
    Loader2,
    Lock,
    MoreHorizontal,
    Pencil,
    Plus,
    RefreshCw,
    Send,
    Trash2,
    XCircle,
} from "lucide-react";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";

import {
    exitReasonOptions,
    makePaySchema,
    paymentMethods,
    paymentReferenceLabels,
    reasonSchema,
    settlementStatusOptions as gratuityStatusOptions,
    type PayFormValues,
    type ReasonFormValues,
} from "@/validation/gratuity.validation";
import { useFnf, useFnfWorkflow } from "@/services/fnf.service";
import {
    FNF_PATH,
    GRATUITY_SETTLEMENTS_PATH,
    categoryLabels,
    fnfStatusOf,
    formatMoney,
    isGratuityOverdue,
    isWagesOverdue,
    lineDefaults,
    lineSchema,
    lineTypeClass,
    lineTypeOptions,
    manualCategoryOptions,
    toLineForm,
    toLinePayload,
    wagesEarnings,
    type LineFormValues,
} from "@/validation/fnf.validation";
import { Detail, Field, FnfExitFormDialog, selectClass } from "@/pages/payroll/FnfShared";
import type { FnfLine, FnfLinePayload, FnfResult, FnfSettlement, FnfStatus } from "@/types/Fnf.types";


// Constants


type ConfirmKind = "SUBMIT" | "APPROVE" | "DELETE" | "DELETE_LINE";
type ReasonKind = "REJECT" | "CANCEL";

const steps: { status: FnfStatus; label: string }[] = [
    { status: "DRAFT", label: "Draft" },
    { status: "SUBMITTED", label: "Submitted" },
    { status: "APPROVED", label: "Approved" },
    { status: "PAID", label: "Wages paid" },
];

const initials = (name: string) =>
    name
        .split(" ")
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();


// Small components


const formatDate = (value?: string | null) =>
    value ? dayjs(value).format("DD MMM YYYY") : "—";

const getLabel = <T extends string>(
    options: readonly { readonly label: string; readonly value: T }[],
    value?: T | null,
) => options.find((option) => option.value === value)?.label ?? "—";

function Stepper({ status }: { status: FnfStatus }) {
    const current = steps.findIndex((step) => step.status === status);

    if (status === "CANCELLED") {
        return (
            <p className="flex items-center gap-2 rounded-lg border border-red-600/30 bg-red-500/10 p-3 text-sm text-red-700">
                <XCircle className="h-4 w-4" />
                This settlement was cancelled.
            </p>
        );
    }

    return (
        <ol className="flex items-center gap-2">
            {steps.map((step, index) => (
                <li key={step.status} className="flex flex-1 items-center gap-2 last:flex-none">
                    <span
                        className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-medium",
                            index <= current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                        )}
                    >
                        {index < current ? <Check className="h-3 w-3" /> : index + 1}
                    </span>
                    <span className={cn("text-xs", index <= current ? "font-medium" : "text-muted-foreground")}>
                        {step.label}
                    </span>
                    {index < steps.length - 1 && (
                        <span className={cn("h-px flex-1", index < current ? "bg-green-500" : "bg-border")} />
                    )}
                </li>
            ))}
        </ol>
    );
}

function SummaryRow({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
    return (
        <div className={cn("flex items-center justify-between px-4 py-2.5 text-sm", tone)}>
            <span className={cn(!strong && "text-muted-foreground", strong && "font-semibold")}>{label}</span>
            <span className={cn("tabular-nums", strong && "text-base font-semibold")}>{value}</span>
        </div>
    );
}


// Manual line dialog


function LineDialog({
    open,
    line,
    pending,
    onClose,
    onSubmit,
}: {
    open: boolean;
    line: FnfLine | null;
    pending: boolean;
    onClose: () => void;
    onSubmit: (payload: FnfLinePayload) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-lg">
                {open && <LineForm line={line} pending={pending} onClose={onClose} onSubmit={onSubmit} />}
            </DialogContent>
        </Dialog>
    );
}

function LineForm({
    line,
    pending,
    onClose,
    onSubmit,
}: {
    line: FnfLine | null;
    pending: boolean;
    onClose: () => void;
    onSubmit: (payload: FnfLinePayload) => void;
}) {
    const {
        register,
        handleSubmit,
        watch,
        formState: { errors },
    } = useForm<LineFormValues>({
        resolver: zodResolver(lineSchema),
        defaultValues: line ? toLineForm(line) : lineDefaults,
        mode: "onTouched",
    });

    const category = watch("category");

    return (
        <form onSubmit={handleSubmit((values) => onSubmit(toLinePayload(values)))} className="space-y-4" noValidate>
            <DialogHeader>
                <DialogTitle>{line ? "Edit manual line" : "Add manual line"}</DialogTitle>
                <DialogDescription>
                    Salary, notice recovery and gratuity are automatic. Use this for everything else.
                </DialogDescription>
            </DialogHeader>

            <Field id="category" label="Category *" error={errors.category?.message}>
                <select id="category" className={selectClass} {...register("category")}>
                    {manualCategoryOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </Field>

            {category === "OTHER" && (
                <Field id="type" label="Type *" error={errors.type?.message}>
                    <select id="type" className={selectClass} {...register("type")}>
                        {lineTypeOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </Field>
            )}

            {category === "LEAVE_ENCASHMENT" ? (
                <Field
                    id="days"
                    label="Leave Days *"
                    error={errors.days?.message}
                    hint="Amount = (Basic + DA) ÷ 26 × days, calculated by the server."
                >
                    <Input id="days" type="number" step="0.5" min={0} {...register("days")} />
                </Field>
            ) : (
                <Field id="amount" label="Amount (₹) *" error={errors.amount?.message}>
                    <Input id="amount" type="number" step="0.01" min={0} {...register("amount")} />
                </Field>
            )}

            <Field
                id="label"
                label={category === "OTHER" ? "Label *" : "Label (optional)"}
                error={errors.label?.message}
            >
                <Input id="label" placeholder="e.g. Laptop not returned" {...register("label")} />
            </Field>

            <Field id="notes" label="Notes (optional)" error={errors.notes?.message}>
                <Textarea id="notes" rows={2} {...register("notes")} />
            </Field>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                    Back
                </Button>
                <Button type="submit" disabled={pending}>
                    {pending ? "Saving..." : line ? "Save line" : "Add line"}
                </Button>
            </DialogFooter>
        </form>
    );
}


// Reason (reject / cancel) aur Pay dialogs


function ReasonDialog({
    kind,
    fnf,
    pending,
    onClose,
    onSubmit,
}: {
    kind: ReasonKind | null;
    fnf: FnfSettlement;
    pending: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => void;
}) {
    return (
        <Dialog open={!!kind} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                {kind && <ReasonForm kind={kind} fnf={fnf} pending={pending} onClose={onClose} onSubmit={onSubmit} />}
            </DialogContent>
        </Dialog>
    );
}

function ReasonForm({
    kind,
    fnf,
    pending,
    onClose,
    onSubmit,
}: {
    kind: ReasonKind;
    fnf: FnfSettlement;
    pending: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => void;
}) {
    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<ReasonFormValues>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: "" } });

    const isReject = kind === "REJECT";

    return (
        <form onSubmit={handleSubmit((values) => onSubmit(values.reason))} className="space-y-4" noValidate>
            <DialogHeader>
                <DialogTitle>{isReject ? "Reject FNF settlement" : "Cancel FNF settlement"}</DialogTitle>
                <DialogDescription>
                    {fnf.fnfCode} · {fnf.employee.name ?? fnf.employee.email}
                </DialogDescription>
            </DialogHeader>

            <Field
                id="reason"
                label={isReject ? "Reason for rejection *" : "Reason for cancellation *"}
                error={errors.reason?.message}
            >
                <Textarea id="reason" rows={3} placeholder="Write a short reason..." {...register("reason")} />
            </Field>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                    Back
                </Button>
                <Button type="submit" variant="destructive" disabled={pending}>
                    {pending ? "Saving..." : isReject ? "Reject" : "Cancel settlement"}
                </Button>
            </DialogFooter>
        </form>
    );
}

function PayDialog({
    open,
    fnf,
    pending,
    onClose,
    onSubmit,
}: {
    open: boolean;
    fnf: FnfSettlement;
    pending: boolean;
    onClose: () => void;
    onSubmit: (values: PayFormValues) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
            <DialogContent className="sm:max-w-md">
                {open && <PayForm fnf={fnf} pending={pending} onClose={onClose} onSubmit={onSubmit} />}
            </DialogContent>
        </Dialog>
    );
}

function PayForm({
    fnf,
    pending,
    onClose,
    onSubmit,
}: {
    fnf: FnfSettlement;
    pending: boolean;
    onClose: () => void;
    onSubmit: (values: PayFormValues) => void;
}) {
    const today = dayjs().format("YYYY-MM-DD");

    // Payment approval ya last working day se pehle nahi ho sakta: dono me se baad wali date
    const minDate = useMemo(
        () =>
            [fnf.reviewedAt, fnf.lastWorkingDate]
                .filter((date): date is string => !!date)
                .map((date) => date.slice(0, 10))
                .sort()
                .pop() ?? today,
        [fnf, today],
    );
    const schema = useMemo(() => makePaySchema(minDate), [minDate]);

    const {
        register,
        handleSubmit,
        watch,
        formState: { errors },
    } = useForm<PayFormValues>({
        resolver: zodResolver(schema),
        mode: "onTouched",
        defaultValues: { paidAt: today, paymentMethod: "NEFT", paymentRef: "" },
    });

    const method = watch("paymentMethod");

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <DialogHeader>
                <DialogTitle>Mark wages as paid</DialogTitle>
                <DialogDescription>
                    {fnf.employee.name ?? fnf.employee.email} · {formatMoney(fnf.wagesNet)}. Gratuity is paid from its own
                    settlement.
                </DialogDescription>
            </DialogHeader>

            <Field id="paidAt" label="Payment Date *" error={errors.paidAt?.message} hint={`Between ${formatDate(minDate)} and today.`}>
                <Input id="paidAt" type="date" min={minDate} max={today} {...register("paidAt")} />
            </Field>

            <Field id="paymentMethod" label="Payment Method *" error={errors.paymentMethod?.message}>
                <select id="paymentMethod" className={selectClass} {...register("paymentMethod")}>
                    {paymentMethods.map((item) => (
                        <option key={item} value={item}>
                            {item}
                        </option>
                    ))}
                </select>
            </Field>

            <Field
                id="paymentRef"
                label={`${paymentReferenceLabels[method]} *`}
                error={errors.paymentRef?.message}
                hint="Enter the reference generated by your bank or payment provider."
            >
                <Input id="paymentRef" placeholder={`Enter ${paymentReferenceLabels[method]}`} {...register("paymentRef")} />
            </Field>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                    Back
                </Button>
                <Button type="submit" disabled={pending}>
                    {pending ? "Saving..." : "Mark as paid"}
                </Button>
            </DialogFooter>
        </form>
    );
}


// Page


export default function FnfSettlementDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useAuthStore();
    const canView = canViewModule(user, "fnf_settlements");

    const { data: fnf, isLoading, isError, error, refetch } = useFnf(id, canView);
    const flow = useFnfWorkflow();

    // Naya FNF banne par warnings router state se aati hain
    const [warnings, setWarnings] = useState<string[]>(
        () => (location.state as { warnings?: string[] } | null)?.warnings ?? [],
    );
    const [exitOpen, setExitOpen] = useState(false);
    const [lineDialog, setLineDialog] = useState<{ open: boolean; line: FnfLine | null }>({ open: false, line: null });
    const [confirm, setConfirm] = useState<{ kind: ConfirmKind; line?: FnfLine } | null>(null);
    const [reasonKind, setReasonKind] = useState<ReasonKind | null>(null);
    const [payOpen, setPayOpen] = useState(false);

    const fail = (err: Error) => {
        toast.error(err.message);
    };
    const plain = (message: string, after?: () => void) => ({
        onSuccess: () => {
            toast.success(message);
            after?.();
        },
        onError: fail,
    });
    const withWarnings = (message: string, after?: () => void) => ({
        onSuccess: (result: FnfResult) => {
            setWarnings(result.warnings);
            toast.success(message);
            after?.();
        },
        onError: fail,
    });

    if (!canView) return null;

    if (isLoading) {
        return (
            <div className="flex justify-center p-16">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (isError || !fnf) {
        return (
            <div className="p-4 md:p-6">
                <Card className="flex flex-col items-center gap-3 rounded-xl p-8 text-center">
                    <p className="text-sm text-destructive">{error?.message ?? "FNF settlement not found."}</p>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => navigate(FNF_PATH)}>
                            Back to list
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => refetch()}>
                            Try again
                        </Button>
                    </div>
                </Card>
            </div>
        );
    }

    // ---------- derived ----------
    const statusOption = fnfStatusOf(fnf.status);
    const editable = fnf.status === "DRAFT";
    const canCancel = ["DRAFT", "SUBMITTED", "APPROVED"].includes(fnf.status);
    const canDelete = ["DRAFT", "CANCELLED"].includes(fnf.status);
    const employeeLabel = fnf.employee.name ?? fnf.employee.email;
    const wagesOverdue = isWagesOverdue(fnf);
    const gratuityOverdue = isGratuityOverdue(fnf);
    const gratuityStatus = fnf.gratuity
        ? gratuityStatusOptions.find((option) => option.value === fnf.gratuity?.status)
        : undefined;

    // ---------- actions ----------
    const closeLineDialog = () => setLineDialog({ open: false, line: null });

    const submitLine = (payload: FnfLinePayload) => {
        const done = plain(lineDialog.line ? "Line updated" : "Line added", closeLineDialog);

        if (lineDialog.line) flow.updateLine.mutate({ id: fnf.id, lineId: lineDialog.line.id, payload }, done);
        else flow.addLine.mutate({ id: fnf.id, payload }, done);
    };

    const runConfirm = () => {
        if (!confirm) return;

        if (confirm.kind === "SUBMIT") flow.submit.mutate(fnf.id, withWarnings("Submitted for approval"));
        else if (confirm.kind === "APPROVE") {
            flow.review.mutate({ id: fnf.id, payload: { action: "APPROVE" } }, plain("FNF settlement approved"));
        } else if (confirm.kind === "DELETE") {
            flow.remove.mutate(fnf.id, plain("FNF settlement deleted", () => navigate(FNF_PATH)));
        } else if (confirm.line) {
            flow.removeLine.mutate({ id: fnf.id, lineId: confirm.line.id }, plain("Line removed"));
        }
    };

    const submitReason = (reason: string) => {
        if (!reasonKind) return;
        const done = plain(reasonKind === "REJECT" ? "FNF settlement rejected" : "FNF settlement cancelled", () =>
            setReasonKind(null),
        );

        if (reasonKind === "REJECT") {
            flow.review.mutate({ id: fnf.id, payload: { action: "REJECT", rejectionReason: reason } }, done);
        } else {
            flow.cancel.mutate({ id: fnf.id, reason }, done);
        }
    };

    const submitPayment = (values: PayFormValues) =>
        flow.pay.mutate(
            {
                id: fnf.id,
                payload: {
                    paidAt: values.paidAt,
                    paymentMethod: values.paymentMethod,
                    paymentRef: values.paymentRef.trim(),
                },
            },
            plain("Wages marked as paid", () => setPayOpen(false)),
        );

    const confirmCopy: Record<ConfirmKind, { title: string; body: string; button: string }> = {
        SUBMIT: {
            title: "Submit for approval?",
            body: "Salary, notice recovery and gratuity are recalculated with the latest data. You cannot edit the settlement after submitting.",
            button: "Submit",
        },
        APPROVE: {
            title: "Approve FNF settlement?",
            body: `Wages of ${formatMoney(fnf.wagesNet)} will be approved for ${employeeLabel}. Payment is marked separately.`,
            button: "Approve",
        },
        DELETE: { title: "Delete FNF settlement?", body: "This record will be permanently deleted.", button: "Delete" },
        DELETE_LINE: {
            title: "Remove this line?",
            body: confirm?.line ? `"${confirm.line.label}" will be removed from the settlement.` : "",
            button: "Remove",
        },
    };
    const copy = confirm ? confirmCopy[confirm.kind] : null;

    return (
        <div className="space-y-5 p-4 md:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" aria-label="Back to list" onClick={() => navigate(FNF_PATH)}>
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <h1 className="text-xl font-semibold">FNF Settlement – {fnf.fnfCode}</h1>
                    <Badge variant="outline" className={statusOption?.className}>
                        {statusOption?.label ?? fnf.status}
                    </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {editable && (
                        <>
                            <Button
                                variant="outline"
                                disabled={flow.refresh.isPending}
                                onClick={() => flow.refresh.mutate(fnf.id, withWarnings("Calculation refreshed"))}
                            >
                                <RefreshCw className={cn("mr-2 h-4 w-4", flow.refresh.isPending && "animate-spin")} />
                                Refresh calculation
                            </Button>
                            <Button variant="outline" onClick={() => setExitOpen(true)}>
                                <Edit className="mr-2 h-4 w-4" />
                                Edit exit details
                            </Button>
                            <Button onClick={() => setConfirm({ kind: "SUBMIT" })}>
                                <Send className="mr-2 h-4 w-4" />
                                Submit
                            </Button>
                        </>
                    )}

                    {fnf.status === "SUBMITTED" && (
                        <>
                            <Button variant="outline" onClick={() => setReasonKind("REJECT")}>
                                <XCircle className="mr-2 h-4 w-4 text-red-600" />
                                Reject
                            </Button>
                            <Button onClick={() => setConfirm({ kind: "APPROVE" })}>
                                <CheckCircle2 className="mr-2 h-4 w-4" />
                                Approve
                            </Button>
                        </>
                    )}

                    {fnf.status === "APPROVED" && (
                        <Button onClick={() => setPayOpen(true)}>
                            <Banknote className="mr-2 h-4 w-4" />
                            Mark wages as paid
                        </Button>
                    )}

                    {(canCancel || canDelete) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="icon" aria-label="More actions">
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canCancel && (
                                    <DropdownMenuItem onClick={() => setReasonKind("CANCEL")}>
                                        <XCircle className="mr-2 h-4 w-4" />
                                        Cancel settlement
                                    </DropdownMenuItem>
                                )}
                                {canDelete && (
                                    <DropdownMenuItem onClick={() => setConfirm({ kind: "DELETE" })}>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            <Stepper status={fnf.status} />

            {/* Employee */}
            <Card className="rounded-xl p-5">
                <div className="flex flex-wrap items-center gap-5">
                    <div className="flex items-center gap-4">
                        {fnf.employee.profilePhoto ? (
                            <img
                                src={fnf.employee.profilePhoto}
                                alt={employeeLabel}
                                className="h-14 w-14 rounded-full object-cover"
                            />
                        ) : (
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
                                {initials(employeeLabel)}
                            </div>
                        )}
                        <div>
                            <p className="text-lg font-semibold">{employeeLabel}</p>
                            <p className="text-sm text-muted-foreground">
                                {fnf.employee.employeeCode ?? "—"} · {fnf.employee.designation ?? "—"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {fnf.employee.branch?.name ?? "—"} · Joined {formatDate(fnf.employee.joiningDate)}
                            </p>
                        </div>
                    </div>

                    <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Detail label="Exit Reason" value={getLabel(exitReasonOptions, fnf.exitReason)} />
                        <Detail label="Resignation Date" value={formatDate(fnf.resignationDate)} />
                        <Detail label="Last Working Day" value={formatDate(fnf.lastWorkingDate)} />
                        <Detail
                            label="Notice"
                            value={
                                <span>
                                    {fnf.noticeServedDays} of {fnf.noticePeriodDays} days
                                    {fnf.waiveNoticeRecovery && (
                                        <span className="ml-1 text-xs font-normal text-muted-foreground">(waived)</span>
                                    )}
                                </span>
                            }
                        />
                    </div>
                </div>
            </Card>

            {/* Due dates */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-blue-600/20 bg-blue-500/5 p-3 text-sm">
                <CalendarClock className="h-4 w-4 text-blue-600" />

                <span className="flex items-center gap-2">
                    {fnf.status === "PAID" ? (
                        <>Wages paid on {formatDate(fnf.paidAt)}</>
                    ) : (
                        <>
                            Wages due: {formatDate(fnf.wagesDueDate)} (2 working days)
                            {wagesOverdue && (
                                <Badge variant="outline" className="border-red-600/30 bg-red-500/10 text-red-700">
                                    Overdue
                                </Badge>
                            )}
                        </>
                    )}
                </span>

                <span className="flex items-center gap-2">
                    {fnf.gratuityAmount <= 0 ? (
                        <>No gratuity in this settlement</>
                    ) : fnf.gratuity?.status === "PAID" ? (
                        <>Gratuity paid on {formatDate(fnf.gratuity.paidAt)}</>
                    ) : (
                        <>
                            Gratuity due: {formatDate(fnf.gratuityDueDate)} (30 days)
                            {gratuityOverdue && (
                                <Badge variant="outline" className="border-red-600/30 bg-red-500/10 text-red-700">
                                    Overdue
                                </Badge>
                            )}
                        </>
                    )}
                </span>
            </div>

            {/* Warnings */}
            {warnings.length > 0 && (
                <div className="space-y-1 rounded-lg border border-amber-600/30 bg-amber-500/10 p-3 text-sm text-amber-800">
                    <p className="flex items-center gap-2 font-medium">
                        <AlertTriangle className="h-4 w-4" />
                        Please check
                    </p>
                    <ul className="list-disc space-y-1 pl-9">
                        {warnings.map((warning) => (
                            <li key={warning}>{warning}</li>
                        ))}
                    </ul>
                </div>
            )}

            {fnf.rejectionReason && (
                <p className="rounded-lg border border-red-600/30 bg-red-500/10 p-3 text-sm text-red-700">
                    Rejected: {fnf.rejectionReason}
                </p>
            )}

            <div className="grid gap-5 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
                {/* Summary */}
                <Card className="overflow-hidden rounded-xl">
                    <div className="border-b p-4">
                        <CardTitle className="text-base">Settlement Summary</CardTitle>
                    </div>
                    <div className="divide-y">
                        <SummaryRow label="Wages earnings" value={formatMoney(wagesEarnings(fnf))} />
                        <SummaryRow label="Deductions" value={`− ${formatMoney(fnf.totalDeductions)}`} />
                        <SummaryRow label="Wages net" value={formatMoney(fnf.wagesNet)} strong tone="bg-blue-500/5" />
                        <SummaryRow label="Gratuity (paid separately)" value={formatMoney(fnf.gratuityAmount)} />
                        <SummaryRow label="Net payable" value={formatMoney(fnf.netPayable)} strong tone="bg-primary/5" />
                    </div>
                </Card>

                {/* Lines */}
                <Card className="overflow-hidden rounded-xl">
                    <div className="flex items-center justify-between gap-3 p-4">
                        <div>
                            <CardTitle className="text-base">FNF Lines</CardTitle>
                            <CardDescription className="mt-1">
                                Auto lines are recalculated. Add manual lines for bonus, advance and more.
                            </CardDescription>
                        </div>
                        {editable && (
                            <Button variant="outline" size="sm" onClick={() => setLineDialog({ open: true, line: null })}>
                                <Plus className="mr-1 h-4 w-4" />
                                Add manual line
                            </Button>
                        )}
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/40">
                                <tr className="border-y text-left">
                                    <th className="px-4 py-3 font-medium">Type</th>
                                    <th className="px-4 py-3 font-medium">Category</th>
                                    <th className="px-4 py-3 font-medium">Label</th>
                                    <th className="px-4 py-3 font-medium">Days</th>
                                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                                    <th className="px-4 py-3 font-medium">Source</th>
                                    {editable && <th className="px-4 py-3" />}
                                </tr>
                            </thead>
                            <tbody>
                                {fnf.lines.length ? (
                                    fnf.lines.map((line) => (
                                        <tr key={line.id} className="border-b last:border-0">
                                            <td className="px-4 py-3">
                                                <Badge variant="outline" className={lineTypeClass[line.type]}>
                                                    {line.type === "EARNING" ? "Earning" : "Deduction"}
                                                </Badge>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3">{categoryLabels[line.category]}</td>
                                            <td className="px-4 py-3">
                                                <p>{line.label}</p>
                                                {line.notes && <p className="text-xs text-muted-foreground">{line.notes}</p>}
                                            </td>
                                            <td className="px-4 py-3">{line.days ?? "—"}</td>
                                            <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">
                                                {line.type === "DEDUCTION" ? "− " : ""}
                                                {formatMoney(line.amount)}
                                            </td>
                                            <td className="px-4 py-3">
                                                {line.isAuto ? (
                                                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                                        <Lock className="h-3.5 w-3.5" />
                                                        Auto
                                                        {line.paidSeparately && " · paid separately"}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">Manual</span>
                                                )}
                                            </td>
                                            {editable && (
                                                <td className="px-4 py-3">
                                                    {!line.isAuto && (
                                                        <div className="flex justify-end gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label="Edit line"
                                                                onClick={() => setLineDialog({ open: true, line })}
                                                            >
                                                                <Pencil className="h-4 w-4" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                aria-label="Remove line"
                                                                onClick={() => setConfirm({ kind: "DELETE_LINE", line })}
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={editable ? 7 : 6} className="py-10 text-center text-muted-foreground">
                                            No lines yet. Use Refresh calculation or add a manual line.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
                {/* Gratuity link */}
                <Card className="rounded-xl p-4">
                    <CardTitle className="text-base">Gratuity</CardTitle>
                    {fnf.gratuity ? (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="font-medium">{fnf.gratuity.settlementCode}</p>
                                <p className="text-sm text-muted-foreground">
                                    {formatMoney(fnf.gratuity.payableAmount)}
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <Badge variant="outline" className={gratuityStatus?.className}>
                                    {gratuityStatus?.label ?? fnf.gratuity.status}
                                </Badge>
                                <Button asChild variant="outline" size="sm">
                                    <Link to={GRATUITY_SETTLEMENTS_PATH}>
                                        Open
                                        <ExternalLink className="ml-1 h-3.5 w-3.5" />
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <p className="mt-3 text-sm text-muted-foreground">
                            No gratuity settlement is linked. If the employee is eligible, create one in Gratuity Settlements
                            and use Refresh calculation.
                        </p>
                    )}
                </Card>

                {/* Payment */}
                <Card className="rounded-xl p-4">
                    <CardTitle className="text-base">Wages Payment</CardTitle>
                    {fnf.status === "PAID" ? (
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                            <Detail label="Paid on" value={formatDate(fnf.paidAt)} />
                            <Detail label="Method" value={fnf.paymentMethod ?? "—"} />
                            <Detail label="Reference" value={fnf.paymentRef ?? "—"} />
                        </div>
                    ) : fnf.status === "APPROVED" ? (
                        <p className="mt-3 text-sm text-muted-foreground">
                            Ready to pay {formatMoney(fnf.wagesNet)}. Use Mark wages as paid after the bank transfer.
                        </p>
                    ) : fnf.status === "CANCELLED" ? (
                        <p className="mt-3 text-sm text-muted-foreground">This settlement was cancelled.</p>
                    ) : (
                        <p className="mt-3 text-sm text-muted-foreground">Payment details are available after approval.</p>
                    )}
                </Card>
            </div>

            {fnf.notes && (
                <Card className="rounded-xl p-4">
                    <CardTitle className="text-base">Notes</CardTitle>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{fnf.notes}</p>
                </Card>
            )}

            {/* Dialogs */}
            <FnfExitFormDialog
                open={exitOpen}
                fnf={fnf}
                onClose={() => setExitOpen(false)}
                onSaved={(result) => setWarnings(result.warnings)}
            />

            <LineDialog
                open={lineDialog.open}
                line={lineDialog.line}
                pending={flow.addLine.isPending || flow.updateLine.isPending}
                onClose={closeLineDialog}
                onSubmit={submitLine}
            />

            <ReasonDialog
                kind={reasonKind}
                fnf={fnf}
                pending={flow.review.isPending || flow.cancel.isPending}
                onClose={() => setReasonKind(null)}
                onSubmit={submitReason}
            />

            <PayDialog
                open={payOpen}
                fnf={fnf}
                pending={flow.pay.isPending}
                onClose={() => setPayOpen(false)}
                onSubmit={submitPayment}
            />

            <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{copy?.title}</AlertDialogTitle>
                        <AlertDialogDescription>{copy?.body}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={runConfirm}>{copy?.button}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}