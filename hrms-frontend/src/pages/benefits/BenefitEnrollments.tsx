import { useMemo, useState, type ReactNode } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
    flexRender,
    getCoreRowModel,
    useReactTable,
    type ColumnDef,
} from "@tanstack/react-table";
import {
    CalendarDays,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    Clock3,
    Eye,
    FileText,
    Heart,
    Loader2,
    MoreHorizontal,
    Pencil,
    Plus,
    Search,
    Trash2,
    UserPlus,
    UserRound,
    Users,
    X,
    XCircle,
} from "lucide-react";

import { getBenefitPlans } from "@/services/benefitPlan.service";
import {
    useBenefitEnrollments,
    useCancelBenefitEnrollment,
    useCreateBenefitEnrollment,
    useDeleteBenefitEnrollment,
    useReviewBenefitEnrollment,
    useUpdateBenefitEnrollment,
} from "@/hooks/benefitEnrollment.hooks";
import {
    createBenefitEnrollmentSchema,
    reviewBenefitEnrollmentSchema,
    cancelBenefitEnrollmentSchema,
} from "@/validation/benefitEnrollment.validation";
import type {
    BenefitDependent,
    BenefitEnrollment,
    BenefitEnrollmentStatus,
    CreateBenefitEnrollmentFormValues,
    CreateBenefitEnrollmentInput,
    GetBenefitEnrollmentsInput,
    ReviewBenefitEnrollmentInput,
    CancelBenefitEnrollmentInput,
} from "@/types/benefitEnrollment.types";
import type {
    BenefitPlan,
    GetBenefitPlansInput,
} from "@/types/benefitPlan.types";
import { useAuthStore } from "@/store/auth.store";
import {
    canViewModule,
    canCreateInModule as canCreateModule,
    canEditInModule as canEditModule,
    canDeleteInModule as canDeleteModule,
} from "@/utilis/roleUtils";
import { getEmployees } from "@/services/employee.service";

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
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type EmployeeOption = {
    id: string;
    name: string;
    email: string;
    employeeCode: string;
    designation: string | null;
    employmentType: string | null;
    joiningDate: string | null;
    isActive: boolean;
};

type EmployeeApiRecord = {
    id?: unknown;
    name?: unknown;
    email?: unknown;
    employeeCode?: unknown;
    designation?: unknown;
    employmentType?: unknown;
    joiningDate?: unknown;
    isActive?: unknown;
};

const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const statusOptions: {
    value: BenefitEnrollmentStatus;
    label: string;
    className: string;
}[] = [
        {
            value: "DRAFT",
            label: "Draft",
            className: "bg-muted text-muted-foreground",
        },
        {
            value: "PENDING",
            label: "Pending",
            className:
                "border-amber-500/30 bg-amber-500/10 text-amber-700",
        },
        {
            value: "ACTIVE",
            label: "Active",
            className:
                "border-green-500/30 bg-green-500/10 text-green-700",
        },
        {
            value: "REJECTED",
            label: "Rejected",
            className:
                "border-red-500/30 bg-red-500/10 text-red-700",
        },
        {
            value: "CANCELLED",
            label: "Cancelled",
            className: "border-muted bg-muted text-muted-foreground",
        },
        {
            value: "EXPIRED",
            label: "Expired",
            className: "border-muted bg-muted text-muted-foreground",
        },
    ];

const relationshipOptions = [
    ["SPOUSE", "Spouse"],
    ["CHILD", "Child"],
    ["FATHER", "Father"],
    ["MOTHER", "Mother"],
    ["FATHER_IN_LAW", "Father-in-law"],
    ["MOTHER_IN_LAW", "Mother-in-law"],
    ["OTHER", "Other"],
] as const;

const genderOptions = [
    ["", "Not specified"],
    ["MALE", "Male"],
    ["FEMALE", "Female"],
    ["OTHER", "Other"],
] as const;

const enrollmentTypeOptions = [
    ["ADMIN_ENROLLMENT", "Admin enrollment"],
    ["NEW_HIRE", "New hire"],
    ["OPEN_ENROLLMENT", "Open enrollment"],
    ["LIFE_EVENT", "Life event"],
] as const;

const formatDate = (value?: string | null) =>
    value ? dayjs(value).format("DD MMM YYYY") : "—";

const formatMoney = (
    value: number | string,
    currency: string,
) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: currency || "INR",
        maximumFractionDigits: 2,
    }).format(Number(value) || 0);

const labelFor = (
    options: readonly (readonly [string, string])[],
    value?: string | null,
) =>
    options.find(([key]) => key === value)?.[1] ??
    value ??
    "—";

const statusLabel = (status: BenefitEnrollmentStatus) =>
    statusOptions.find((item) => item.value === status)?.label ??
    status;

const statusClass = (status: BenefitEnrollmentStatus) =>
    statusOptions.find((item) => item.value === status)?.className ??
    "";

function Field({
    id,
    label,
    error,
    children,
}: {
    id?: string;
    label: string;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            {children}
            {error && (
                <p className="text-xs text-destructive">{error}</p>
            )}
        </div>
    );
}

function Section({
    icon: Icon,
    title,
    children,
}: {
    icon: typeof UserRound;
    title: string;
    children: ReactNode;
}) {
    return (
        <section className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2">
                <Icon className="h-4 w-4 text-primary" />
                <h3 className="font-semibold">{title}</h3>
            </div>
            {children}
        </section>
    );
}

function Detail({
    label,
    value,
}: {
    label: string;
    value: ReactNode;
}) {
    return (
        <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <div className="mt-1 text-sm font-semibold">
                {value}
            </div>
        </div>
    );
}

function readEmployeeOptions(response: unknown): EmployeeOption[] {
    if (!response || typeof response !== "object") return [];

    const axiosResponse = response as { data?: unknown };
    const body = axiosResponse.data;

    const bodyObject =
        body && typeof body === "object"
            ? (body as { data?: unknown })
            : undefined;

    const records = Array.isArray(body)
        ? body
        : Array.isArray(bodyObject?.data)
            ? bodyObject.data
            : [];

    return records.flatMap((record): EmployeeOption[] => {
        if (!record || typeof record !== "object") return [];

        const item = record as EmployeeApiRecord;

        if (
            typeof item.id !== "string" ||
            typeof item.name !== "string" ||
            typeof item.employeeCode !== "string"
        ) {
            return [];
        }

        return [
            {
                id: item.id,
                name: item.name,
                email:
                    typeof item.email === "string"
                        ? item.email
                        : "",
                employeeCode: item.employeeCode,
                designation:
                    typeof item.designation === "string"
                        ? item.designation
                        : null,
                employmentType:
                    typeof item.employmentType === "string"
                        ? item.employmentType
                        : null,
                joiningDate:
                    typeof item.joiningDate === "string"
                        ? item.joiningDate
                        : null,
                isActive: item.isActive !== false,
            },
        ];
    });
}

