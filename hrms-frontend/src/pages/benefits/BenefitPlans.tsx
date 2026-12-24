
import { useCallback, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
    flexRender,
    getCoreRowModel,
    useReactTable,
    type ColumnDef,
} from "@tanstack/react-table";
import {
    Activity,
    CalendarDays,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Eye,
    FileText,
    Heart,
    Loader2,
    MoreHorizontal,
    Pencil,
    Plus,
    Search,
    ShieldCheck,
    ToggleLeft,
    ToggleRight,
    Users,
    X,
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
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";

import { getBenefitProviders } from "@/services/benefitProvder.service";
import {
    createBenefitPlan,
    getBenefitPlans,
    updateBenefitPlan,
    updateBenefitPlanStatus,
} from "@/services/benefitPlan.service";

import {
    createBenefitPlanSchema,
    type CreateBenefitPlanFormValues,
    type CreateBenefitPlanInput,
} from "@/validation/benefitPlan.validation";

import type {
    BenefitPlan,
    BenefitPlanStatusFilter,
    BenefitEmployeeType,
} from "@/types/benefitPlan.types";

import type { BenefitProvider } from "@/types/benefitsProvider.types";
import { cva } from "class-variance-authority";

const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const PAGE_SIZE = 10;

const EMPTY_PROVIDERS: BenefitProvider[] = [];
const EMPTY_PLANS: BenefitPlan[] = [];

const familyRows = [
    { covers: "coversSpouse", max: "maxSpouse", label: "Spouse", limit: 1 },
    { covers: "coversChildren", max: "maxChildren", label: "Children", limit: 10 },
    { covers: "coversParents", max: "maxParents", label: "Parents", limit: 4 },
] as const;

const premiumFrequencyOptions = [
    { value: "MONTHLY", label: "Monthly" },
    { value: "QUARTERLY", label: "Quarterly" },
    { value: "ANNUAL", label: "Annual" },
    { value: "ONE_TIME", label: "One Time" },
] as const;

const coverageTypeOptions = [
    { value: "INDIVIDUAL", label: "Individual" },
    { value: "FAMILY_FLOATER", label: "Family Floater" },
    { value: "FAMILY_INDIVIDUAL", label: "Family Individual" },
] as const;

const employeeTypeOptions: {
    value: BenefitEmployeeType;
    label: string;
}[] = [
        { value: "FULL_TIME", label: "Full Time" },
        { value: "PART_TIME", label: "Part Time" },
        { value: "CONTRACT", label: "Contract" },
        { value: "INTERN", label: "Intern" },
    ];

const defaultValues: CreateBenefitPlanFormValues = {
    providerId: "",
    name: "",
    description: "",
    coverageAmount: 0,
    premiumPerEmployee: 0,
    premiumFrequency: "ANNUAL",
    currency: "INR",
    policyStartDate: dayjs().format("YYYY-MM-DD"),
    policyEndDate: dayjs().add(1, "year").format("YYYY-MM-DD"),
    waitingPeriodDays: 0,
    employerSharePercent: 100,
    minTenureDays: 0,
    eligibleEmployeeTypes: ["FULL_TIME"],
    coversSpouse: false,
    coversChildren: false,
    coversParents: false,
    maxChildren: 0,
    coverageType: "INDIVIDUAL",
    maxSpouse: 0,
    maxParents: 0,
    isActive: true,
};

function getLabel(
    options: readonly { value: string; label: string }[],
    value: string,
) {
    return options.find((option) => option.value === value)?.label ?? value;
}

function formatAmount(value: string | number, currency = "INR") {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
    }).format(Number(value) || 0);
}

function formatDate(value: string) {
    return value && dayjs(value).isValid()
        ? dayjs(value).format("DD MMM YYYY")
        : "—";
}

function getPlanState(plan: BenefitPlan) {
    if (!plan.isActive) return "INACTIVE";
    if (dayjs(plan.policyEndDate).isBefore(dayjs(), "day")) return "EXPIRED";
    return "ACTIVE";
}

const planStatusVariants = cva("border font-medium", {
    variants: {
        status: {
            ACTIVE: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400",
            INACTIVE: "border-muted bg-muted text-muted-foreground",
            EXPIRED: "border-destructive/30 bg-destructive/10 text-destructive",
        },
    },
    defaultVariants: { status: "INACTIVE" },
});

