
import { useCallback, useMemo, useState } from "react";
import type { ComponentProps } from "react";
import { useNavigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    flexRender,
    getCoreRowModel,
    useReactTable,
    type ColumnDef,
} from "@tanstack/react-table";
import {
    Building2,
    CheckCircle,
    ChevronLeft,
    ChevronRight,
    CirclePlus,
    Edit,
    Loader2,
    MoreHorizontal,
    Search,
    XCircle,
    CheckCircle2,
    Eye,
} from "lucide-react";
import type { z } from "zod";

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

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";

import {
    createBenefitProvider,
    getBenefitProviders,
    updateBenefitProvider,
    updateBenefitProviderStatus,
} from "@/services/benefitProvder.service";

import type {
    BenefitProvider,
    BenefitProviderType,
    BenefitProviderStatusFilter,
} from "@/types/benefitsProvider.types";

import { createBenefitProviderSchema } from "@/validation/benefitProvider.validation";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";



type ProviderFormInput = z.input<typeof createBenefitProviderSchema>;
type ProviderFormOutput = z.output<typeof createBenefitProviderSchema>;

const PAGE_SIZE = 10;

const providerTypeOptions: {
    value: BenefitProviderType;
    label: string;
}[] = [
        { value: "INSURANCE_COMPANY", label: "Insurance Company" },
        { value: "TPA", label: "TPA" },
        { value: "BROKER", label: "Broker" },
    ];

const providerTypeLabels: Record<BenefitProviderType, string> = {
    INSURANCE_COMPANY: "Insurance Company",
    TPA: "TPA",
    BROKER: "Broker",
};

const providerDefaults: ProviderFormInput = {
    name: "",
    providerType: "INSURANCE_COMPANY",
    contactPerson: "",
    email: "",
    phone: "",
    website: "",
    address: "",
    countryCode: "IN",
    notes: "",
};

const textFields = [
    {
        name: "name",
        label: "Provider Name *",
        placeholder: "Enter provider name",
    },
    {
        name: "contactPerson",
        label: "Contact Person",
        placeholder: "Contact person name",
    },
    {
        name: "email",
        label: "Email",
        placeholder: "provider@example.com",
        type: "email",
    },
    {
        name: "website",
        label: "Website / Portal Link",
        placeholder: "https://claims.example.com",
    },
    {
        name: "address",
        label: "Address",
        placeholder: "City, Country",
    },
] as const;

const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const activeBadgeClass =
    "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-400";

const inactiveBadgeClass =
    "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-400";