function getPlanDependentLimits(plan: BenefitPlan) {
    const spouse = plan.coversSpouse ? plan.maxSpouse : 0;
    const child = plan.coversChildren ? plan.maxChildren : 0;
    const parent = plan.coversParents ? plan.maxParents : 0;

    return {
        spouse,
        child,
        parent,
        total: spouse + child + parent,
    };
}

function normalizeEmploymentType(value: string) {
    return value
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, "_");
}

function isPlanEligible(
    employee: EmployeeOption,
    plan: BenefitPlan,
    enrollmentDate: string,
) {
    if (plan.isActive !== true || employee.isActive !== true) {
        return false;
    }

    const eligibleTypes = plan.eligibleEmployeeTypes ?? [];

    if (eligibleTypes.length > 0) {
        if (!employee.employmentType) return false;

        const employeeType = normalizeEmploymentType(
            employee.employmentType,
        );

        const isTypeEligible = eligibleTypes.some(
            (type) =>
                normalizeEmploymentType(type) === employeeType,
        );

        if (!isTypeEligible) return false;
    }

    if (plan.minTenureDays > 0) {
        if (!employee.joiningDate || !enrollmentDate) {
            return false;
        }

        const tenureDays = dayjs(enrollmentDate).diff(
            dayjs(employee.joiningDate),
            "day",
        );

        if (tenureDays < plan.minTenureDays) {
            return false;
        }
    }

    return true;
}

function getDefaultValues(): CreateBenefitEnrollmentFormValues {
    return {
        employeeId: "",
        planId: "",
        enrollmentType: "ADMIN_ENROLLMENT",
        enrollmentDate: dayjs().format("YYYY-MM-DD"),
        effectiveDate: dayjs().format("YYYY-MM-DD"),
        endDate: null,
        notes: null,
        dependents: [],
    };
}

