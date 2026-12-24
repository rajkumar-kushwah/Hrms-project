import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useDebounce } from "use-debounce";
import dayjs from "dayjs";
import { startCase } from "lodash-es";
import { toast } from "sonner";
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    useReactTable,
    type ColumnDef,
    type FilterFn,
} from "@tanstack/react-table";
import {
    AlertTriangle,
    Banknote,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    CirclePlus,
    Clock3,
    Edit,
    Eye,
    FileText,
    HandCoins,
    Loader2,
    MoreHorizontal,
    Search,
    Send,
    Trash2,
    XCircle,
} from "lucide-react";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";
import {
    useGratuityEmployees,
    useGratuityPreview,
    useGratuityRules,
    useGratuitySettlements,
    useSaveGratuitySettlement,
    useSettlementWorkflow,
} from "@/services/gratuity.service";
import {
    exitReasonOptions,
    makePaySchema,
    paymentMethods,
    paymentReferenceLabels,
    reasonSchema,
    settlementDefaults,
    settlementSchema,
    settlementStatusOptions,
    toPreviewPayload,
    toSettlementForm,
    toSettlementPayload,
    type PayFormValues,
    type ReasonFormValues,
    type SettlementFormValues,
} from "@/validation/gratuity.validation";
import type { GratuitySettlement, GratuityStatus } from "@/types/Gratuity.types";


// Types, constants, helpers


type RowAction = "VIEW" | "EDIT" | "SUBMIT" | "APPROVE" | "REJECT" | "PAY" | "CANCEL" | "DELETE";
type ConfirmKind = "SUBMIT" | "APPROVE" | "DELETE";
type ReasonKind = "REJECT" | "CANCEL";

interface ConfirmTarget {
    kind: ConfirmKind;
    settlement: GratuitySettlement;
}

interface ReasonTarget {
    kind: ReasonKind;
    settlement: GratuitySettlement;
}

type OnAction = (action: RowAction, settlement: GratuitySettlement) => void;

const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const noSettlements: GratuitySettlement[] = []; // tanstack ko stable array chahiye

const steps: { status: GratuityStatus; label: string; variant: "secondary" | "blue" | "green" | "yellow" }[] = [
    { status: "DRAFT", label: "Draft", variant: "secondary" },
    { status: "SUBMITTED", label: "Submitted", variant: "blue" },
    { status: "APPROVED", label: "Approved", variant: "yellow" },
    { status: "PAID", label: "Paid", variant: "green" },
];

const formatAmount = (amount: number | string | null | undefined) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(
        Number(amount ?? 0),
    );

const formatDate = (date: string | Date | null | undefined) => {
    if (!date) return "—";
    const parsed = dayjs(date);
    return parsed.isValid() ? parsed.format("DD MMM YYYY") : "—";
};

const employeeName = (s: GratuitySettlement) => s.employee.name ?? s.employee.email;

const exitReasonLabel = (reason: string) =>
    exitReasonOptions.find((option) => option.value === reason)?.label ?? startCase(reason.toLowerCase());

const searchFilter: FilterFn<GratuitySettlement> = (row, _columnId, value: string) => {
    const s = row.original;
    return [s.settlementCode, s.employee.name, s.employee.employeeCode, s.rule.name]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(String(value).toLowerCase());
};

// Har mutation ke liye same toast
const notify = (message: string, after?: () => void) => ({
    onSuccess: () => {
        toast.success(message);
        after?.();
    },
    onError: (err: Error) => {
        toast.error(err.message);
    },
});

const confirmCopy: Record<
    ConfirmKind,
    (settlement: GratuitySettlement) => { title: string; body: string; button: string; success: string }
> = {
    SUBMIT: () => ({
        title: "Submit for approval?",
        body: "The amount is recalculated with the latest employee data and rule. You cannot edit the settlement after submitting.",
        button: "Submit",
        success: "Submitted for approval",
    }),
    APPROVE: (s) => ({
        title: "Approve settlement?",
        body: `${formatAmount(s.payableAmount)} will be approved for ${employeeName(s)}. Payment is marked separately.`,
        button: "Approve",
        success: "Settlement approved",
    }),
    DELETE: () => ({
        title: "Delete settlement?",
        body: "This record will be permanently deleted.",
        button: "Delete",
        success: "Settlement deleted",
    }),
};


// Small components