function getPremiumSplit(
    premium: string | number,
    employerPercent: string | number,
    frequency: string,
) {
    const amount = Number(premium) || 0;
    const percent = Number(employerPercent) || 0;

    const employer = (amount * percent) / 100;
    const employee = amount - employer;

    const monthlyEmployeeDeduction =
        frequency === "ONE_TIME"
            ? null
            : employee /
            (frequency === "QUARTERLY"
                ? 3
                : frequency === "ANNUAL"
                    ? 12
                    : 1);

    return { employer, employee, monthlyEmployeeDeduction };
}

function getFormValues(plan: BenefitPlan): CreateBenefitPlanFormValues {
    return {
        providerId: plan.providerId,
        name: plan.name,
        description: plan.description ?? "",
        coverageAmount: Number(plan.coverageAmount),
        premiumPerEmployee: Number(plan.premiumPerEmployee),
        premiumFrequency: plan.premiumFrequency,
        currency: plan.currency,
        policyStartDate: dayjs(plan.policyStartDate).format("YYYY-MM-DD"),
        policyEndDate: dayjs(plan.policyEndDate).format("YYYY-MM-DD"),
        waitingPeriodDays: plan.waitingPeriodDays,
        employerSharePercent: Number(plan.employerSharePercent),
        minTenureDays: plan.minTenureDays,
        eligibleEmployeeTypes: plan.eligibleEmployeeTypes,
        coversSpouse: plan.coversSpouse,
        coversChildren: plan.coversChildren,
        coversParents: plan.coversParents,
        maxChildren: plan.maxChildren,
        coverageType: plan.coverageType,
        maxSpouse: plan.maxSpouse,
        maxParents: plan.maxParents,
        isActive: plan.isActive,
    };
}