export default function BenefitEnrollments() {
    const user = useAuthStore((state) => state.user);

    const canView = canViewModule(
        user,
        "benefit_enrollments",
    );
    const canCreate = canCreateModule(
        user,
        "benefit_enrollments",
    );
    const canEdit = canEditModule(
        user,
        "benefit_enrollments",
    );
    const canDelete = canDeleteModule(
        user,
        "benefit_enrollments",
    );

    const [search, setSearch] = useState("");
    const [status, setStatus] =
        useState<GetBenefitEnrollmentsInput["status"]>("ALL");
    const [planFilter, setPlanFilter] = useState("ALL");
    const [page, setPage] = useState(1);

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] =
        useState<BenefitEnrollment | null>(null);
    const [viewing, setViewing] =
        useState<BenefitEnrollment | null>(null);

    const [reviewing, setReviewing] = useState<{
        enrollment: BenefitEnrollment;
        action: "APPROVE" | "REJECT";
    } | null>(null);

    const [cancelling, setCancelling] =
        useState<BenefitEnrollment | null>(null);
    const [deleting, setDeleting] =
        useState<BenefitEnrollment | null>(null);

    const [reviewComments, setReviewComments] = useState("");
    const [rejectionReason, setRejectionReason] = useState("");
    const [cancelReason, setCancelReason] = useState("");
    const [actionError, setActionError] = useState("");

    // Enrollment filters
    const filters: GetBenefitEnrollmentsInput = {
        search: search.trim() || undefined,
        status,
        planId: planFilter === "ALL" ? undefined : planFilter,
        page,
        limit: 10,
        sortBy: "createdAt",
        sortOrder: "desc",
    };

    const enrollmentQuery = useBenefitEnrollments(
        filters,
        canView,
    );

    const enrollments = enrollmentQuery.data?.data ?? [];
    const pagination = enrollmentQuery.data?.pagination;

    // Employees
    const employeeQuery = useQuery({
        queryKey: ["benefit-enrollment-employees"],
        queryFn: async () =>
            readEmployeeOptions(await getEmployees()),
        enabled: canView,
        staleTime: 60_000,
    });

    const employees = employeeQuery.data ?? [];

    // Benefit plans
    const planFilters: GetBenefitPlansInput = {
        page: 1,
        limit: 100,
        status: "ALL",
        sortBy: "createdAt",
        sortOrder: "desc",
    };

    const planQuery = useQuery({
        queryKey: ["benefit-enrollment-plans", planFilters],
        queryFn: () => getBenefitPlans(planFilters),
        enabled: canView,
        staleTime: 60_000,
    });

    // API response: { success, data: BenefitPlan[], pagination }
    const plans = planQuery.data?.data ?? [];

    const createMutation = useCreateBenefitEnrollment();
    const updateMutation = useUpdateBenefitEnrollment();
    const reviewMutation = useReviewBenefitEnrollment();
    const cancelMutation = useCancelBenefitEnrollment();
    const deleteMutation = useDeleteBenefitEnrollment();

    const form = useForm<
        CreateBenefitEnrollmentFormValues,
        unknown,
        CreateBenefitEnrollmentInput
    >({
        resolver: zodResolver(createBenefitEnrollmentSchema),
        defaultValues: getDefaultValues(),
        mode: "onTouched",
    });

    const {
        fields,
        append,
        remove,
        replace,
    } = useFieldArray({
        control: form.control,
        name: "dependents",
    });

    const employeeId = form.watch("employeeId");
    const planId = form.watch("planId");
    const enrollmentDate = form.watch("enrollmentDate") ?? "";

    const selectedEmployee = employees.find(
        (item) => item.id === employeeId,
    );

    const selectedPlan = plans.find(
        (item) => item.id === planId,
    );

    // Keep eligibility separate from the complete plan list.
    const eligiblePlans = useMemo(() => {
        if (!selectedEmployee) return [];

        return plans.filter((plan) =>
            isPlanEligible(
                selectedEmployee,
                plan,
                enrollmentDate,
            ),
        );
    }, [plans, selectedEmployee, enrollmentDate]);

    const limits = selectedPlan
        ? getPlanDependentLimits(selectedPlan)
        : null;

    const openCreate = () => {
        setEditing(null);
        form.reset(getDefaultValues());
        setFormOpen(true);
    };

    const openEdit = (enrollment: BenefitEnrollment) => {
        setEditing(enrollment);

        form.reset({
            employeeId: enrollment.employeeId,
            planId: enrollment.planId,
            enrollmentType: enrollment.enrollmentType,
            enrollmentDate:
                enrollment.enrollmentDate.slice(0, 10),
            effectiveDate:
                enrollment.effectiveDate.slice(0, 10),
            endDate:
                enrollment.endDate?.slice(0, 10) ?? null,
            notes: enrollment.notes,
            dependents: enrollment.dependents.map(
                (dependent) => ({
                    firstName: dependent.firstName,
                    lastName: dependent.lastName,
                    relationship: dependent.relationship,
                    dateOfBirth:
                        dependent.dateOfBirth.slice(0, 10),
                    gender: dependent.gender,
                    isCovered: dependent.isCovered,
                }),
            ),
        });

        setViewing(null);
        setFormOpen(true);
    };

    const closeForm = () => {
        setFormOpen(false);
        setEditing(null);
        form.reset(getDefaultValues());
    };

    const handleEmployeeChange = () => {
        form.setValue("planId", "", {
            shouldValidate: true,
        });
        form.setValue("effectiveDate", "", {
            shouldValidate: true,
        });
        form.setValue("endDate", null);
        replace([]);
    };

    const handleEnrollmentDateChange = () => {
        if (editing) return;

        form.setValue("planId", "", {
            shouldValidate: true,
        });
        form.setValue("effectiveDate", "", {
            shouldValidate: true,
        });
        form.setValue("endDate", null);
        replace([]);
    };

    const handlePlanChange = (
        selectedPlanId: string,
    ) => {
        replace([]);

        const plan = plans.find(
            (item) => item.id === selectedPlanId,
        );

        if (!plan) {
            form.setValue("effectiveDate", "");
            form.setValue("endDate", null);
            return;
        }

        const enrollmentDay =
            form.getValues("enrollmentDate") ||
            dayjs().format("YYYY-MM-DD");

        const waitingDate = dayjs(enrollmentDay).add(
            plan.waitingPeriodDays,
            "day",
        );

        const policyStart = dayjs(plan.policyStartDate);

        const start = waitingDate.isAfter(policyStart)
            ? waitingDate
            : policyStart;

        form.setValue(
            "effectiveDate",
            start.format("YYYY-MM-DD"),
            { shouldValidate: true },
        );

        form.setValue(
            "endDate",
            plan.policyEndDate
                ? dayjs(plan.policyEndDate).format("YYYY-MM-DD")
                : null,
            { shouldValidate: true },
        );
    };

    const submitForm = form.handleSubmit(async (values) => {
        try {
            if (editing) {
                await updateMutation.mutateAsync({
                    id: editing.id,
                    payload: {
                        effectiveDate: values.effectiveDate,
                        endDate: values.endDate,
                        notes: values.notes,
                        dependents: values.dependents,
                    },
                });

                toast.success(
                    "Benefit enrollment updated successfully",
                );
            } else {
                await createMutation.mutateAsync(values);

                toast.success(
                    "Benefit enrollment created successfully",
                );
            }

            closeForm();
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Unable to save enrollment",
            );
        }
    });

    const submitReview = async () => {
        if (!reviewing) return;

        setActionError("");

        const rawPayload =
            reviewing.action === "APPROVE"
                ? {
                    action: "APPROVE" as const,
                    comments: reviewComments || undefined,
                }
                : {
                    action: "REJECT" as const,
                    rejectionReason,
                };

        const parsed =
            reviewBenefitEnrollmentSchema.safeParse(
                rawPayload,
            );

        if (!parsed.success) {
            setActionError(
                parsed.error.issues[0]?.message ??
                "Enter valid review details",
            );
            return;
        }

        try {
            await reviewMutation.mutateAsync({
                id: reviewing.enrollment.id,
                payload:
                    parsed.data as ReviewBenefitEnrollmentInput,
            });

            toast.success(
                reviewing.action === "APPROVE"
                    ? "Enrollment approved successfully"
                    : "Enrollment rejected successfully",
            );

            setReviewing(null);
            setReviewComments("");
            setRejectionReason("");
        } catch (error) {
            setActionError(
                error instanceof Error
                    ? error.message
                    : "Review failed",
            );
        }
    };

    const submitCancel = async () => {
        if (!cancelling) return;

        setActionError("");

        const parsed =
            cancelBenefitEnrollmentSchema.safeParse({
                reason: cancelReason,
            });

        if (!parsed.success) {
            setActionError(
                parsed.error.issues[0]?.message ??
                "Enter a cancellation reason",
            );
            return;
        }

        try {
            await cancelMutation.mutateAsync({
                id: cancelling.id,
                payload:
                    parsed.data as CancelBenefitEnrollmentInput,
            });

            toast.success(
                "Enrollment cancelled successfully",
            );

            setCancelling(null);
            setCancelReason("");
        } catch (error) {
            setActionError(
                error instanceof Error
                    ? error.message
                    : "Cancellation failed",
            );
        }
    };

    const submitDelete = async () => {
        if (!deleting) return;

        try {
            await deleteMutation.mutateAsync(deleting.id);

            toast.success("Enrollment deleted successfully");
            setDeleting(null);
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Unable to delete enrollment",
            );
        }
    };

    const columns = useMemo<ColumnDef<BenefitEnrollment>[]>(
        () => [
            {
                accessorKey: "enrollmentCode",
                header: "Enrollment",
                cell: ({ row }) => (
                    <div>
                        <p className="font-medium">
                            {row.original.enrollmentCode}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {formatDate(
                                row.original.enrollmentDate,
                            )}
                        </p>
                    </div>
                ),
            },
            {
                id: "employee",
                header: "Employee",
                cell: ({ row }) => (
                    <div>
                        <p className="font-medium">
                            {row.original.employee.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {row.original.employee.employeeCode} ·{" "}
                            {row.original.employee.branch?.name ?? "—"}
                        </p>
                    </div>
                ),
            },
            {
                id: "plan",
                header: "Benefit Plan",
                cell: ({ row }) => (
                    <div>
                        <p className="font-medium">
                            {row.original.plan.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {row.original.plan.code} ·{" "}
                            {row.original.plan.provider.name}
                        </p>
                    </div>
                ),
            },
            {
                id: "dependents",
                header: "Dependents",
                cell: ({ row }) =>
                    row.original.dependents.filter(
                        (dependent) => dependent.isCovered,
                    ).length,
            },
            {
                accessorKey: "effectiveDate",
                header: "Coverage Start",
                cell: ({ row }) =>
                    formatDate(row.original.effectiveDate),
            },
            {
                accessorKey: "status",
                header: "Status",
                cell: ({ row }) => (
                    <Badge
                        variant="outline"
                        className={statusClass(
                            row.original.status,
                        )}
                    >
                        {statusLabel(row.original.status)}
                    </Badge>
                ),
            },
            {
                id: "actions",
                header: "Actions",
                cell: ({ row }) => {
                    const enrollment = row.original;

                    const canReview =
                        canEdit &&
                        enrollment.status === "PENDING";

                    const canCancel =
                        canEdit &&
                        ["DRAFT", "PENDING", "ACTIVE"].includes(
                            enrollment.status,
                        );

                    const canRemove =
                        canDelete &&
                        [
                            "DRAFT",
                            "REJECTED",
                            "CANCELLED",
                        ].includes(enrollment.status);

                    const canUpdate =
                        canEdit &&
                        ["DRAFT", "PENDING"].includes(
                            enrollment.status,
                        );

                    return (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Enrollment actions"
                                >
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>

                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() =>
                                        setViewing(enrollment)
                                    }
                                >
                                    <Eye className="mr-2 h-4 w-4" />
                                    View
                                </DropdownMenuItem>

                                {canUpdate && (
                                    <DropdownMenuItem
                                        onClick={() =>
                                            openEdit(enrollment)
                                        }
                                    >
                                        <Pencil className="mr-2 h-4 w-4" />
                                        Edit
                                    </DropdownMenuItem>
                                )}

                                {canReview && (
                                    <>
                                        <DropdownMenuItem
                                            onClick={() => {
                                                setActionError("");
                                                setReviewing({
                                                    enrollment,
                                                    action: "APPROVE",
                                                });
                                            }}
                                        >
                                            <CheckCircle2 className="mr-2 h-4 w-4 text-green-600" />
                                            Approve
                                        </DropdownMenuItem>

                                        <DropdownMenuItem
                                            onClick={() => {
                                                setActionError("");
                                                setReviewing({
                                                    enrollment,
                                                    action: "REJECT",
                                                });
                                            }}
                                        >
                                            <XCircle className="mr-2 h-4 w-4 text-destructive" />
                                            Reject
                                        </DropdownMenuItem>
                                    </>
                                )}

                                {canCancel && (
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setActionError("");
                                            setCancelling(enrollment);
                                        }}
                                    >
                                        <XCircle className="mr-2 h-4 w-4" />
                                        Cancel enrollment
                                    </DropdownMenuItem>
                                )}

                                {canRemove && (
                                    <DropdownMenuItem
                                        className="text-destructive"
                                        onClick={() =>
                                            setDeleting(enrollment)
                                        }
                                    >
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    );
                },
            },
        ],
        [canEdit, canDelete],
    );

    const table = useReactTable({
        data: enrollments,
        columns,
        getCoreRowModel: getCoreRowModel(),
        manualPagination: true,
        pageCount: pagination?.totalPages ?? 0,
    });

    const total = pagination?.total ?? 0;
    const pageCount = pagination?.totalPages ?? 1;
    const from = total === 0 ? 0 : (page - 1) * 10 + 1;
    const to = Math.min(page * 10, total);

    if (!canView) return null;

    return (
        <div className="space-y-5 p-4 md:p-6">
            {/* Header */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    <div className="flex items-center gap-2">
                        <Users className="h-6 w-6 text-primary" />
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Benefit Enrollments
                        </h1>
                    </div>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage employee health insurance enrollment and
                        covered dependents.
                    </p>
                </div>

                {canCreate && (
                    <Button
                        variant="add"
                        className="cursor-pointer"
                        onClick={openCreate}
                    >
                        <Plus className="mr-2 h-4 w-4" />
                        New Enrollment
                    </Button>
                )}
            </div>

            {/* Summary cards */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    {
                        title: "Records on this page",
                        value: enrollments.length,
                        icon: ClipboardList,
                    },
                    {
                        title: "Active on this page",
                        value: enrollments.filter(
                            (item) => item.status === "ACTIVE",
                        ).length,
                        icon: CheckCircle2,
                    },
                    {
                        title: "Pending on this page",
                        value: enrollments.filter(
                            (item) => item.status === "PENDING",
                        ).length,
                        icon: Clock3,
                    },
                    {
                        title: "Covered dependents",
                        value: enrollments.reduce(
                            (sum, item) =>
                                sum +
                                item.dependents.filter(
                                    (dependent) =>
                                        dependent.isCovered,
                                ).length,
                            0,
                        ),
                        icon: Heart,
                    },
                ].map((item) => (
                    <Card
                        key={item.title}
                        className="rounded-xl p-4"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-muted-foreground">
                                    {item.title}
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums">
                                    {item.value}
                                </p>
                            </div>
                            <item.icon className="h-5 w-5 text-primary" />
                        </div>
                    </Card>
                ))}
            </div>

            {/* Enrollment directory */}
            <Card className="overflow-hidden rounded-xl">
                <div className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            Enrollment Directory
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Search and filter company benefit
                            enrollments.
                        </CardDescription>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                            value={planFilter}
                            onChange={(event) => {
                                setPlanFilter(event.target.value);
                                setPage(1);
                            }}
                            className={`${selectClass} sm:w-52`}
                        >
                            <option value="ALL">All plans</option>

                            {plans.map((plan) => (
                                <option
                                    key={plan.id}
                                    value={plan.id}
                                >
                                    {plan.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={status}
                            onChange={(event) => {
                                setStatus(
                                    event.target.value as GetBenefitEnrollmentsInput["status"],
                                );
                                setPage(1);
                            }}
                            className={`${selectClass} sm:w-40`}
                        >
                            <option value="ALL">All statuses</option>

                            {statusOptions.map((option) => (
                                <option
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </option>
                            ))}
                        </select>

                        <div className="relative sm:w-64">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                            <Input
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    setPage(1);
                                }}
                                placeholder="Search employee or plan..."
                                className="pl-9"
                            />
                        </div>
                    </div>
                </div>

                {enrollmentQuery.isError ? (
                    <div className="p-8 text-center">
                        <p className="text-sm text-destructive">
                            {enrollmentQuery.error.message}
                        </p>

                        <Button
                            className="mt-3 cursor-pointer"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                                enrollmentQuery.refetch()
                            }
                        >
                            Retry
                        </Button>
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/40">
                                    {table
                                        .getHeaderGroups()
                                        .map((group) => (
                                            <tr
                                                key={group.id}
                                                className="border-y"
                                            >
                                                {group.headers.map(
                                                    (header) => (
                                                        <th
                                                            key={header.id}
                                                            className="whitespace-nowrap px-4 py-3 text-left font-medium"
                                                        >
                                                            {header.isPlaceholder
                                                                ? null
                                                                : flexRender(
                                                                    header.column.columnDef.header,
                                                                    header.getContext(),
                                                                )}
                                                        </th>
                                                    ),
                                                )}
                                            </tr>
                                        ))}
                                </thead>

                                <tbody>
                                    {enrollmentQuery.isLoading ||
                                        employeeQuery.isLoading ||
                                        planQuery.isLoading ? (
                                        <tr>
                                            <td
                                                colSpan={columns.length}
                                                className="py-10 text-center"
                                            >
                                                <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                                            </td>
                                        </tr>
                                    ) : table.getRowModel().rows
                                        .length ? (
                                        table
                                            .getRowModel()
                                            .rows.map((row) => (
                                                <tr
                                                    key={row.id}
                                                    className="border-b last:border-0 hover:bg-muted/30"
                                                >
                                                    {row
                                                        .getVisibleCells()
                                                        .map((cell) => (
                                                            <td
                                                                key={cell.id}
                                                                className="whitespace-nowrap px-4 py-3"
                                                            >
                                                                {flexRender(
                                                                    cell.column.columnDef.cell,
                                                                    cell.getContext(),
                                                                )}
                                                            </td>
                                                        ))}
                                                </tr>
                                            ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={columns.length}
                                                className="py-10 text-center text-muted-foreground"
                                            >
                                                <ClipboardList className="mx-auto mb-2 h-8 w-8 opacity-40" />
                                                No enrollments found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-muted-foreground">
                                Showing {from}–{to} of {total} enrollments
                            </p>

                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setPage((current) =>
                                            Math.max(1, current - 1),
                                        )
                                    }
                                    disabled={
                                        page <= 1 ||
                                        enrollmentQuery.isFetching
                                    }
                                >
                                    <ChevronLeft className="mr-1 h-4 w-4" />
                                    Previous
                                </Button>

                                <span className="text-xs tabular-nums text-muted-foreground">
                                    Page {page} of{" "}
                                    {Math.max(pageCount, 1)}
                                </span>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setPage((current) =>
                                            Math.min(
                                                pageCount,
                                                current + 1,
                                            ),
                                        )
                                    }
                                    disabled={
                                        page >= pageCount ||
                                        enrollmentQuery.isFetching
                                    }
                                >
                                    Next
                                    <ChevronRight className="ml-1 h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </Card>

            {/* Create / Edit */}
            <Dialog
                open={formOpen}
                onOpenChange={(open) => {
                    if (!open) closeForm();
                    else setFormOpen(true);
                }}
            >
                <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>
                            {editing
                                ? "Edit Benefit Enrollment"
                                : "New Benefit Enrollment"}
                        </DialogTitle>

                        <DialogDescription>
                            Select an employee and eligible plan, then
                            add covered dependents.
                        </DialogDescription>
                    </DialogHeader>

                    <form
                        onSubmit={submitForm}
                        className="space-y-6"
                        noValidate
                    >
                        <Section
                            icon={UserRound}
                            title="Employee & Plan"
                        >
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field
                                    id="employeeId"
                                    label="Employee *"
                                    error={
                                        form.formState.errors.employeeId
                                            ?.message
                                    }
                                >
                                    <select
                                        id="employeeId"
                                        className={selectClass}
                                        disabled={Boolean(editing)}
                                        {...form.register("employeeId", {
                                            onChange:
                                                handleEmployeeChange,
                                        })}
                                    >
                                        <option value="">
                                            Choose employee
                                        </option>

                                        {employees
                                            .filter(
                                                (employee) =>
                                                    employee.isActive,
                                            )
                                            .map((employee) => (
                                                <option
                                                    key={employee.id}
                                                    value={employee.id}
                                                >
                                                    {employee.name} (
                                                    {employee.employeeCode})
                                                </option>
                                            ))}
                                    </select>
                                </Field>

                                <Field
                                    id="planId"
                                    label="Benefit Plan *"
                                    error={
                                        form.formState.errors.planId
                                            ?.message
                                    }
                                >
                                    <select
                                        id="planId"
                                        className={selectClass}
                                        disabled={
                                            !employeeId ||
                                            planQuery.isLoading ||
                                            Boolean(editing)
                                        }
                                        {...form.register("planId", {
                                            onChange: (event) =>
                                                handlePlanChange(
                                                    event.target.value,
                                                ),
                                        })}
                                    >
                                        <option value="">
                                            {planQuery.isLoading
                                                ? "Loading plans..."
                                                : !employeeId
                                                    ? "Select employee first"
                                                    : "Select benefit plan"}
                                        </option>

                                        {plans.map((plan) => {
                                            const eligible =
                                                selectedEmployee
                                                    ? isPlanEligible(
                                                        selectedEmployee,
                                                        plan,
                                                        enrollmentDate,
                                                    )
                                                    : false;

                                            const isCurrentPlan =
                                                editing?.planId ===
                                                plan.id;

                                            const disabled =
                                                !eligible &&
                                                !isCurrentPlan;

                                            return (
                                                <option
                                                    key={plan.id}
                                                    value={plan.id}
                                                    disabled={disabled}
                                                >
                                                    {plan.name} (
                                                    {plan.code})
                                                    {!plan.isActive
                                                        ? " · Inactive"
                                                        : !eligible &&
                                                            !isCurrentPlan
                                                            ? " · Not eligible"
                                                            : ""}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </Field>
                            </div>

                            {planQuery.isError && (
                                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
                                    <p className="text-sm text-destructive">
                                        {planQuery.error instanceof Error
                                            ? planQuery.error.message
                                            : "Unable to load benefit plans."}
                                    </p>

                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="mt-2"
                                        onClick={() =>
                                            planQuery.refetch()
                                        }
                                    >
                                        Retry loading plans
                                    </Button>
                                </div>
                            )}

                            {!planQuery.isLoading &&
                                !planQuery.isError &&
                                plans.length === 0 && (
                                    <p className="rounded-md bg-amber-500/10 p-3 text-xs text-amber-700">
                                        No benefit plans found. Create
                                        an active plan before enrolling
                                        an employee.
                                    </p>
                                )}

                            {selectedEmployee && (
                                <p className="text-xs text-muted-foreground">
                                    {selectedEmployee.designation ??
                                        "No designation"}{" "}
                                    ·{" "}
                                    {selectedEmployee.employmentType ??
                                        "Employment type not set"}{" "}
                                    · Joined{" "}
                                    {formatDate(
                                        selectedEmployee.joiningDate,
                                    )}
                                </p>
                            )}

                            {selectedEmployee &&
                                plans.length > 0 &&
                                eligiblePlans.length === 0 &&
                                !editing && (
                                    <p className="rounded-md bg-amber-500/10 p-3 text-xs text-amber-700">
                                        No plan is currently eligible
                                        for this employee. Check the
                                        employee's employment type,
                                        active status and minimum tenure
                                        requirements.
                                    </p>
                                )}

                            {selectedPlan && (
                                <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-4">
                                    <Detail
                                        label="Provider"
                                        value={
                                            selectedPlan.provider?.name ??
                                            "—"
                                        }
                                    />

                                    <Detail
                                        label="Coverage"
                                        value={`${formatMoney(
                                            selectedPlan.coverageAmount,
                                            selectedPlan.currency,
                                        )} · ${selectedPlan.coverageType.replaceAll("_", " ")}`}
                                    />

                                    <Detail
                                        label="Policy period"
                                        value={`${formatDate(
                                            selectedPlan.policyStartDate,
                                        )} – ${formatDate(
                                            selectedPlan.policyEndDate,
                                        )}`}
                                    />

                                    <Detail
                                        label="Premium"
                                        value={`${formatMoney(
                                            selectedPlan.premiumPerEmployee,
                                            selectedPlan.currency,
                                        )} / ${selectedPlan.premiumFrequency.toLowerCase()}`}
                                    />
                                </div>
                            )}
                        </Section>

                        <Section
                            icon={CalendarDays}
                            title="Enrollment Dates"
                        >
                            <div className="grid gap-4 md:grid-cols-3">
                                <Field
                                    id="enrollmentDate"
                                    label="Enrollment Date"
                                    error={
                                        form.formState.errors
                                            .enrollmentDate?.message
                                    }
                                >
                                    <Input
                                        id="enrollmentDate"
                                        type="date"
                                        disabled={Boolean(editing)}
                                        {...form.register(
                                            "enrollmentDate",
                                            {
                                                onChange:
                                                    handleEnrollmentDateChange,
                                            },
                                        )}
                                    />
                                </Field>

                                <Field
                                    id="effectiveDate"
                                    label="Coverage Effective Date *"
                                    error={
                                        form.formState.errors
                                            .effectiveDate?.message
                                    }
                                >
                                    <Input
                                        id="effectiveDate"
                                        type="date"
                                        {...form.register(
                                            "effectiveDate",
                                        )}
                                    />
                                </Field>

                                <Field
                                    id="endDate"
                                    label="Coverage End Date"
                                    error={
                                        form.formState.errors.endDate
                                            ?.message
                                    }
                                >
                                    <Input
                                        id="endDate"
                                        type="date"
                                        {...form.register("endDate", {
                                            setValueAs: (
                                                value: string,
                                            ) => value || null,
                                        })}
                                    />
                                </Field>
                            </div>

                            {selectedPlan && (
                                <p className="text-xs text-muted-foreground">
                                    Waiting period:{" "}
                                    {selectedPlan.waitingPeriodDays}{" "}
                                    day(s). Dates must remain within the
                                    plan policy period.
                                </p>
                            )}
                        </Section>

                        <Section
                            icon={Heart}
                            title="Covered Dependents"
                        >
                            {!selectedPlan ? (
                                <p className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
                                    Select a plan to configure
                                    dependents.
                                </p>
                            ) : !limits || limits.total === 0 ? (
                                <p className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
                                    This plan covers the employee only.
                                </p>
                            ) : (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-xs text-muted-foreground">
                                            Maximum allowed dependents:{" "}
                                            {limits.total}
                                        </p>

                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={
                                                fields.length >=
                                                limits.total
                                            }
                                            onClick={() =>
                                                append({
                                                    firstName: "",
                                                    lastName: null,
                                                    relationship: "SPOUSE",
                                                    dateOfBirth: "",
                                                    gender: null,
                                                    isCovered: true,
                                                })
                                            }
                                        >
                                            <UserPlus className="mr-2 h-4 w-4" />
                                            Add dependent
                                        </Button>
                                    </div>

                                    {fields.map((field, index) => (
                                        <div
                                            key={field.id}
                                            className="space-y-3 rounded-xl border p-4"
                                        >
                                            <div className="flex items-center justify-between">
                                                <p className="text-sm font-medium">
                                                    Dependent {index + 1}
                                                </p>

                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-destructive"
                                                    onClick={() =>
                                                        remove(index)
                                                    }
                                                >
                                                    <X className="mr-1 h-4 w-4" />
                                                    Remove
                                                </Button>
                                            </div>

                                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                                <Field
                                                    label="First name *"
                                                    error={
                                                        form.formState.errors
                                                            .dependents?.[
                                                            index
                                                        ]?.firstName?.message
                                                    }
                                                >
                                                    <Input
                                                        {...form.register(
                                                            `dependents.${index}.firstName`,
                                                        )}
                                                    />
                                                </Field>

                                                <Field
                                                    label="Last name"
                                                    error={
                                                        form.formState.errors
                                                            .dependents?.[
                                                            index
                                                        ]?.lastName?.message
                                                    }
                                                >
                                                    <Input
                                                        {...form.register(
                                                            `dependents.${index}.lastName`,
                                                        )}
                                                    />
                                                </Field>

                                                <Field
                                                    label="Relationship *"
                                                    error={
                                                        form.formState.errors
                                                            .dependents?.[
                                                            index
                                                        ]?.relationship
                                                            ?.message
                                                    }
                                                >
                                                    <select
                                                        className={selectClass}
                                                        {...form.register(
                                                            `dependents.${index}.relationship`,
                                                        )}
                                                    >
                                                        {relationshipOptions.map(
                                                            ([
                                                                value,
                                                                label,
                                                            ]) => (
                                                                <option
                                                                    key={
                                                                        value
                                                                    }
                                                                    value={
                                                                        value
                                                                    }
                                                                >
                                                                    {label}
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>
                                                </Field>

                                                <Field
                                                    label="Date of birth *"
                                                    error={
                                                        form.formState.errors
                                                            .dependents?.[
                                                            index
                                                        ]?.dateOfBirth
                                                            ?.message
                                                    }
                                                >
                                                    <Input
                                                        type="date"
                                                        max={dayjs().format(
                                                            "YYYY-MM-DD",
                                                        )}
                                                        {...form.register(
                                                            `dependents.${index}.dateOfBirth`,
                                                        )}
                                                    />
                                                </Field>

                                                <Field label="Gender">
                                                    <select
                                                        className={selectClass}
                                                        {...form.register(
                                                            `dependents.${index}.gender`,
                                                            {
                                                                setValueAs: (
                                                                    value: string,
                                                                ) =>
                                                                    value ||
                                                                    null,
                                                            },
                                                        )}
                                                    >
                                                        {genderOptions.map(
                                                            ([
                                                                value,
                                                                label,
                                                            ]) => (
                                                                <option
                                                                    key={
                                                                        value
                                                                    }
                                                                    value={
                                                                        value
                                                                    }
                                                                >
                                                                    {label}
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>
                                                </Field>

                                                <Field label="Coverage">
                                                    <select
                                                        className={selectClass}
                                                        {...form.register(
                                                            `dependents.${index}.isCovered`,
                                                            {
                                                                setValueAs: (
                                                                    value: string,
                                                                ) =>
                                                                    value ===
                                                                    "true",
                                                            },
                                                        )}
                                                    >
                                                        <option value="true">
                                                            Covered
                                                        </option>
                                                        <option value="false">
                                                            Not covered
                                                        </option>
                                                    </select>
                                                </Field>
                                            </div>
                                        </div>
                                    ))}
                                </>
                            )}
                        </Section>

                        <Section
                            icon={FileText}
                            title="Enrollment Details"
                        >
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field
                                    id="enrollmentType"
                                    label="Enrollment Type"
                                >
                                    <select
                                        id="enrollmentType"
                                        className={selectClass}
                                        {...form.register(
                                            "enrollmentType",
                                        )}
                                    >
                                        {enrollmentTypeOptions.map(
                                            ([value, label]) => (
                                                <option
                                                    key={value}
                                                    value={value}
                                                >
                                                    {label}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                </Field>

                                <Field
                                    id="notes"
                                    label="Notes"
                                    error={
                                        form.formState.errors.notes
                                            ?.message
                                    }
                                >
                                    <Textarea
                                        id="notes"
                                        rows={2}
                                        placeholder="Optional HR notes..."
                                        {...form.register("notes")}
                                    />
                                </Field>
                            </div>
                        </Section>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                className="cursor-pointer"
                                onClick={closeForm}
                            >
                                Close
                            </Button>

                            <Button
                                variant="add"
                                className="cursor-pointer"
                                type="submit"
                                disabled={
                                    createMutation.isPending ||
                                    updateMutation.isPending
                                }
                            >
                                {(createMutation.isPending ||
                                    updateMutation.isPending) && (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    )}

                                {editing
                                    ? "Update Enrollment"
                                    : "Create Enrollment"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* View details */}
            <Dialog
                open={Boolean(viewing)}
                onOpenChange={(open) =>
                    !open && setViewing(null)
                }
            >
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                    {viewing && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    Enrollment {viewing.enrollmentCode}
                                </DialogTitle>
                                <DialogDescription>
                                    Created{" "}
                                    {formatDate(viewing.createdAt)}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <Badge
                                    variant="outline"
                                    className={statusClass(viewing.status)}
                                >
                                    {statusLabel(viewing.status)}
                                </Badge>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Detail
                                        label="Employee"
                                        value={`${viewing.employee.name} (${viewing.employee.employeeCode})`}
                                    />

                                    <Detail
                                        label="Email"
                                        value={viewing.employee.email}
                                    />

                                    <Detail
                                        label="Designation / Branch"
                                        value={`${viewing.employee.designation ?? "—"} / ${viewing.employee.branch?.name ?? "—"}`}
                                    />

                                    <Detail
                                        label="Benefit plan"
                                        value={`${viewing.plan.name} (${viewing.plan.code})`}
                                    />

                                    <Detail
                                        label="Provider"
                                        value={viewing.plan.provider.name}
                                    />

                                    <Detail
                                        label="Coverage type"
                                        value={viewing.plan.coverageType.replaceAll(
                                            "_",
                                            " ",
                                        )}
                                    />

                                    <Detail
                                        label="Enrollment date"
                                        value={formatDate(
                                            viewing.enrollmentDate,
                                        )}
                                    />

                                    <Detail
                                        label="Effective date"
                                        value={formatDate(
                                            viewing.effectiveDate,
                                        )}
                                    />

                                    <Detail
                                        label="End date"
                                        value={formatDate(
                                            viewing.endDate,
                                        )}
                                    />

                                    <Detail
                                        label="Total premium"
                                        value={formatMoney(
                                            viewing.totalPremium,
                                            viewing.currency,
                                        )}
                                    />

                                    <Detail
                                        label="Employee contribution"
                                        value={formatMoney(
                                            viewing.employeeContribution,
                                            viewing.currency,
                                        )}
                                    />

                                    <Detail
                                        label="Employer contribution"
                                        value={formatMoney(
                                            viewing.employerContribution,
                                            viewing.currency,
                                        )}
                                    />
                                </div>

                                <div>
                                    <p className="mb-2 text-sm font-semibold">
                                        Dependents (
                                        {viewing.dependents.length})
                                    </p>

                                    {viewing.dependents.length ? (
                                        <div className="overflow-x-auto rounded-lg border">
                                            <table className="w-full text-sm">
                                                <thead className="bg-muted/40">
                                                    <tr>
                                                        <th className="px-3 py-2 text-left">
                                                            Name
                                                        </th>
                                                        <th className="px-3 py-2 text-left">
                                                            Relationship
                                                        </th>
                                                        <th className="px-3 py-2 text-left">
                                                            Date of birth
                                                        </th>
                                                        <th className="px-3 py-2 text-left">
                                                            Coverage
                                                        </th>
                                                    </tr>
                                                </thead>

                                                <tbody>
                                                    {viewing.dependents.map(
                                                        (
                                                            dependent: BenefitDependent,
                                                        ) => (
                                                            <tr
                                                                key={
                                                                    dependent.id
                                                                }
                                                                className="border-t"
                                                            >
                                                                <td className="px-3 py-2">
                                                                    {[
                                                                        dependent.firstName,
                                                                        dependent.lastName,
                                                                    ]
                                                                        .filter(
                                                                            Boolean,
                                                                        )
                                                                        .join(
                                                                            " ",
                                                                        )}
                                                                </td>

                                                                <td className="px-3 py-2">
                                                                    {labelFor(
                                                                        relationshipOptions,
                                                                        dependent.relationship,
                                                                    )}
                                                                </td>

                                                                <td className="px-3 py-2">
                                                                    {formatDate(
                                                                        dependent.dateOfBirth,
                                                                    )}
                                                                </td>

                                                                <td className="px-3 py-2">
                                                                    {dependent.isCovered
                                                                        ? "Covered"
                                                                        : "Not covered"}
                                                                </td>
                                                            </tr>
                                                        ),
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                                            No dependents added.
                                        </p>
                                    )}
                                </div>

                                {viewing.rejectionReason && (
                                    <Detail
                                        label="Rejection reason"
                                        value={viewing.rejectionReason}
                                    />
                                )}

                                {viewing.notes && (
                                    <div>
                                        <p className="mb-2 text-sm font-semibold">
                                            Notes
                                        </p>
                                        <p className="whitespace-pre-wrap rounded-lg border bg-muted/20 p-3 text-sm">
                                            {viewing.notes}
                                        </p>
                                    </div>
                                )}
                            </div>

                            <DialogFooter>
                                <Button
                                    variant="outline"
                                    className="cursor-pointer"
                                    onClick={() => setViewing(null)}
                                >
                                    Close
                                </Button>

                                {canEdit &&
                                    ["DRAFT", "PENDING"].includes(
                                        viewing.status,
                                    ) && (
                                        <Button
                                            variant="add"
                                            className="cursor-pointer"
                                            onClick={() =>
                                                openEdit(viewing)
                                            }
                                        >
                                            <Pencil className="mr-2 h-4 w-4" />
                                            Edit
                                        </Button>
                                    )}
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Approve / Reject */}
            <Dialog
                open={Boolean(reviewing)}
                onOpenChange={(open) => {
                    if (!open) {
                        setReviewing(null);
                        setActionError("");
                        setReviewComments("");
                        setRejectionReason("");
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {reviewing?.action === "APPROVE"
                                ? "Approve enrollment"
                                : "Reject enrollment"}
                        </DialogTitle>

                        <DialogDescription>
                            {reviewing?.action === "APPROVE"
                                ? "Confirm that the enrollment details and supporting documents have been reviewed."
                                : "Provide a reason so the requester understands why this enrollment was rejected."}
                        </DialogDescription>
                    </DialogHeader>

                    {reviewing?.action === "APPROVE" ? (
                        <Field label="Comments (optional)">
                            <Textarea
                                value={reviewComments}
                                onChange={(event) =>
                                    setReviewComments(
                                        event.target.value,
                                    )
                                }
                                maxLength={500}
                                rows={3}
                            />
                        </Field>
                    ) : (
                        <Field label="Rejection reason *">
                            <Textarea
                                value={rejectionReason}
                                onChange={(event) =>
                                    setRejectionReason(
                                        event.target.value,
                                    )
                                }
                                maxLength={500}
                                rows={3}
                            />
                        </Field>
                    )}

                    {actionError && (
                        <p className="text-sm text-destructive">
                            {actionError}
                        </p>
                    )}

                    <DialogFooter>
                        <Button
                            variant="outline"
                            className="cursor-pointer"
                            onClick={() => setReviewing(null)}
                        >
                            Back
                        </Button>

                        <Button
                            variant="add"
                            className="cursor-pointer"
                            onClick={submitReview}
                            disabled={reviewMutation.isPending}
                        >
                            {reviewMutation.isPending && (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}

                            {reviewing?.action === "APPROVE"
                                ? "Approve"
                                : "Reject"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Cancel */}
            <Dialog
                open={Boolean(cancelling)}
                onOpenChange={(open) => {
                    if (!open) {
                        setCancelling(null);
                        setCancelReason("");
                        setActionError("");
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Cancel benefit enrollment
                        </DialogTitle>
                        <DialogDescription>
                            Enter a reason for cancelling this
                            enrollment.
                        </DialogDescription>
                    </DialogHeader>

                    <Field label="Cancellation reason *">
                        <Textarea
                            value={cancelReason}
                            onChange={(event) =>
                                setCancelReason(event.target.value)
                            }
                            maxLength={500}
                            rows={3}
                        />
                    </Field>

                    {actionError && (
                        <p className="text-sm text-destructive">
                            {actionError}
                        </p>
                    )}

                    <DialogFooter>
                        <Button
                            variant="outline"
                            className="cursor-pointer"
                            onClick={() => setCancelling(null)}
                        >
                            Back
                        </Button>

                        <Button
                            variant="destructive"
                            className="cursor-pointer"
                            onClick={submitCancel}
                            disabled={cancelMutation.isPending}
                        >
                            {cancelMutation.isPending && (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Cancel Enrollment
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete */}
            <AlertDialog
                open={Boolean(deleting)}
                onOpenChange={(open) =>
                    !open && setDeleting(null)
                }
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete enrollment?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            This permanently deletes enrollment{" "}
                            {deleting?.enrollmentCode}. This action
                            cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel
                            className="cursor-pointer"
                            variant="outline"
                        >
                            Back
                        </AlertDialogCancel>

                        <AlertDialogAction
                            variant="destructive"
                            className="cursor-pointer"
                            onClick={submitDelete}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending
                                ? "Deleting..."
                                : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}