export default function BenefitProviders() {
    const { user } = useAuthStore();

    const navigate = useNavigate();

    const queryClient = useQueryClient();

    const canView = canViewModule(user, "benefit_providers");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] =
        useState<BenefitProviderStatusFilter>("ALL");

    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);

    const [editing, setEditing] = useState<BenefitProvider | null>(null);
    const [statusTarget, setStatusTarget] =
        useState<BenefitProvider | null>(null);

    // ─── Form ────────────────────────────────────────

    const {
        register,
        control,
        watch,
        setValue,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm<ProviderFormInput, unknown, ProviderFormOutput>({
        resolver: zodResolver(createBenefitProviderSchema),
        defaultValues: providerDefaults,
        mode: "onChange",
        reValidateMode: "onChange",
    });

    const phone = watch("phone");
    const isPhoneValid = Boolean(
        phone && isValidPhoneNumber(phone),
    );
    const isPhoneInvalid = Boolean(phone && !isPhoneValid);

    // ─── Fetch Providers ─────────────────────────────

    const {
        data: response,
        isLoading,
        isError,
        error,
        refetch,
    } = useQuery({
        queryKey: [
            "benefit-providers",
            { search, statusFilter, page, limit: PAGE_SIZE },
        ],
        queryFn: () =>
            getBenefitProviders({
                search: search.trim() || undefined,
                status: statusFilter,
                page,
                limit: PAGE_SIZE,
                sortBy: "createdAt",
                sortOrder: "desc",
            }),
        enabled: canView,
        placeholderData: (previousData) => previousData,
    });

    const providers = response?.data ?? [];
    const pagination = response?.pagination;

    // ─── Create / Update ─────────────────────────────

    const saveMutation = useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id?: string;
            payload: ProviderFormOutput;
        }) =>
            id
                ? updateBenefitProvider(id, payload)
                : createBenefitProvider(payload),

        onSuccess: async () => {
            toast.success(
                editing
                    ? "Provider updated successfully"
                    : "Provider created successfully",
            );

            setDialogOpen(false);
            setEditing(null);
            reset(providerDefaults);

            await queryClient.invalidateQueries({
                queryKey: ["benefit-providers"],
            });
        },

        onError: (err: Error) => {
            toast.error(err.message || "Unable to save provider");
        },
    });

    // ─── Activate / Deactivate ───────────────────────

    const statusMutation = useMutation({
        mutationFn: ({
            id,
            isActive,
        }: {
            id: string;
            isActive: boolean;
        }) => updateBenefitProviderStatus(id, { isActive }),

        onSuccess: async (_, variables) => {
            toast.success(
                `Provider ${variables.isActive ? "activated" : "deactivated"} successfully`,
            );

            setStatusTarget(null);

            await queryClient.invalidateQueries({
                queryKey: ["benefit-providers"],
            });
        },

        onError: (err: Error) => {
            toast.error(err.message || "Unable to update provider status");
        },
    });

    // ─── Dialog ──────────────────────────────────────

    const openDialog = useCallback(
        (provider: BenefitProvider | null) => {
            setEditing(provider);

            if (provider) {
                reset({
                    name: provider.name,
                    providerType: provider.providerType,
                    contactPerson: provider.contactPerson ?? "",
                    email: provider.email ?? "",
                    phone: provider.phone ?? "",
                    website: provider.website ?? "",
                    address: provider.address ?? "",
                    countryCode: provider.countryCode ?? "",
                    notes: provider.notes ?? "",
                });
            } else {
                reset(providerDefaults);
            }

            setDialogOpen(true);
        },
        [reset],
    );

    const closeDialog = (open: boolean) => {
        setDialogOpen(open);

        if (!open) {
            setEditing(null);
            reset(providerDefaults);
        }
    };

    const onSubmit = (values: ProviderFormOutput) => {
        saveMutation.mutate({
            id: editing?.id,
            payload: values,
        });
    };

    // ─── Status Confirmation ─────────────────────────

    const confirmStatusChange = () => {
        if (!statusTarget) return;

        statusMutation.mutate({
            id: statusTarget.id,
            isActive: !statusTarget.isActive,
        });
    };

    // ─── Statistics ──────────────────────────────────

    const stats = useMemo(() => {
        const active = providers.filter((provider) => provider.isActive).length;

        return {
            total: pagination?.total ?? 0,
            active,
            inactive: providers.length - active,
        };
    }, [providers, pagination?.total]);

    // ─── Table Columns ───────────────────────────────

    const columns = useMemo<ColumnDef<BenefitProvider>[]>(
        () => [
            {
                accessorKey: "name",
                header: "Provider",
                cell: ({ row }) => (
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Building2 className="h-4 w-4" />
                        </div>

                        <div className="min-w-0">
                            <p className="truncate font-medium">
                                {row.original.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {row.original.code}
                            </p>
                        </div>
                    </div>
                ),
            },
            {
                accessorKey: "providerType",
                header: "Provider Type",
                cell: ({ row }) => (
                    <Badge variant="outline">
                        {providerTypeLabels[row.original.providerType]}
                    </Badge>
                ),
            },
            {
                id: "contact",
                header: "Contact Person",
                cell: ({ row }) => (
                    <div>
                        <p className="text-sm">
                            {row.original.contactPerson || "—"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {row.original.email || "—"}
                        </p>
                    </div>
                ),
            },
            {
                accessorKey: "phone",
                header: "Phone",
                cell: ({ row }) => row.original.phone || "—",
            },
            {
                accessorKey: "isActive",
                header: "Status",
                cell: ({ row }) => (
                    <Badge
                        variant="outline"
                        className={
                            row.original.isActive
                                ? activeBadgeClass
                                : inactiveBadgeClass
                        }
                    >
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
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
                                aria-label="Provider actions"
                            >
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onClick={() =>
                                    navigate(`/benefits/providers/${row.original.id}`)
                                }
                            >
                                <Eye className="mr-2 h-4 w-4" />
                                View Provider
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => openDialog(row.original)}
                            >
                                <Edit className="mr-2 h-4 w-4" />
                                Edit Provider
                            </DropdownMenuItem>

                            <DropdownMenuItem
                                onClick={() => setStatusTarget(row.original)}
                            >
                                {row.original.isActive ? (
                                    <>
                                        <XCircle className="mr-2 h-4 w-4" />
                                        Deactivate
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle className="mr-2 h-4 w-4" />
                                        Activate
                                    </>
                                )}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ),
            },
        ],
        [openDialog],
    );

    const table = useReactTable({
        data: providers,
        columns,
        getCoreRowModel: getCoreRowModel(),
        manualPagination: true,
        pageCount: pagination?.totalPages ?? 0,
    });

    const total = pagination?.total ?? 0;
    const totalPages = pagination?.totalPages ?? 0;

    const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
    const to = Math.min(page * PAGE_SIZE, total);

    if (!canView) return null;

    return (
        <div className="space-y-5 p-4 md:p-6">
            {/* Header */}

            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">
                        Benefit Providers
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage insurance companies, TPAs and brokers
                    </p>
                </div>

                <Button variant="add" className="cursor-pointer" onClick={() => openDialog(null)}>
                    <CirclePlus className="mr-2 h-4 w-4" />
                    Add Provider
                </Button>
            </div>

            {/* Statistics */}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                    {
                        title: "Total Providers",
                        value: stats.total,
                        icon: Building2,
                        color: "text-blue-600",
                    },
                    {
                        title: "Active on This Page",
                        value: stats.active,
                        icon: CheckCircle,
                        color: "text-green-600",
                    },
                    {
                        title: "Inactive on This Page",
                        value: stats.inactive,
                        icon: XCircle,
                        color: "text-orange-500",
                    },
                ].map((stat) => (
                    <Card key={stat.title} className="rounded-xl p-4">
                        <div className="flex items-center justify-between">
                            <CardDescription>{stat.title}</CardDescription>
                            <stat.icon
                                className={`h-5 w-5 ${stat.color}`}
                            />
                        </div>
                        <CardTitle className="mt-2 text-2xl tabular-nums">
                            {stat.value}
                        </CardTitle>
                    </Card>
                ))}
            </div>

            {/* Provider Directory */}

            {isError ? (
                <Card className="flex flex-col items-center gap-3 rounded-xl p-8 text-center">
                    <p className="text-sm text-destructive">
                        {error instanceof Error
                            ? error.message
                            : "Unable to load benefit providers"}
                    </p>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => refetch()}
                    >
                        Try again
                    </Button>
                </Card>
            ) : (
                <Card className="overflow-hidden rounded-xl border">
                    <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Provider Directory
                            </CardTitle>
                            <CardDescription className="mt-1">
                                View and manage registered benefit providers
                            </CardDescription>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                            <select
                                value={statusFilter}
                                onChange={(event) => {
                                    setStatusFilter(
                                        event.target.value as BenefitProviderStatusFilter,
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
                                    placeholder="Search providers..."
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
                                            <th
                                                key={header.id}
                                                className="whitespace-nowrap px-4 py-3 text-left font-medium"
                                            >
                                                {header.isPlaceholder
                                                    ? null
                                                    : flexRender(
                                                        header.column
                                                            .columnDef.header,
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
                                                        cell.column.columnDef
                                                            .cell,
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
                                            No benefit providers found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}

                    <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-muted-foreground">
                            Showing {from} - {to} of {total} providers
                        </p>

                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage((current) => current - 1)}
                                disabled={page <= 1 || isLoading}
                            >
                                <ChevronLeft className="mr-1 h-4 w-4" />
                                Previous
                            </Button>

                            <span className="text-xs tabular-nums text-muted-foreground">
                                Page {page} of {Math.max(totalPages, 1)}
                            </span>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage((current) => current + 1)}
                                disabled={
                                    page >= totalPages ||
                                    isLoading ||
                                    totalPages === 0
                                }
                            >
                                Next
                                <ChevronRight className="ml-1 h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </Card>
            )}

            {/* Add / Edit Provider */}

            <Dialog open={dialogOpen} onOpenChange={closeDialog}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            {editing
                                ? "Edit Provider"
                                : "Add Benefit Provider"}
                        </DialogTitle>

                        <DialogDescription>
                            Enter details of the insurer, TPA or broker your
                            company works with.
                        </DialogDescription>
                    </DialogHeader>

                    <form
                        onSubmit={handleSubmit(onSubmit)}
                        className="space-y-4"
                        noValidate
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {textFields.map((field) => (
                                <div key={field.name} className="space-y-2">
                                    <Label htmlFor={field.name}>
                                        {field.label}
                                    </Label>

                                    <Input
                                        id={field.name}
                                        type={
                                            "type" in field
                                                ? field.type
                                                : "text"
                                        }
                                        placeholder={field.placeholder}
                                        {...register(field.name)}
                                    />

                                    {errors[field.name] && (
                                        <p className="text-xs text-destructive">
                                            {errors[field.name]?.message}
                                        </p>
                                    )}
                                </div>
                            ))}

                            <div className="space-y-2">
                                <Label htmlFor="phone">Phone Number</Label>

                                <Controller
                                    name="phone"
                                    control={control}
                                    render={({ field }) => (
                                        <PhoneInput
                                            id="phone"
                                            international
                                            defaultCountry="IN"
                                            value={field.value as ComponentProps<typeof PhoneInput>["value"]}
                                            onChange={(value) =>
                                                field.onChange(value ?? "")
                                            }
                                            onCountryChange={(country) =>
                                                setValue(
                                                    "countryCode",
                                                    country ?? "",
                                                    { shouldValidate: true },
                                                )
                                            }
                                            onBlur={field.onBlur}
                                            numberInputProps={{
                                                placeholder: "Enter phone number",
                                                className:
                                                    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                            }}
                                            className="PhoneInput gap-2"
                                        />
                                    )}
                                />

                                {isPhoneValid && (
                                    <p className="flex items-center gap-1.5 text-xs text-green-600">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Valid phone number
                                    </p>
                                )}

                                {isPhoneInvalid && (
                                    <p className="flex items-center gap-1.5 text-xs text-destructive">
                                        <XCircle className="h-3.5 w-3.5" />
                                        {errors.phone?.message ??
                                            "Enter a valid phone number with country code"}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="providerType">
                                    Provider Type *
                                </Label>

                                <select
                                    id="providerType"
                                    className={selectClass}
                                    {...register("providerType")}
                                >
                                    {providerTypeOptions.map((option) => (
                                        <option
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label}
                                        </option>
                                    ))}
                                </select>

                                {errors.providerType && (
                                    <p className="text-xs text-destructive">
                                        {errors.providerType.message}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="notes">Notes</Label>

                            <Textarea
                                id="notes"
                                rows={3}
                                placeholder="Additional provider information..."
                                {...register("notes")}
                            />

                            {errors.notes && (
                                <p className="text-xs text-destructive">
                                    {errors.notes.message}
                                </p>
                            )}
                        </div>

                        <DialogFooter>
                            <Button className="cursor-pointer"
                                type="button"
                                variant="outline"
                                onClick={() => closeDialog(false)}
                            >
                                Cancel
                            </Button>

                            <Button className="cursor-pointer" variant="add"
                                type="submit"
                                disabled={saveMutation.isPending}
                            >
                                {saveMutation.isPending ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Saving...
                                    </>
                                ) : editing ? (
                                    "Save Changes"
                                ) : (
                                    "Create Provider"
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Activate / Deactivate Confirmation */}

            <AlertDialog
                open={!!statusTarget}
                onOpenChange={(open) =>
                    !open && setStatusTarget(null)
                }
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {statusTarget?.isActive
                                ? "Deactivate provider?"
                                : "Activate provider?"}
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            {statusTarget?.isActive
                                ? `${statusTarget.name} and all of its plans will stop being available for new enrollments.`
                                : `${statusTarget?.name ?? "This provider"} will be available again. Its plans stay inactive until you activate them.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel className="cursor-pointer" variant="outline">
                            Cancel
                        </AlertDialogCancel>

                        <AlertDialogAction className="cursor-pointer" variant="add"
                            onClick={confirmStatusChange}
                            disabled={statusMutation.isPending}
                        >
                            {statusMutation.isPending
                                ? "Updating..."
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