function Field({
    id,
    label,
    error,
    hint,
    className,
    children,
}: {
    id?: string;
    label: string;
    error?: string;
    hint?: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={cn("space-y-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            {children}
            {error && <p className="text-xs text-destructive">{error}</p>}
            {!error && hint && (
                <p className="text-xs text-muted-foreground">{hint}</p>
            )}
        </div>
    );
}

function Section({
    title,
    icon: Icon,
    children,
}: {
    title: string;
    icon: React.ElementType;
    children: React.ReactNode;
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
    value: React.ReactNode;
}) {
    return (
        <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <div className="mt-1 text-sm font-semibold">{value}</div>
        </div>
    );
}

export default function BenefitPlans() {
    const queryClient = useQueryClient();
    const { user } = useAuthStore();

    const canView = canViewModule(user, "benefit_plans");

    const [search, setSearch] = useState("");
    const [providerFilter, setProviderFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] =
        useState<BenefitPlanStatusFilter>("ALL");
    const [page, setPage] = useState(1);

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<BenefitPlan | null>(null);
    const [viewing, setViewing] = useState<BenefitPlan | null>(null);
    const [statusTarget, setStatusTarget] = useState<BenefitPlan | null>(null);

    const {
        register,
        handleSubmit,
        reset,
        setValue,
        control,
        formState: { errors },
    } = useForm<
        CreateBenefitPlanFormValues,
        unknown,
        CreateBenefitPlanInput
    >({
        resolver: zodResolver(createBenefitPlanSchema),
        defaultValues,
        mode: "onChange",
    });

    const [
        premium,
        employerPercent,
        frequency,
        currency,
        coverageType,
    ] = useWatch({
        control,
        name: [
            "premiumPerEmployee",
            "employerSharePercent",
            "premiumFrequency",
            "currency",
            "coverageType",
        ],
    });

    const familyValues = useWatch({
        control,
        name: ["coversSpouse", "coversChildren", "coversParents"],
    });

    const premiumSplit = getPremiumSplit(
        premium ?? 0,
        employerPercent ?? 0,
        frequency ?? "ANNUAL",
    );

    // Providers
    const {
        data: providerResponse,
        isLoading: providersLoading,
    } = useQuery({
        queryKey: ["benefit-providers", "plan-dropdown"],
        queryFn: () =>
            getBenefitProviders({
                page: 1,
                limit: 100,
                status: "ALL",
                sortBy: "name",
                sortOrder: "asc",
            }),
        enabled: canView,
    });

    const providers: BenefitProvider[] =
        providerResponse?.data ?? EMPTY_PROVIDERS;

    // Benefit plans
    const {
        data: planResponse,
        isLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: [
            "benefit-plans",
            page,
            search,
            providerFilter,
            statusFilter,
        ],
        queryFn: () =>
            getBenefitPlans({
                page,
                limit: PAGE_SIZE,
                search: search.trim() || undefined,
                providerId:
                    providerFilter === "ALL" ? undefined : providerFilter,
                status: statusFilter,
                sortBy: "createdAt",
                sortOrder: "desc",
            }),
        enabled: canView,
    });

    const plans = planResponse?.data ?? EMPTY_PLANS;
    const pagination = planResponse?.pagination;

    const providerMap = useMemo(
        () =>
            new Map(
                providers.map((provider) => [provider.id, provider]),
            ),
        [providers],
    );

    const providerChoices = providers.filter(
        (provider) =>
            provider.isActive || provider.id === editing?.providerId,
    );

    // Save plan
    const saveMutation = useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id?: string;
            payload: CreateBenefitPlanInput;
        }) =>
            id
                ? updateBenefitPlan(id, payload)
                : createBenefitPlan(payload),

        onSuccess: async () => {
            toast.success(
                editing
                    ? "Benefit plan updated successfully"
                    : "Benefit plan created successfully",
            );

            setFormOpen(false);
            setEditing(null);
            reset(defaultValues);

            await queryClient.invalidateQueries({
                queryKey: ["benefit-plans"],
            });
        },

        onError: (err: Error) => toast.error(err.message),
    });

    // Activate / Deactivate
    const statusMutation = useMutation({
        mutationFn: ({
            id,
            isActive,
        }: {
            id: string;
            isActive: boolean;
        }) => updateBenefitPlanStatus(id, { isActive }),

        onSuccess: async (_, variables) => {
            toast.success(
                `Plan ${variables.isActive ? "activated" : "deactivated"} successfully`,
            );

            setStatusTarget(null);

            await queryClient.invalidateQueries({
                queryKey: ["benefit-plans"],
            });
        },

        onError: (err: Error) => toast.error(err.message),
    });

    const openForm = useCallback(
        (plan: BenefitPlan | null = null) => {
            setEditing(plan);
            setViewing(null);
            reset(plan ? getFormValues(plan) : defaultValues);
            setFormOpen(true);
        },
        [reset],
    );

    const closeForm = (open: boolean) => {
        setFormOpen(open);

        if (!open) {
            setEditing(null);
            reset(defaultValues);
        }
    };

    const onSubmit = (values: CreateBenefitPlanInput) => {
        saveMutation.mutate({
            id: editing?.id,
            payload: values,
        });
    };

    const confirmStatusChange = () => {
        if (!statusTarget) return;

        statusMutation.mutate({
            id: statusTarget.id,
            isActive: !statusTarget.isActive,
        });
    };

    // Current page statistics
    const stats = useMemo(() => {
        const activePlans = plans.filter(
            (plan) => getPlanState(plan) === "ACTIVE",
        );

        return {
            total: pagination?.total ?? 0,
            active: activePlans.length,
            inactive: plans.filter(
                (plan) => getPlanState(plan) === "INACTIVE",
            ).length,
            expiring: activePlans.filter((plan) => {
                const days = dayjs(plan.policyEndDate).diff(
                    dayjs(),
                    "day",
                );

                return days >= 0 && days <= 30;
            }).length,
        };
    }, [plans, pagination]);

    const columns = useMemo<ColumnDef<BenefitPlan>[]>(
        () => [
            {
                accessorKey: "name",
                header: "Plan Details",
                cell: ({ row }) => (
                    <div>
                        <p className="font-medium">
                            {row.original.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {row.original.code}
                        </p>
                    </div>
                ),
            },
            {
                id: "provider",
                header: "Provider",
                cell: ({ row }) => (
                    <span>
                        {providerMap.get(row.original.providerId)?.name ?? "—"}
                    </span>
                ),
            },
            {
                id: "coverage",
                header: "Coverage",
                cell: ({ row }) => (
                    <div>
                        <p className="font-medium">
                            {formatAmount(
                                row.original.coverageAmount,
                                row.original.currency,
                            )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {getLabel(
                                coverageTypeOptions,
                                row.original.coverageType,
                            )}
                        </p>
                    </div>
                ),
            },
            {
                id: "premium",
                header: "Premium / Employee",
                cell: ({ row }) => (
                    <div>
                        <p className="font-medium">
                            {formatAmount(
                                row.original.premiumPerEmployee,
                                row.original.currency,
                            )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {getLabel(
                                premiumFrequencyOptions,
                                row.original.premiumFrequency,
                            )}{" "}
                            · Company {row.original.employerSharePercent}%
                        </p>
                    </div>
                ),
            },
            {
                id: "period",
                header: "Policy Period",
                cell: ({ row }) => (
                    <div>
                        <p>{formatDate(row.original.policyStartDate)}</p>
                        <p className="text-xs text-muted-foreground">
                            to {formatDate(row.original.policyEndDate)}
                        </p>
                    </div>
                ),
            },
            {
                id: "status",
                header: "Status",
                cell: ({ row }) => {
                    const state = getPlanState(row.original);

                    return (
                        <Badge
                            variant="outline"
                            className={planStatusVariants({
                                status: state,
                            })}
                        >
                            {state}
                        </Badge>
                    );
                },
            },
            {
                id: "actions",
                header: "Actions",
                cell: ({ row }) => (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Plan actions"
                            >
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onClick={() => setViewing(row.original)}
                            >
                                <Eye className="mr-2 h-4 w-4" />
                                View Plan
                            </DropdownMenuItem>

                            <DropdownMenuItem
                                onClick={() => openForm(row.original)}
                            >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit Plan
                            </DropdownMenuItem>

                            <DropdownMenuItem
                                onClick={() => setStatusTarget(row.original)}
                            >
                                {row.original.isActive ? (
                                    <>
                                        <ToggleLeft className="mr-2 h-4 w-4" />
                                        Deactivate
                                    </>
                                ) : (
                                    <>
                                        <ToggleRight className="mr-2 h-4 w-4" />
                                        Activate
                                    </>
                                )}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ),
            },
        ],
        [providerMap, openForm],
    );
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: plans,
        columns,
        getCoreRowModel: getCoreRowModel(),
    });

    const viewingSplit = viewing
        ? getPremiumSplit(
            viewing.premiumPerEmployee,
            viewing.employerSharePercent,
            viewing.premiumFrequency,
        )
        : null;

    if (!canView) return null;

    return (
        <div className="space-y-6 p-4 md:p-6">
            {/* Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <div className="flex items-center gap-2">
                        <ShieldCheck className="h-6 w-6 text-primary" />
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Benefit Plans
                        </h1>
                    </div>

                    <p className="mt-1 text-sm text-muted-foreground">
                        Create and manage employee health insurance plans.
                    </p>
                </div>

                <Button
                    variant="add"
                    className="cursor-pointer"
                    onClick={() => openForm()}
                    disabled={
                        providersLoading ||
                        !providers.some((provider) => provider.isActive)
                    }
                >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Benefit Plan
                </Button>
            </div>

            {/* Statistics */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    {
                        title: "Total Plans",
                        value: stats.total,
                        note: "All configured plans",
                        icon: FileText,
                    },
                    {
                        title: "Active on Page",
                        value: stats.active,
                        note: "Available plans on this page",
                        icon: CheckCircle2,
                    },
                    {
                        title: "Inactive on Page",
                        value: stats.inactive,
                        note: "Deactivated plans on this page",
                        icon: Activity,
                    },
                    {
                        title: "Expiring Soon",
                        value: stats.expiring,
                        note: "Within the next 30 days on this page",
                        icon: CalendarDays,
                    },
                ].map((stat) => (
                    <Card
                        key={stat.title}
                        className="rounded-xl p-5"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-muted-foreground">
                                    {stat.title}
                                </p>
                                <p className="mt-2 text-2xl font-semibold tabular-nums">
                                    {stat.value}
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {stat.note}
                                </p>
                            </div>

                            <div className="rounded-lg bg-primary/10 p-3 text-primary">
                                <stat.icon className="h-5 w-5" />
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            {/* Directory */}
            <Card className="overflow-hidden rounded-xl border">
                <div className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            Plan Directory
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Manage insurance plans configured for your company.
                        </CardDescription>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                            value={providerFilter}
                            onChange={(event) => {
                                setProviderFilter(event.target.value);
                                setPage(1);
                            }}
                            className={`${selectClass} sm:w-52`}
                        >
                            <option value="ALL">All Providers</option>

                            {providers.map((provider) => (
                                <option
                                    key={provider.id}
                                    value={provider.id}
                                >
                                    {provider.name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(event) => {
                                setStatusFilter(
                                    event.target.value as BenefitPlanStatusFilter,
                                );
                                setPage(1);
                            }}
                            className={`${selectClass} sm:w-40`}
                        >
                            <option value="ALL">All Status</option>
                            <option value="ACTIVE">Active</option>
                            <option value="INACTIVE">Inactive</option>
                        </select>

                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                            <Input
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    setPage(1);
                                }}
                                placeholder="Search plan or code..."
                                className="pl-9 pr-9"
                            />

                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch("");
                                        setPage(1);
                                    }}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                                    aria-label="Clear search"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {isError ? (
                    <div className="flex flex-col items-center gap-3 p-8 text-center">
                        <p className="text-sm text-destructive">
                            Unable to load benefit plans. Please try again.
                        </p>

                        <Button
                            variant="add"
                            size="sm"
                            onClick={() => refetch()}
                        >
                            Try again
                        </Button>
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-muted/40">
                                    {table.getHeaderGroups().map((group) => (
                                        <tr
                                            key={group.id}
                                            className="border-y"
                                        >
                                            {group.headers.map((header) => (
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
                                            ))}
                                        </tr>
                                    ))}
                                </thead>

                                <tbody>
                                    {isLoading ? (
                                        <tr>
                                            <td
                                                colSpan={columns.length}
                                                className="py-10 text-center"
                                            >
                                                <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                                            </td>
                                        </tr>
                                    ) : table.getRowModel().rows.length ? (
                                        table.getRowModel().rows.map((row) => (
                                            <tr
                                                key={row.id}
                                                className="border-b last:border-0 hover:bg-muted/30"
                                            >
                                                {row.getVisibleCells().map((cell) => (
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
                                                <ShieldCheck className="mx-auto mb-2 h-8 w-8 opacity-40" />
                                                No benefit plans found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Server pagination */}
                        <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-muted-foreground">
                                Showing{" "}
                                {plans.length
                                    ? (page - 1) * PAGE_SIZE + 1
                                    : 0}{" "}
                                - {(page - 1) * PAGE_SIZE + plans.length} of{" "}
                                {pagination?.total ?? 0} plans
                            </p>

                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1 || isLoading}
                                    onClick={() =>
                                        setPage((current) => current - 1)
                                    }
                                >
                                    <ChevronLeft className="mr-1 h-4 w-4" />
                                    Previous
                                </Button>

                                <span className="text-xs tabular-nums text-muted-foreground">
                                    Page {page} of{" "}
                                    {Math.max(
                                        pagination?.totalPages ?? 1,
                                        1,
                                    )}
                                </span>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={
                                        page >=
                                        (pagination?.totalPages ?? 1) ||
                                        isLoading
                                    }
                                    onClick={() =>
                                        setPage((current) => current + 1)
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

            {/* Add / Edit Plan */}
            <Dialog open={formOpen} onOpenChange={closeForm}>
                <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>
                            {editing
                                ? "Edit Benefit Plan"
                                : "Create Benefit Plan"}
                        </DialogTitle>

                        <DialogDescription>
                            Enter the details exactly as mentioned in the insurance policy.
                        </DialogDescription>
                    </DialogHeader>

                    <form
                        onSubmit={handleSubmit(onSubmit)}
                        className="space-y-6"
                        noValidate
                    >
                        <Section title="1. Basic Details" icon={FileText}>
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field
                                    id="name"
                                    label="Plan Name *"
                                    error={errors.name?.message}
                                >
                                    <Input
                                        id="name"
                                        placeholder="e.g. Corporate Health Shield"
                                        {...register("name")}
                                    />
                                </Field>

                                <Field
                                    id="providerId"
                                    label="Insurance Provider *"
                                    error={errors.providerId?.message}
                                >
                                    <select
                                        id="providerId"
                                        className={selectClass}
                                        disabled={providersLoading}
                                        {...register("providerId")}
                                    >
                                        <option value="">
                                            Select provider
                                        </option>

                                        {providerChoices.map((provider) => (
                                            <option
                                                key={provider.id}
                                                value={provider.id}
                                            >
                                                {provider.name} ({provider.code})
                                            </option>
                                        ))}
                                    </select>
                                </Field>

                                <Field
                                    id="currency"
                                    label="Currency"
                                    error={errors.currency?.message}
                                >
                                    <select
                                        id="currency"
                                        className={selectClass}
                                        {...register("currency")}
                                    >
                                        <option value="INR">
                                            INR - Indian Rupee
                                        </option>
                                        <option value="USD">
                                            USD - US Dollar
                                        </option>
                                        <option value="GBP">
                                            GBP - British Pound
                                        </option>
                                        <option value="EUR">
                                            EUR - Euro
                                        </option>
                                    </select>
                                </Field>

                                <Field
                                    id="description"
                                    label="Description"
                                    error={errors.description?.message}
                                    className="md:col-span-2"
                                >
                                    <Textarea
                                        id="description"
                                        rows={2}
                                        placeholder="Short description of this plan..."
                                        {...register("description")}
                                    />
                                </Field>
                            </div>
                        </Section>

                        <Section title="2. Coverage & Premium" icon={ShieldCheck}>
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field
                                    id="coverageAmount"
                                    label="Coverage Amount *"
                                    error={errors.coverageAmount?.message}
                                >
                                    <Input
                                        id="coverageAmount"
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        {...register("coverageAmount", {
                                            valueAsNumber: true,
                                        })}
                                    />
                                </Field>

                                <Field
                                    id="premiumPerEmployee"
                                    label="Premium Per Employee *"
                                    error={errors.premiumPerEmployee?.message}
                                >
                                    <Input
                                        id="premiumPerEmployee"
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        {...register("premiumPerEmployee", {
                                            valueAsNumber: true,
                                        })}
                                    />
                                </Field>

                                <Field
                                    id="premiumFrequency"
                                    label="Premium Frequency *"
                                    error={errors.premiumFrequency?.message}
                                >
                                    <select
                                        id="premiumFrequency"
                                        className={selectClass}
                                        {...register("premiumFrequency")}
                                    >
                                        {premiumFrequencyOptions.map((option) => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </Field>

                                <Field
                                    id="employerSharePercent"
                                    label="Employer Contribution (%) *"
                                    error={errors.employerSharePercent?.message}
                                    hint="100 means the company pays the full premium."
                                >
                                    <Input
                                        id="employerSharePercent"
                                        type="number"
                                        min="0"
                                        max="100"
                                        {...register("employerSharePercent", {
                                            valueAsNumber: true,
                                        })}
                                    />
                                </Field>

                                <Field
                                    id="coverageType"
                                    label="Coverage Type *"
                                    error={errors.coverageType?.message}
                                    className="md:col-span-2"
                                >
                                    <select
                                        id="coverageType"
                                        className={selectClass}
                                        {...register("coverageType", {
                                            onChange: (event) => {
                                                if (
                                                    event.target.value ===
                                                    "INDIVIDUAL"
                                                ) {
                                                    familyRows.forEach((row) => {
                                                        setValue(
                                                            row.covers,
                                                            false,
                                                        );
                                                        setValue(row.max, 0);
                                                    });
                                                }
                                            },
                                        })}
                                    >
                                        {coverageTypeOptions.map((option) => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </Field>

                                <div className="rounded-lg border bg-muted/30 p-3 md:col-span-2">
                                    <p className="text-sm font-medium">
                                        Premium Split
                                    </p>

                                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                                        <div>
                                            <p className="text-xs text-muted-foreground">
                                                Company Pays
                                            </p>
                                            <p className="font-semibold">
                                                {formatAmount(
                                                    premiumSplit.employer,
                                                    currency,
                                                )}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-muted-foreground">
                                                Employee Pays
                                            </p>
                                            <p className="font-semibold">
                                                {formatAmount(
                                                    premiumSplit.employee,
                                                    currency,
                                                )}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-muted-foreground">
                                                Monthly Employee Deduction
                                            </p>
                                            <p className="font-semibold">
                                                {premiumSplit.monthlyEmployeeDeduction ===
                                                    null
                                                    ? "One Time"
                                                    : formatAmount(
                                                        premiumSplit.monthlyEmployeeDeduction,
                                                        currency,
                                                    )}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </Section>

                        <Section title="3. Policy Period" icon={CalendarDays}>
                            <div className="grid gap-4 md:grid-cols-3">
                                <Field
                                    id="policyStartDate"
                                    label="Policy Start Date *"
                                    error={errors.policyStartDate?.message}
                                >
                                    <Input
                                        id="policyStartDate"
                                        type="date"
                                        {...register("policyStartDate")}
                                    />
                                </Field>

                                <Field
                                    id="policyEndDate"
                                    label="Policy End Date *"
                                    error={errors.policyEndDate?.message}
                                >
                                    <Input
                                        id="policyEndDate"
                                        type="date"
                                        {...register("policyEndDate")}
                                    />
                                </Field>

                                <Field
                                    id="waitingPeriodDays"
                                    label="Waiting Period (Days)"
                                    error={errors.waitingPeriodDays?.message}
                                >
                                    <Input
                                        id="waitingPeriodDays"
                                        type="number"
                                        min="0"
                                        {...register("waitingPeriodDays", {
                                            valueAsNumber: true,
                                        })}
                                    />
                                </Field>
                            </div>
                        </Section>

                        <Section title="4. Employee Eligibility" icon={Users}>
                            <Field
                                id="minTenureDays"
                                label="Minimum Service (Days)"
                                error={errors.minTenureDays?.message}
                                hint="Minimum completed service required before enrollment."
                            >
                                <Input
                                    id="minTenureDays"
                                    type="number"
                                    min="0"
                                    {...register("minTenureDays", {
                                        valueAsNumber: true,
                                    })}
                                />
                            </Field>

                            <div className="space-y-2">
                                <Label>Eligible Employee Types *</Label>

                                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                    {employeeTypeOptions.map((option) => (
                                        <label
                                            key={option.value}
                                            className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm hover:bg-muted/40"
                                        >
                                            <input
                                                type="checkbox"
                                                value={option.value}
                                                className="h-4 w-4 accent-primary"
                                                {...register(
                                                    "eligibleEmployeeTypes",
                                                )}
                                            />
                                            {option.label}
                                        </label>
                                    ))}
                                </div>

                                {errors.eligibleEmployeeTypes && (
                                    <p className="text-xs text-destructive">
                                        {errors.eligibleEmployeeTypes.message}
                                    </p>
                                )}
                            </div>
                        </Section>

                        <Section title="5. Family Coverage" icon={Heart}>
                            {coverageType === "INDIVIDUAL" ? (
                                <p className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
                                    Individual plans cover only the employee.
                                    Select a family coverage type to include
                                    dependents.
                                </p>
                            ) : (
                                <div className="grid gap-4 md:grid-cols-3">
                                    {familyRows.map((row, index) => {
                                        const covered = familyValues[index];

                                        return (
                                            <div
                                                key={row.covers}
                                                className="space-y-3 rounded-lg border p-3"
                                            >
                                                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                                                    <input
                                                        type="checkbox"
                                                        className="h-4 w-4 accent-primary"
                                                        {...register(row.covers, {
                                                            onChange: (event) =>
                                                                setValue(
                                                                    row.max,
                                                                    event.target.checked
                                                                        ? 1
                                                                        : 0,
                                                                    {
                                                                        shouldValidate: true,
                                                                    },
                                                                ),
                                                        })}
                                                    />
                                                    Covers {row.label}
                                                </label>

                                                <Field
                                                    id={row.max}
                                                    label={`Maximum ${row.label}`}
                                                    error={errors[row.max]?.message}
                                                >
                                                    <Input
                                                        id={row.max}
                                                        type="number"
                                                        min="0"
                                                        max={row.limit}
                                                        readOnly={!covered}
                                                        className={cn(
                                                            !covered &&
                                                            "bg-muted",
                                                        )}
                                                        {...register(row.max, {
                                                            valueAsNumber: true,
                                                        })}
                                                    />
                                                </Field>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </Section>

                        <div className="flex items-center gap-2 rounded-md border p-3">
                            <input
                                id="isActive"
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                {...register("isActive")}
                            />
                            <Label htmlFor="isActive">
                                Plan is active
                            </Label>
                        </div>

                        <DialogFooter>
                            <Button
                                className="cursor-pointer"
                                type="button"
                                variant="outline"
                                onClick={() => closeForm(false)}
                            >
                                Cancel
                            </Button>

                            <Button
                                variant="add"
                                className="cursor-pointer"
                                type="submit"
                                disabled={saveMutation.isPending}
                            >
                                {saveMutation.isPending && (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                )}
                                {editing ? "Update Plan" : "Save Plan"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* View Plan */}
            <Dialog
                open={Boolean(viewing)}
                onOpenChange={(open) => !open && setViewing(null)}
            >
                <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                    {viewing && viewingSplit && (
                        <>
                            <DialogHeader>
                                <DialogTitle>{viewing.name}</DialogTitle>
                                <DialogDescription>
                                    {viewing.code} ·{" "}
                                    {providerMap.get(viewing.providerId)?.name ??
                                        "—"}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-5">
                                <div className="flex flex-wrap gap-2">
                                    <Badge
                                        variant="outline"
                                        className={planStatusVariants({
                                            status: getPlanState(viewing),
                                        })}
                                    >
                                        {getPlanState(viewing)}
                                    </Badge>

                                    <Badge variant="secondary">
                                        {getLabel(
                                            coverageTypeOptions,
                                            viewing.coverageType,
                                        )}
                                    </Badge>
                                </div>

                                {viewing.description && (
                                    <p className="text-sm text-muted-foreground">
                                        {viewing.description}
                                    </p>
                                )}

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Detail
                                        label="Coverage Amount"
                                        value={formatAmount(
                                            viewing.coverageAmount,
                                            viewing.currency,
                                        )}
                                    />

                                    <Detail
                                        label="Premium Per Employee"
                                        value={`${formatAmount(
                                            viewing.premiumPerEmployee,
                                            viewing.currency,
                                        )} / ${getLabel(
                                            premiumFrequencyOptions,
                                            viewing.premiumFrequency,
                                        )}`}
                                    />

                                    <Detail
                                        label={`Company Pays (${viewing.employerSharePercent}%)`}
                                        value={formatAmount(
                                            viewingSplit.employer,
                                            viewing.currency,
                                        )}
                                    />

                                    <Detail
                                        label="Employee Pays"
                                        value={formatAmount(
                                            viewingSplit.employee,
                                            viewing.currency,
                                        )}
                                    />

                                    <Detail
                                        label="Policy Start"
                                        value={formatDate(viewing.policyStartDate)}
                                    />

                                    <Detail
                                        label="Policy End"
                                        value={formatDate(viewing.policyEndDate)}
                                    />

                                    <Detail
                                        label="Waiting Period"
                                        value={`${viewing.waitingPeriodDays} days`}
                                    />

                                    <Detail
                                        label="Minimum Service"
                                        value={`${viewing.minTenureDays} days`}
                                    />
                                </div>

                                <div>
                                    <p className="mb-2 text-sm font-semibold">
                                        Eligible Employee Types
                                    </p>

                                    <div className="flex flex-wrap gap-2">
                                        {viewing.eligibleEmployeeTypes.map(
                                            (type) => (
                                                <Badge
                                                    key={type}
                                                    variant="secondary"
                                                >
                                                    {getLabel(
                                                        employeeTypeOptions,
                                                        type,
                                                    )}
                                                </Badge>
                                            ),
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <p className="mb-2 text-sm font-semibold">
                                        Family Coverage
                                    </p>

                                    <div className="grid gap-3 sm:grid-cols-3">
                                        {familyRows.map((row) => (
                                            <Detail
                                                key={row.covers}
                                                label={row.label}
                                                value={
                                                    viewing[row.covers]
                                                        ? `Up to ${viewing[row.max]}`
                                                        : "Not covered"
                                                }
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <DialogFooter>
                                <Button
                                    className="cursor-pointer"
                                    variant="outline"
                                    onClick={() => setViewing(null)}
                                >
                                    Close
                                </Button>

                                <Button
                                    variant="add"
                                    className="cursor-pointer"
                                    onClick={() => openForm(viewing)}
                                >
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit Plan
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Activate / Deactivate Confirmation */}
            <AlertDialog
                open={Boolean(statusTarget)}
                onOpenChange={(open) =>
                    !open && setStatusTarget(null)
                }
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {statusTarget?.isActive
                                ? "Deactivate plan?"
                                : "Activate plan?"}
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            {statusTarget?.isActive
                                ? `${statusTarget.name} will stop accepting new enrollments. Existing enrollments will remain unchanged.`
                                : `${statusTarget?.name ?? "This plan"} will be available for enrollment again.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel className="cursor-pointer">
                            Cancel
                        </AlertDialogCancel>

                        <AlertDialogAction
                            variant="add"
                            className="cursor-pointer"
                            onClick={confirmStatusChange}
                            disabled={statusMutation.isPending}
                        >
                            {statusMutation.isPending
                                ? "Please wait..."
                                : statusTarget?.isActive
                                    ? "Deactivate"
                                    : "Activate"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