function Field({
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

function Detail({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <div className="mt-1 text-sm font-semibold">{value}</div>
        </div>
    );
}

function StatusBadge({ status }: { status: GratuityStatus }) {
    const option = settlementStatusOptions.find((o) => o.value === status);

    return (
        <Badge variant="outline" className={option?.className}>
            {option?.label ?? startCase(status.toLowerCase())}
        </Badge>
    );
}

function Stepper({ status }: { status: GratuityStatus }) {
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
                    <Badge variant={step.variant}>{step.label}</Badge>
                    {index < steps.length - 1 && (
                        <span className={cn("h-px flex-1", index < current ? "bg-green-500" : "bg-border")} />
                    )}
                </li>
            ))}
        </ol>
    );
}


// Reason dialog (Reject aur Cancel dono)


function ReasonDialog({
    target,
    pending,
    onClose,
    onSubmit,
}: {
    target: ReasonTarget | null;
    pending: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => void;
}) {
    return (
        <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                {target && <ReasonForm target={target} pending={pending} onClose={onClose} onSubmit={onSubmit} />}
            </DialogContent>
        </Dialog>
    );
}

function ReasonForm({
    target,
    pending,
    onClose,
    onSubmit,
}: {
    target: ReasonTarget;
    pending: boolean;
    onClose: () => void;
    onSubmit: (reason: string) => void;
}) {
    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<ReasonFormValues>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: "" } });

    const isReject = target.kind === "REJECT";

    return (
        <form onSubmit={handleSubmit((values) => onSubmit(values.reason))} className="space-y-4" noValidate>
            <DialogHeader>
                <DialogTitle>{isReject ? "Reject settlement" : "Cancel settlement"}</DialogTitle>
                <DialogDescription>
                    {target.settlement.settlementCode} · {employeeName(target.settlement)}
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


// Payment dialog


function PayDialog({
    target,
    pending,
    onClose,
    onSubmit,
}: {
    target: GratuitySettlement | null;
    pending: boolean;
    onClose: () => void;
    onSubmit: (values: PayFormValues) => void;
}) {
    return (
        <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                {target && <PayForm target={target} pending={pending} onClose={onClose} onSubmit={onSubmit} />}
            </DialogContent>
        </Dialog>
    );
}

function PayForm({
    target,
    pending,
    onClose,
    onSubmit,
}: {
    target: GratuitySettlement;
    pending: boolean;
    onClose: () => void;
    onSubmit: (values: PayFormValues) => void;
}) {
    const today = dayjs().format("YYYY-MM-DD");

    // Payment approval ya last working day se pehle nahi ho sakta: dono me se baad wali date
    const minDate = useMemo(
        () =>
            [target.reviewedAt, target.exitDate]
                .filter((date): date is string => !!date)
                .map((date) => date.slice(0, 10))
                .sort()
                .pop() ?? today,
        [target, today],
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
                <DialogTitle>Mark as paid</DialogTitle>
                <DialogDescription>
                    {employeeName(target)} · {formatAmount(target.payableAmount)}
                </DialogDescription>
            </DialogHeader>

            <Field
                id="paidAt"
                label="Payment Date *"
                error={errors.paidAt?.message}
                hint={`Between ${formatDate(minDate)} and today.`}
            >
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
                <Input
                    id="paymentRef"
                    placeholder={`Enter ${paymentReferenceLabels[method]}`}
                    {...register("paymentRef")}
                />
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


// Calculation preview (amount backend nikalta hai, yahan sirf dikhta hai)


function PreviewPanel({
    hasInput,
    preview,
}: {
    hasInput: boolean;
    preview: ReturnType<typeof useGratuityPreview>;
}) {
    const { data, isFetching, isError, error } = preview;

    return (
        <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">Gratuity Calculation Preview</p>
                {isFetching && (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Updating calculation...
                    </span>
                )}
            </div>

            {!hasInput ? (
                <p className="text-sm text-muted-foreground">
                    Select employee, rule and last working day to calculate gratuity.
                </p>
            ) : isError ? (
                <p className="flex items-start gap-2 text-sm text-destructive">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    {error.message}
                </p>
            ) : !data ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Calculating gratuity...
                </p>
            ) : (
                <div className={cn("space-y-3", isFetching && "opacity-60")}>
                    {!data.eligible && (
                        <p className="flex items-start gap-2 rounded-md bg-amber-500/10 p-3 text-sm text-amber-700">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                <strong>Not eligible:</strong> the employee has {data.serviceYears} years of service,
                                but {data.ruleName} requires at least {data.minServiceYears} years.
                            </span>
                        </p>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <Detail label="Wages Used (Basic + DA)" value={formatAmount(data.wagesBase)} />
                        <Detail label="Service Completed" value={`${data.serviceYears} years`} />
                        <Detail label="Years Counted" value={`${data.yearsCounted} years`} />
                        <Detail label="Formula Amount" value={formatAmount(data.grossAmount)} />
                        <Detail
                            label="Payable Amount"
                            value={<span className="text-base text-primary">{formatAmount(data.payableAmount)}</span>}
                        />
                    </div>

                    {data.ceilingApplied && (
                        <p className="text-xs text-muted-foreground">
                            The maximum limit of the selected rule has been applied.
                        </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                        More than 6 months in the last year counts as a full year.
                    </p>
                </div>
            )}
        </div>
    );
}


// View dialog


function ViewDialog({
    settlement,
    onClose,
    onAction,
}: {
    settlement: GratuitySettlement | null;
    onClose: () => void;
    onAction: OnAction;
}) {
    return (
        <Dialog open={!!settlement} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                {settlement && (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                {settlement.settlementCode}
                                <StatusBadge status={settlement.status} />
                            </DialogTitle>
                            <DialogDescription>
                                {employeeName(settlement)} · created {formatDate(settlement.createdAt)}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-5">
                            <Stepper status={settlement.status} />

                            <div className="grid gap-3 sm:grid-cols-3">
                                <Detail
                                    label="Payable Amount"
                                    value={<span className="text-primary">{formatAmount(settlement.payableAmount)}</span>}
                                />
                                <Detail label="Formula Amount" value={formatAmount(settlement.grossAmount)} />
                                <Detail label="Wages Used (Basic + DA)" value={formatAmount(settlement.wagesBase)} />
                                <Detail
                                    label="Employee"
                                    value={`${employeeName(settlement)} (${settlement.employee.employeeCode ?? "—"})`}
                                />
                                <Detail label="Designation" value={settlement.employee.designation ?? "—"} />
                                <Detail label="Rule" value={settlement.rule.name} />
                                <Detail label="Joining Date" value={formatDate(settlement.joiningDate)} />
                                <Detail label="Last Working Day" value={formatDate(settlement.exitDate)} />
                                <Detail label="Exit Reason" value={exitReasonLabel(settlement.exitReason)} />
                                <Detail label="Years Counted" value={`${settlement.yearsCounted} years`} />
                                <Detail label="Submitted" value={formatDate(settlement.submittedAt)} />
                                <Detail
                                    label="Reviewed By"
                                    value={
                                        settlement.reviewedBy
                                            ? `${settlement.reviewedBy.name ?? settlement.reviewedBy.email} · ${formatDate(settlement.reviewedAt)}`
                                            : "—"
                                    }
                                />
                            </div>

                            {settlement.status === "PAID" && (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Detail label="Paid On" value={formatDate(settlement.paidAt)} />
                                    <Detail label="Payment Reference" value={settlement.paymentRef ?? "—"} />
                                </div>
                            )}

                            {settlement.rejectionReason && (
                                <p className="rounded-lg border border-red-600/30 bg-red-500/10 p-3 text-sm text-red-700">
                                    Rejected: {settlement.rejectionReason}
                                </p>
                            )}

                            {settlement.notes && (
                                <div>
                                    <p className="mb-2 text-sm font-semibold">Notes</p>
                                    <p className="whitespace-pre-wrap rounded-xl border bg-muted/20 p-3 text-sm text-muted-foreground">
                                        {settlement.notes}
                                    </p>
                                </div>
                            )}
                        </div>

                        <DialogFooter>
                            <Button variant="outline" className="cursor-pointer" onClick={onClose}>
                                Close
                            </Button>

                            {settlement.status === "DRAFT" && (
                                <>
                                    <Button
                                        variant="outline"
                                        className="cursor-pointer"
                                        onClick={() => onAction("EDIT", settlement)}
                                    >
                                        <Edit className="mr-2 h-4 w-4" />
                                        Edit
                                    </Button>
                                    <Button className="cursor-pointer" onClick={() => onAction("SUBMIT", settlement)}>
                                        <Send className="mr-2 h-4 w-4" />
                                        Submit for approval
                                    </Button>
                                </>
                            )}
                            {settlement.status === "SUBMITTED" && (
                                <Button className="cursor-pointer" onClick={() => onAction("APPROVE", settlement)}>
                                    <CheckCircle2 className="mr-2 h-4 w-4" />
                                    Approve
                                </Button>
                            )}
                            {settlement.status === "APPROVED" && (
                                <Button className="cursor-pointer" onClick={() => onAction("PAY", settlement)}>
                                    <Banknote className="mr-2 h-4 w-4" />
                                    Mark as paid
                                </Button>
                            )}
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}


// Table columns


const getColumns = (onAction: OnAction): ColumnDef<GratuitySettlement>[] => [
    {
        accessorKey: "settlementCode",
        header: "Settlement",
        cell: ({ row }) => (
            <div>
                <p className="font-medium">{row.original.settlementCode}</p>
                <p className="text-xs text-muted-foreground">{formatDate(row.original.createdAt)}</p>
            </div>
        ),
    },
    {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
            <div>
                <p className="font-medium">{employeeName(row.original)}</p>
                <p className="text-xs text-muted-foreground">
                    {row.original.employee.employeeCode ?? "—"} · {row.original.employee.branch?.name ?? "—"}
                </p>
            </div>
        ),
    },
    {
        id: "exit",
        header: "Exit",
        cell: ({ row }) => (
            <div>
                <p>{formatDate(row.original.exitDate)}</p>
                <p className="text-xs text-muted-foreground">{exitReasonLabel(row.original.exitReason)}</p>
            </div>
        ),
    },
    {
        id: "years",
        header: "Service",
        cell: ({ row }) => `${row.original.yearsCounted} yrs counted`,
    },
    {
        accessorKey: "payableAmount",
        header: "Payable Amount",
        cell: ({ row }) => <span className="font-semibold">{formatAmount(row.original.payableAmount)}</span>,
    },
    {
        accessorKey: "status",
        header: "Status",
        filterFn: (row, columnId, value: GratuityStatus) => row.getValue<GratuityStatus>(columnId) === value,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
            const s = row.original;

            return (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="Settlement actions">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onAction("VIEW", s)}>
                            <Eye className="mr-2 h-4 w-4" />
                            View
                        </DropdownMenuItem>

                        {s.status === "DRAFT" && (
                            <>
                                <DropdownMenuItem onClick={() => onAction("EDIT", s)}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onAction("SUBMIT", s)}>
                                    <Send className="mr-2 h-4 w-4" />
                                    Submit for approval
                                </DropdownMenuItem>
                            </>
                        )}

                        {s.status === "SUBMITTED" && (
                            <>
                                <DropdownMenuItem onClick={() => onAction("APPROVE", s)}>
                                    <CheckCircle2 className="mr-2 h-4 w-4 text-green-600" />
                                    Approve
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onAction("REJECT", s)}>
                                    <XCircle className="mr-2 h-4 w-4 text-red-600" />
                                    Reject
                                </DropdownMenuItem>
                            </>
                        )}

                        {s.status === "APPROVED" && (
                            <DropdownMenuItem onClick={() => onAction("PAY", s)}>
                                <Banknote className="mr-2 h-4 w-4 text-green-600" />
                                Mark as paid
                            </DropdownMenuItem>
                        )}

                        {["DRAFT", "SUBMITTED", "APPROVED"].includes(s.status) && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => onAction("CANCEL", s)}>
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Cancel settlement
                                </DropdownMenuItem>
                            </>
                        )}

                        {["DRAFT", "CANCELLED"].includes(s.status) && (
                            <DropdownMenuItem onClick={() => onAction("DELETE", s)}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            );
        },
    },
];


// Page


export default function GratuitySettlements() {
    const { user } = useAuthStore();
    const canView = canViewModule(user, "gratuity_settlements");

    const {
        data: settlements = noSettlements,
        isLoading,
        isError,
        error,
        refetch,
    } = useGratuitySettlements(canView);
    const { data: rules = [] } = useGratuityRules(undefined, canView);
    const { data: employees = [] } = useGratuityEmployees(canView);

    const save = useSaveGratuitySettlement();
    const flow = useSettlementWorkflow();

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | GratuityStatus>("ALL");
    const [formState, setFormState] = useState<{ open: boolean; settlement: GratuitySettlement | null }>({
        open: false,
        settlement: null,
    });
    const [viewing, setViewing] = useState<GratuitySettlement | null>(null);
    const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
    const [reasonFor, setReasonFor] = useState<ReasonTarget | null>(null);
    const [payFor, setPayFor] = useState<GratuitySettlement | null>(null);

    const editing = formState.settlement;

    // ---------- form + live preview ----------
    const form = useForm<SettlementFormValues>({
        resolver: zodResolver(settlementSchema),
        defaultValues: settlementDefaults,
        mode: "onTouched",
    });
    const {
        register,
        handleSubmit,
        reset,
        control,
        formState: { errors },
    } = form;

    const watched = useWatch({ control });
    const [debounced] = useDebounce(watched, 500);

    const previewPayload = useMemo(
        () => (formState.open ? toPreviewPayload(debounced) : null),
        [debounced, formState.open],
    );
    const preview = useGratuityPreview(previewPayload);
    const notEligible = preview.data?.eligible === false;

    const selectedEmployee = useMemo(
        () => employees.find((employee) => employee.id === watched.employeeId),
        [employees, watched.employeeId],
    );
    const ruleChoices = useMemo(
        () => rules.filter((rule) => rule.isActive || rule.id === editing?.ruleId),
        [rules, editing?.ruleId],
    );

    const openForm = useCallback(
        (settlement: GratuitySettlement | null) => {
            setViewing(null);
            reset(settlement ? toSettlementForm(settlement) : settlementDefaults);
            setFormState({ open: true, settlement });
        },
        [reset],
    );

    const closeForm = useCallback(() => {
        setFormState({ open: false, settlement: null });
        reset(settlementDefaults);
    }, [reset]);

    const onSubmit = (values: SettlementFormValues) =>
        save.mutate({ id: editing?.id, payload: toSettlementPayload(values) },
            notify(editing ? "Draft updated successfully" : "Draft saved. Submit it for approval from the menu.",
                closeForm,
            ),
        );

    // ---------- row actions ----------
    const handleAction = useCallback<OnAction>(
        (action, settlement) => {
            setViewing(null);

            if (action === "VIEW") setViewing(settlement);
            else if (action === "EDIT") openForm(settlement);
            else if (action === "PAY") setPayFor(settlement);
            else if (action === "REJECT" || action === "CANCEL") setReasonFor({ kind: action, settlement });
            else setConfirmTarget({ kind: action, settlement });
        },
        [openForm],
    );

    const runConfirm = () => {
        if (!confirmTarget) return;
        const { kind, settlement } = confirmTarget;
        const done = notify(confirmCopy[kind](settlement).success);

        if (kind === "SUBMIT") flow.submit.mutate(settlement.id, done);
        else if (kind === "APPROVE") {
            flow.review.mutate({ id: settlement.id, body: { action: "APPROVE" } }, done);
        } else flow.remove.mutate(settlement.id, done);
    };

    const submitReason = (reason: string) => {
        if (!reasonFor) return;
        const { kind, settlement } = reasonFor;
        const done = notify(kind === "REJECT" ? "Settlement rejected" : "Settlement cancelled", () =>
            setReasonFor(null),
        );

        if (kind === "REJECT") {
            flow.review.mutate({ id: settlement.id, body: { action: "REJECT", rejectionReason: reason } }, done);
        } else {
            flow.cancel.mutate({ id: settlement.id, reason }, done);
        }
    };

    const submitPayment = (values: PayFormValues) => {
        if (!payFor) return;

        flow.pay.mutate(
            {
                id: payFor.id,
                body: {
                    paidAt: values.paidAt,
                    paymentMethod: values.paymentMethod,
                    paymentRef: values.paymentRef.trim(),
                },
            },
            notify("Settlement marked as paid", () => setPayFor(null)),
        );
    };

    // ---------- table ----------
    const columns = useMemo(() => getColumns(handleAction), [handleAction]);
    const columnFilters = useMemo(
        () => (statusFilter === "ALL" ? [] : [{ id: "status", value: statusFilter }]),
        [statusFilter],
    );

    const table = useReactTable({
        data: settlements,
        columns,
        state: { globalFilter: search.trim(), columnFilters },
        globalFilterFn: searchFilter,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: { pagination: { pageSize: 10 } },
    });

    const { pageIndex, pageSize } = table.getState().pagination;
    const total = table.getFilteredRowModel().rows.length;
    const rows = table.getRowModel().rows;

    // ---------- stats ----------
    const stats = useMemo(() => {
        const sum = (list: GratuitySettlement[]) => list.reduce((acc, s) => acc + Number(s.payableAmount), 0);
        const approved = settlements.filter((s) => s.status === "APPROVED");
        const paid = settlements.filter((s) => s.status === "PAID");

        return [
            {
                title: "Total Settlements",
                value: String(settlements.length),
                note: "All records",
                icon: FileText,
                tone: "bg-primary/10 text-primary",
            },
            {
                title: "Pending Approval",
                value: String(settlements.filter((s) => s.status === "SUBMITTED").length),
                note: "Waiting for review",
                icon: Clock3,
                tone: "bg-amber-500/10 text-amber-600",
            },
            {
                title: "Approved, Unpaid",
                value: formatAmount(sum(approved)),
                note: `${approved.length} settlement(s) to pay`,
                icon: HandCoins,
                tone: "bg-blue-500/10 text-blue-600",
            },
            {
                title: "Total Paid",
                value: formatAmount(sum(paid)),
                note: `${paid.length} settlement(s)`,
                icon: CheckCircle2,
                tone: "bg-green-500/10 text-green-600",
            },
        ];
    }, [settlements]);

    if (!canView) return null;

    const copy = confirmTarget ? confirmCopy[confirmTarget.kind](confirmTarget.settlement) : null;

    return (
        <div className="space-y-5 p-4 md:p-6">
            {/* Header */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                    Calculate, approve and pay gratuity when an employee leaves.
                </p>
                <Button variant="add" className="cursor-pointer" onClick={() => openForm(null)}>
                    <CirclePlus className="mr-2 h-4 w-4" />
                    New Settlement
                </Button>
            </div>

            {/* Summary cards */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {stats.map(({ title, value, note, icon: Icon, tone }) => (
                    <Card key={title} className="rounded-xl p-5">
                        <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm text-muted-foreground">{title}</p>
                                <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
                                <p className="mt-1 text-xs text-muted-foreground">{note}</p>
                            </div>
                            <div className={cn("shrink-0 rounded-lg p-3", tone)}>
                                <Icon className="h-5 w-5" />
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            {/* Directory */}
            {isError ? (
                <Card className="flex flex-col items-center gap-3 rounded-xl p-8 text-center">
                    <p className="text-sm text-destructive">{error?.message ?? "Unable to load gratuity settlements."}</p>
                    <Button variant="outline" size="sm" onClick={() => refetch()}>
                        Try again
                    </Button>
                </Card>
            ) : (
                <Card className="overflow-hidden rounded-xl border">
                    <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <CardTitle className="text-base">Settlement Directory</CardTitle>
                            <CardDescription className="mt-1">Gratuity settlements for exiting employees</CardDescription>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                            <select
                                value={statusFilter}
                                onChange={(event) => setStatusFilter(event.target.value as "ALL" | GratuityStatus)}
                                className={`${selectClass} sm:w-44`}
                            >
                                {/* <option value="ALL">All Status</option> */}
                                {settlementStatusOptions.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>

                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Search employee or code..."
                                    className="pl-9"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/40">
                                {table.getHeaderGroups().map((group) => (
                                    <tr key={group.id} className="border-y">
                                        {group.headers.map((header) => (
                                            <th key={header.id} className="whitespace-nowrap px-4 py-3 text-left font-medium">
                                                {flexRender(header.column.columnDef.header, header.getContext())}
                                            </th>
                                        ))}
                                    </tr>
                                ))}
                            </thead>
                            <tbody>
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={columns.length} className="py-10 text-center">
                                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                                        </td>
                                    </tr>
                                ) : rows.length ? (
                                    rows.map((row) => (
                                        <tr key={row.id} className="border-b last:border-0 hover:bg-muted/30">
                                            {row.getVisibleCells().map((cell) => (
                                                <td key={cell.id} className="whitespace-nowrap px-4 py-3">
                                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                </td>
                                            ))}
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                                            <HandCoins className="mx-auto mb-2 h-8 w-8 opacity-40" />
                                            No gratuity settlements found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-muted-foreground">
                            Showing {total ? pageIndex * pageSize + 1 : 0} - {Math.min((pageIndex + 1) * pageSize, total)}{" "}
                            of {total} settlements
                        </p>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => table.previousPage()}
                                disabled={!table.getCanPreviousPage()}
                            >
                                <ChevronLeft className="mr-1 h-4 w-4" />
                                Previous
                            </Button>
                            <span className="text-xs tabular-nums text-muted-foreground">
                                Page {pageIndex + 1} of {Math.max(table.getPageCount(), 1)}
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => table.nextPage()}
                                disabled={!table.getCanNextPage()}
                            >
                                Next
                                <ChevronRight className="ml-1 h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </Card>
            )}

            {/* New / Edit */}
            <Dialog open={formState.open} onOpenChange={(open) => !open && closeForm()}>
                <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{editing ? `Edit ${editing.settlementCode}` : "New Gratuity Settlement"}</DialogTitle>
                        <DialogDescription>
                            Select an employee and rule. Salary is taken from the employee profile and the amount is
                            calculated by the server.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field
                                id="employeeId"
                                label="Employee *"
                                error={errors.employeeId?.message}
                                hint={
                                    selectedEmployee && !selectedEmployee.joiningDate
                                        ? "Joining date is missing. Update the employee profile first."
                                        : undefined
                                }
                            >
                                {editing ? (
                                    // disabled select ki value form me nahi jati, isliye edit me sirf naam dikhate hain
                                    <Input id="employeeId" readOnly value={employeeName(editing)} className="bg-muted" />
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

                            <Field
                                id="ruleId"
                                label="Gratuity Rule *"
                                error={errors.ruleId?.message}
                                hint="Use the fixed-term rule for contract staff."
                            >
                                <select id="ruleId" className={selectClass} {...register("ruleId")}>
                                    <option value="">Choose rule</option>
                                    {ruleChoices.map((rule) => (
                                        <option key={rule.id} value={rule.id}>
                                            {rule.name}
                                            {!rule.isActive ? " (inactive)" : ""}
                                        </option>
                                    ))}
                                </select>
                            </Field>

                            {selectedEmployee && (
                                <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-4">
                                    <Detail label="Joining Date" value={formatDate(selectedEmployee.joiningDate)} />
                                    <Detail
                                        label="Employment Type"
                                        value={selectedEmployee.employmentType
                                            ? startCase(selectedEmployee.employmentType.toLowerCase())
                                            : "—"
                                        }
                                    />
                                    <Detail label="Basic Salary" value={formatAmount(selectedEmployee.basicSalary)} />
                                    <Detail
                                        label="Dearness Allowance"
                                        value={formatAmount(selectedEmployee.dearnessAllowance)}
                                    />
                                </div>
                            )}

                            <Field id="exitDate" label="Last Working Day *" error={errors.exitDate?.message}>
                                <Input
                                    id="exitDate"
                                    type="date"
                                    min={
                                        selectedEmployee?.joiningDate
                                            ? dayjs(selectedEmployee.joiningDate).format("YYYY-MM-DD")
                                            : undefined
                                    }
                                    {...register("exitDate")}
                                />
                            </Field>

                            <Field
                                id="exitReason"
                                label="Exit Reason *"
                                error={errors.exitReason?.message}
                                hint="Death or disability skips the minimum service rule."
                            >
                                <select id="exitReason" className={selectClass} {...register("exitReason")}>
                                    {exitReasonOptions.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>

                        <PreviewPanel hasInput={previewPayload !== null} preview={preview} />

                        <Field id="notes" label="Notes (optional)" error={errors.notes?.message}>
                            <Textarea id="notes" rows={2} placeholder="Remarks for the approver..." {...register("notes")} />
                        </Field>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                className="cursor-pointer"
                                onClick={closeForm}
                                disabled={save.isPending}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="add"
                                className="cursor-pointer"
                                disabled={save.isPending || notEligible}
                            >
                                {save.isPending ? "Saving..." : editing ? "Update Draft" : "Save as Draft"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ViewDialog settlement={viewing} onClose={() => setViewing(null)} onAction={handleAction} />

            <ReasonDialog
                target={reasonFor}
                pending={flow.review.isPending || flow.cancel.isPending}
                onClose={() => setReasonFor(null)}
                onSubmit={submitReason}
            />

            <PayDialog
                target={payFor}
                pending={flow.pay.isPending}
                onClose={() => setPayFor(null)}
                onSubmit={submitPayment}
            />

            <AlertDialog open={!!confirmTarget} onOpenChange={(open) => !open && setConfirmTarget(null)}>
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