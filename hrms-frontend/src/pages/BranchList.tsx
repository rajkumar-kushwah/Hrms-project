import React from "react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type PaginationState,
    type SortingState,
} from "@tanstack/react-table";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import {
    Table,
    TableHeader,
    TableBody,
    TableHead,
    TableRow,
    TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";

import {
    AlertTriangle,
    ArrowUpDown,
    CheckCircle2,
    MapPin,
    MoreVertical,
    Plus,
    XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { useAuthStore } from "@/store/auth.store";
import {
    registerModuleRefresh,
    subscribeToCompanyData,
    unsubscribeFromCompanyData,
} from "@/lib/realtime";
import { socket } from "@/lib/socket";

import type { Branch, CreateBranchPayload, UpdateBranchPayload } from "@/types/branch.types";

import {
    getBranches,
    createBranch,
    updateBranch,
    permanentDeleteBranch,
} from "@/services/branch.service";

import {
    isSuperAdminRole,
    canViewModule,
    canCreateInModule,
    canEditInModule,
    canDeleteInModule,
} from "@/utilis/roleUtils";

import { branchSchema } from "@/validation/branch.validation";
import { CompanySelector } from "@/pages/common/CompanySelector";

const LocationPicker = React.lazy(() => import("@/pages/LocationPicker"));

type BranchFormValues = z.input<typeof branchSchema>;

type TextFieldKey = "name" | "email" | "city" | "state" | "pincode" | "address" | "managerName";

type FormFieldConfig = {
    name: TextFieldKey;
    label: string;
    placeholder: string;
    type?: string;
    required?: boolean;
};

type PhoneFieldProps = {
    value: string;
    error?: string;
    onChange: (value: string) => void;
};

const initialForm: BranchFormValues = {
    name: "",
    address: "",
    phone: "",
    email: "",
    city: "",
    state: "",
    pincode: "",
    managerName: "",
    latitude: undefined,
    longitude: undefined,
    geoRadius: undefined,
    locationName: "",
};

const BASIC_FIELDS: FormFieldConfig[] = [
    {
        name: "name",
        label: "Branch Name",
        placeholder: "e.g. Delhi Branch",
        required: true,
    },
];

const ADDRESS_FIELDS: FormFieldConfig[] = [
    { name: "city", label: "City", placeholder: "City" },
    { name: "state", label: "State", placeholder: "State" },
    {
        name: "pincode",
        label: "Pincode",
        placeholder: "6 digit pincode",
        type: "text",
    },
];

const DETAILS_FIELDS: FormFieldConfig[] = [
    { name: "address", label: "Address", placeholder: "Full Address" },
    {
        name: "managerName",
        label: "Manager Name",
        placeholder: "Manager Name",
    },
];

const STATUS_OPTIONS = [
    { label: "All Status", value: "all" },
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" },
];

const PHONE_COUNTRY_CLASS = "dark:[color-scheme:dark] dark:bg-background dark:text-foreground";

const PHONE_NUMBER_CLASS =
    "h-9 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none placeholder:text-muted-foreground";

const PhoneField = ({ value, error, onChange }: PhoneFieldProps) => {
    const isValid = !!value && isValidPhoneNumber(value);

    return (
        <div className="min-w-0 flex-1">
            <Label>Phone</Label>

            <PhoneInput
                value={value || undefined}
                onChange={(phone) => onChange(phone || "")}
                placeholder="Enter phone number"
                defaultCountry="IN"
                international
                withCountryCallingCode
                countrySelectProps={{
                    className: PHONE_COUNTRY_CLASS,
                }}
                numberInputProps={{
                    className: PHONE_NUMBER_CLASS,
                }}
            />

            {error ? (
                <p className="mt-1 flex items-center gap-2 text-sm text-red-500">
                    <XCircle className="h-4 w-4 shrink-0" />
                    {error}
                </p>
            ) : isValid ? (
                <p className="mt-1 flex items-center gap-2 text-sm text-green-600">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Valid phone number
                </p>
            ) : null}
        </div>
    );
};

const FieldError = ({ error }: { error?: string }) => {
    if (!error) return null;

    return <p className="mt-1 text-sm text-red-500">{error}</p>;
};

type TextFieldProps = {
    field: FormFieldConfig;
    register: ReturnType<typeof useForm<BranchFormValues>>["register"];
    error?: string;
};

const TextField = ({ field, register, error }: TextFieldProps) => (
    <div className="min-w-0">
        <Label>
            {field.label}
            {field.required ? " *" : ""}
        </Label>

        <Input
            type={field.type || "text"}
            placeholder={field.placeholder}
            {...register(field.name)}
            required={field.required}
            autoComplete="off"
        />

        <FieldError error={error} />
    </div>
);

const BranchList = () => {
    const { user } = useAuthStore();

    // PERMISSIONS
    const isSuperAdmin = isSuperAdminRole(user);
    const canViewBranch = canViewModule(user, "branch");
    const canCreateBranch = canCreateInModule(user, "branch");
    const canEditBranch = canEditInModule(user, "branch");
    const canDeleteBranch = canDeleteInModule(user, "branch");

    // COMPANY SCOPE
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");

    const companyScopeId = isSuperAdmin ? selectedCompanyId || undefined : undefined;

    // STATES
    const [branches, setBranches] = React.useState<Branch[]>([]);
    const [open, setOpen] = React.useState(false);
    const [editOpen, setEditOpen] = React.useState(false);
    const [statusDialogOpen, setStatusDialogOpen] = React.useState(false);
    const [dangerOpen, setDangerOpen] = React.useState(false);
    const [createMapOpen, setCreateMapOpen] = React.useState(false);
    const [editMapOpen, setEditMapOpen] = React.useState(false);

    const [selectedBranch, setSelectedBranch] = React.useState<Branch | null>(null);

    const [confirmText, setConfirmText] = React.useState("");
    const [searchQuery, setSearchQuery] = React.useState("");
    const [statusFilter, setStatusFilter] = React.useState("all");

    const [isLoading, setIsLoading] = React.useState(false);
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    // TANSTACK SORTING STATE
    const [sorting, setSorting] = React.useState<SortingState>([]);

    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    // CREATE FORM
    const createForm = useForm<BranchFormValues>({
        resolver: zodResolver(branchSchema),
        defaultValues: { ...initialForm },
        mode: "onChange",
    });

    const createPhone = useWatch({
        control: createForm.control,
        name: "phone",
    });

    // EDIT FORM
    const editForm = useForm<BranchFormValues>({
        resolver: zodResolver(branchSchema),
        defaultValues: { ...initialForm },
        mode: "onChange",
    });

    const editPhone = useWatch({
        control: editForm.control,
        name: "phone",
    });

    // LOAD BRANCHES
    const loadBranches = React.useCallback(async () => {
        if (!canViewBranch) {
            setBranches([]);
            return;
        }

        if (isSuperAdmin && !companyScopeId) {
            setBranches([]);
            return;
        }

        setIsLoading(true);

        try {
            const res = await getBranches(companyScopeId);
            setBranches(res.data.data || []);
        } catch (error: unknown) {
            const err = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };

            toast.error(err.response?.data?.message || err.message || "Failed to load branches");
        } finally {
            setIsLoading(false);
        }
    }, [canViewBranch, isSuperAdmin, companyScopeId]);

    React.useEffect(() => {
        const unregister = registerModuleRefresh("branch", () => {
            void loadBranches();
        });

        return unregister;
    }, [loadBranches]);

    React.useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadBranches();
        }, 0);

        return () => window.clearTimeout(timer);
    }, [loadBranches]);

    // REALTIME COMPANY SUBSCRIPTION
    React.useEffect(() => {
        if (!isSuperAdmin) return;

        const handleConnect = () => {
            if (selectedCompanyId) {
                subscribeToCompanyData(selectedCompanyId);
            }
        };

        if (selectedCompanyId) {
            if (socket.connected) {
                subscribeToCompanyData(selectedCompanyId);
            }

            socket.on("connect", handleConnect);
        } else {
            unsubscribeFromCompanyData();
        }

        return () => {
            socket.off("connect", handleConnect);
            unsubscribeFromCompanyData();
        };
    }, [isSuperAdmin, selectedCompanyId]);

    // FORM RESET
    const resetCreateForm = () => {
        createForm.reset({ ...initialForm });
        setCreateMapOpen(false);
    };

    const closeCreateDialog = () => {
        setOpen(false);
        resetCreateForm();
    };

    const closeEditDialog = () => {
        setEditOpen(false);
        setEditMapOpen(false);
        setDangerOpen(false);
        setConfirmText("");
        setSelectedBranch(null);
        editForm.reset({ ...initialForm });
    };

    // FILTER BRANCHES
    const filteredBranches = React.useMemo(() => {
        const search = searchQuery.trim().toLowerCase();

        return branches.filter((branch) => {
            const matchSearch =
                !search ||
                branch.name.toLowerCase().includes(search) ||
                branch.code.toLowerCase().includes(search);

            const matchStatus =
                statusFilter === "all" ||
                (statusFilter === "active" ? branch.isActive : !branch.isActive);

            return matchSearch && matchStatus;
        });
    }, [branches, searchQuery, statusFilter]);

    // CREATE BRANCH
    const handleSubmit = createForm.handleSubmit(async (values) => {
        if (!canCreateBranch) {
            toast.error("You don't have permission to create branches.");
            return;
        }

        if (isSuperAdmin && !companyScopeId) {
            toast.error("Please select a company first.");
            return;
        }

        setIsSubmitting(true);

        try {
            const payload = values as CreateBranchPayload;
            const res = await createBranch(payload, companyScopeId);

            toast.success("Branch created successfully!");
            setBranches((prev) => [res.data.data, ...prev]);

            closeCreateDialog();
        } catch (error: unknown) {
            const err = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };

            toast.error(err.response?.data?.message || err.message || "Failed to create branch");
        } finally {
            setIsSubmitting(false);
        }
    });

    // OPEN EDIT DIALOG
    const handleOpenEdit = React.useCallback(
        (branch: Branch) => {
            if (!canEditBranch) {
                toast.error("You don't have permission to edit branches.");
                return;
            }

            setSelectedBranch(branch);

            editForm.reset({
                name: branch.name,
                address: branch.address ?? "",
                phone: branch.phone ?? "",
                email: branch.email ?? "",
                city: branch.city ?? "",
                state: branch.state ?? "",
                pincode: branch.pincode ?? "",
                managerName: branch.managerName ?? "",
                latitude: branch.latitude ?? undefined,
                longitude: branch.longitude ?? undefined,
                geoRadius: branch.geoRadius ?? undefined,
                locationName: branch.locationName ?? "",
                isActive: branch.isActive,
            });

            setEditMapOpen(false);
            setEditOpen(true);
        },
        [canEditBranch, editForm],
    );

    // UPDATE BRANCH
    const handleUpdate = editForm.handleSubmit(async (values) => {
        if (!canEditBranch) {
            toast.error("You don't have permission to edit branches.");
            return;
        }

        if (!selectedBranch) return;

        if (isSuperAdmin && !companyScopeId) {
            toast.error("Please select a company first.");
            return;
        }

        setIsSubmitting(true);

        try {
            const payload = values as UpdateBranchPayload;

            const res = await updateBranch(selectedBranch.id, payload, companyScopeId);

            const updatedBranch: Branch = {
                ...selectedBranch,
                ...res.data.data,
            };

            setBranches((prev) =>
                prev.map((branch) => (branch.id === selectedBranch.id ? updatedBranch : branch)),
            );

            toast.success("Branch updated successfully!");
            closeEditDialog();
        } catch (error: unknown) {
            const err = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };

            toast.error(err.response?.data?.message || err.message || "Failed to update branch");
        } finally {
            setIsSubmitting(false);
        }
    });

    // ACTIVATE / DEACTIVATE BRANCH
    const handleToggleStatus = async () => {
        if (!canEditBranch) {
            toast.error("You don't have permission to update branches.");
            return;
        }

        if (!selectedBranch) return;

        if (isSuperAdmin && !companyScopeId) {
            toast.error("Please select a company first.");
            return;
        }

        setIsSubmitting(true);

        try {
            const res = await updateBranch(
                selectedBranch.id,
                { isActive: !selectedBranch.isActive },
                companyScopeId,
            );

            setBranches((prev) =>
                prev.map((branch) =>
                    branch.id === selectedBranch.id ? { ...branch, ...res.data.data } : branch,
                ),
            );

            toast.success(
                `Branch ${selectedBranch.isActive ? "deactivated" : "activated"} successfully!`,
            );

            setStatusDialogOpen(false);
            setSelectedBranch(null);
        } catch (error: unknown) {
            const err = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };

            toast.error(err.response?.data?.message || err.message || "Failed to update branch");
        } finally {
            setIsSubmitting(false);
        }
    };

    // PERMANENT DELETE BRANCH
    const handlePermanentDelete = async () => {
        if (!canDeleteBranch) {
            toast.error("You don't have permission to delete branches.");
            return;
        }

        if (!selectedBranch) return;

        if (isSuperAdmin && !companyScopeId) {
            toast.error("Please select a company first.");
            return;
        }

        if (confirmText.trim() !== selectedBranch.name) {
            toast.error("Branch name doesn't match");
            return;
        }

        setIsSubmitting(true);

        try {
            await permanentDeleteBranch(selectedBranch.id, companyScopeId);

            setBranches((prev) => prev.filter((branch) => branch.id !== selectedBranch.id));

            toast.success("Branch deleted successfully!");

            closeEditDialog();
            setStatusDialogOpen(false);
        } catch (error: unknown) {
            const err = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };

            toast.error(err.response?.data?.message || err.message || "Failed to delete branch");
        } finally {
            setIsSubmitting(false);
        }
    };

    // TANSTACK TABLE COLUMNS
    const columns = React.useMemo<ColumnDef<Branch, unknown>[]>(() => {
        const tableColumns: ColumnDef<Branch, unknown>[] = [
            {
                id: "index",
                header: "#",
                cell: ({ row }) => row.index + pagination.pageIndex * pagination.pageSize + 1,
                enableSorting: false,
            },
            {
                accessorKey: "name",
                header: "Name",
                cell: ({ row }) => row.original.name,
            },
            {
                accessorKey: "code",
                header: "Code",
                cell: ({ row }) => row.original.code,
            },
        ];

        if (isSuperAdmin) {
            tableColumns.push({
                id: "company",
                accessorFn: (row) => row.company?.name ?? "—",
                header: "Company",
            });
        }

        tableColumns.push(
            {
                id: "phone",
                accessorFn: (row) => row.phone ?? "—",
                header: "Phone",
            },
            {
                id: "manager",
                accessorFn: (row) => row.managerName ?? "—",
                header: "Manager",
            },
            {
                id: "location",
                accessorFn: (row) => row.locationName ?? "—",
                header: "Location",
            },
            {
                id: "status",
                accessorFn: (row) => (row.isActive ? "Active" : "Inactive"),
                header: "Status",
                cell: ({ row }) => (
                    <Badge
                        className={
                            row.original.isActive
                                ? "bg-green-100 text-green-700 hover:bg-green-100"
                                : "bg-red-100 text-red-700 hover:bg-red-100"
                        }
                    >
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
            {
                id: "actions",
                header: "Actions",
                enableSorting: false,
                cell: ({ row }) => {
                    const branch = row.original;
                    const hasActions = canEditBranch || canDeleteBranch;

                    if (!hasActions) return null;

                    return (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label="Branch actions">
                                    <MoreVertical className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>

                            <DropdownMenuContent align="end">
                                <DropdownMenuGroup>
                                    {canEditBranch && (
                                        <>
                                            <DropdownMenuItem
                                                onClick={() => handleOpenEdit(branch)}
                                            >
                                                Edit
                                            </DropdownMenuItem>

                                            <DropdownMenuItem
                                                variant="destructive"
                                                onClick={() => {
                                                    setSelectedBranch(branch);
                                                    setStatusDialogOpen(true);
                                                }}
                                            >
                                                {branch.isActive ? "Deactivate" : "Activate"}
                                            </DropdownMenuItem>
                                        </>
                                    )}

                                    {canDeleteBranch && (
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onClick={() => {
                                                setSelectedBranch(branch);
                                                setConfirmText("");
                                                setDangerOpen(true);
                                            }}
                                        >
                                            Delete Branch
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    );
                },
            },
        );

        return tableColumns;
    }, [
        isSuperAdmin,
        canEditBranch,
        canDeleteBranch,
        handleOpenEdit,
        pagination.pageIndex,
        pagination.pageSize,
    ]);

    // TANSTACK TABLE INSTANCE
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredBranches,
        columns,
        state: {
            sorting,
            pagination,
        },
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getRowId: (row) => String(row.id),
    });

    if (!canViewBranch) return null;

    return (
        <div className="flex flex-col gap-4">
            {/* HEADER */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    {isSuperAdmin && (
                        <CompanySelector
                            selectedCompanyId={selectedCompanyId}
                            onCompanyChange={(companyId) => {
                                setSelectedCompanyId(companyId);
                                setBranches([]);
                                setSearchQuery("");
                                table.setPageIndex(0);
                            }}
                        />
                    )}

                    <Input
                        type="search"
                        placeholder="Search branch name or code..."
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            table.setPageIndex(0);
                        }}
                        className="w-full sm:w-64"
                        autoComplete="off"
                    />

                    <Select
                        value={statusFilter}
                        onValueChange={(value) => {
                            setStatusFilter(value);
                            table.setPageIndex(0);
                        }}
                    >
                        <SelectTrigger className="w-36">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            {STATUS_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {canCreateBranch && (
                    <Button
                        size="sm"
                        variant="add"
                        className="cursor-pointer"
                        disabled={isSuperAdmin && !companyScopeId}
                        onClick={() => setOpen(true)}
                    >
                        <Plus className="mr-2 h-4 w-4" />
                        Add Branch
                    </Button>
                )}
            </div>

            {/* CREATE DIALOG */}
            {canCreateBranch && (
                <Dialog
                    open={open}
                    onOpenChange={(value) => {
                        if (!value) closeCreateDialog();
                        else setOpen(true);
                    }}
                >
                    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
                        <DialogHeader>
                            <DialogTitle>Add Branch</DialogTitle>
                            <DialogDescription>Fill in the branch details below.</DialogDescription>
                        </DialogHeader>

                        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                            {BASIC_FIELDS.map((field) => (
                                <TextField
                                    key={field.name}
                                    field={field}
                                    register={createForm.register}
                                    error={createForm.formState.errors[field.name]?.message}
                                />
                            ))}

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <PhoneField
                                    value={createPhone ?? ""}
                                    error={createForm.formState.errors.phone?.message}
                                    onChange={(phone) =>
                                        createForm.setValue("phone", phone, {
                                            shouldValidate: true,
                                            shouldDirty: true,
                                        })
                                    }
                                />

                                <TextField
                                    field={{
                                        name: "email",
                                        label: "Email",
                                        placeholder: "Email address",
                                        type: "email",
                                    }}
                                    register={createForm.register}
                                    error={createForm.formState.errors.email?.message}
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                {ADDRESS_FIELDS.map((field) => (
                                    <TextField
                                        key={field.name}
                                        field={field}
                                        register={createForm.register}
                                        error={createForm.formState.errors[field.name]?.message}
                                    />
                                ))}
                            </div>

                            {DETAILS_FIELDS.map((field) => (
                                <TextField
                                    key={field.name}
                                    field={field}
                                    register={createForm.register}
                                    error={createForm.formState.errors[field.name]?.message}
                                />
                            ))}

                            {/* LOCATION */}
                            <div className="space-y-2">
                                <Label>Branch Location</Label>

                                <div className="flex flex-wrap items-center gap-3">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setCreateMapOpen(true)}
                                    >
                                        <MapPin className="mr-2 h-4 w-4" />
                                        {createForm.getValues("latitude") != null
                                            ? "Update Location"
                                            : "Set Location"}
                                    </Button>

                                    {createForm.getValues("latitude") != null &&
                                        createForm.getValues("longitude") != null && (
                                            <span className="text-xs text-muted-foreground">
                                                {createForm.getValues("latitude")!.toFixed(4)},{" "}
                                                {createForm.getValues("longitude")!.toFixed(4)}
                                                {" — "}
                                                {createForm.getValues("geoRadius") ?? 0} m radius
                                            </span>
                                        )}
                                </div>

                                <FieldError
                                    error={
                                        createForm.formState.errors.latitude?.message ||
                                        createForm.formState.errors.longitude?.message
                                    }
                                />
                            </div>

                            <Button
                                type="submit"
                                variant="add"
                                className="w-full"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Creating..." : "Create Branch"}
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
            )}

            {/* CREATE LOCATION PICKER */}
            {canCreateBranch && createMapOpen && (
                <React.Suspense fallback={null}>
                    <LocationPicker
                        open={createMapOpen}
                        onOpenChange={setCreateMapOpen}
                        initialLat={createForm.getValues("latitude")}
                        initialLng={createForm.getValues("longitude")}
                        initialRadius={createForm.getValues("geoRadius")}
                        initialLocationName={
                            createForm.getValues("locationName") as string | undefined
                        }
                        onConfirm={(lat, lng, radius, locationName) => {
                            createForm.setValue("latitude", lat, {
                                shouldValidate: true,
                                shouldDirty: true,
                            });
                            createForm.setValue("longitude", lng, {
                                shouldValidate: true,
                                shouldDirty: true,
                            });
                            createForm.setValue("geoRadius", radius, {
                                shouldValidate: true,
                                shouldDirty: true,
                            });
                            createForm.setValue("locationName", locationName, {
                                shouldDirty: true,
                            });
                        }}
                    />
                </React.Suspense>
            )}

            {/* EDIT DIALOG */}
            {canEditBranch && (
                <Dialog
                    open={editOpen}
                    onOpenChange={(value) => {
                        if (!value) closeEditDialog();
                        else setEditOpen(true);
                    }}
                >
                    <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:w-full">
                        <DialogHeader className="shrink-0 border-b px-5 py-4">
                            <DialogTitle>Edit Branch — {selectedBranch?.name}</DialogTitle>
                            <DialogDescription>Update branch details.</DialogDescription>
                        </DialogHeader>

                        <form
                            onSubmit={handleUpdate}
                            className="flex min-h-0 flex-1 flex-col"
                            noValidate
                        >
                            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                                {BASIC_FIELDS.map((field) => (
                                    <TextField
                                        key={field.name}
                                        field={field}
                                        register={editForm.register}
                                        error={editForm.formState.errors[field.name]?.message}
                                    />
                                ))}

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <PhoneField
                                        value={editPhone ?? ""}
                                        error={editForm.formState.errors.phone?.message}
                                        onChange={(phone) =>
                                            editForm.setValue("phone", phone, {
                                                shouldValidate: true,
                                                shouldDirty: true,
                                            })
                                        }
                                    />

                                    <TextField
                                        field={{
                                            name: "email",
                                            label: "Email",
                                            placeholder: "Email address",
                                            type: "email",
                                        }}
                                        register={editForm.register}
                                        error={editForm.formState.errors.email?.message}
                                    />
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    {ADDRESS_FIELDS.map((field) => (
                                        <TextField
                                            key={field.name}
                                            field={field}
                                            register={editForm.register}
                                            error={editForm.formState.errors[field.name]?.message}
                                        />
                                    ))}
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    {DETAILS_FIELDS.map((field) => (
                                        <TextField
                                            key={field.name}
                                            field={field}
                                            register={editForm.register}
                                            error={editForm.formState.errors[field.name]?.message}
                                        />
                                    ))}
                                </div>

                                {/* LOCATION */}
                                <div className="space-y-2">
                                    <Label>Branch Location</Label>

                                    <div className="flex flex-wrap items-center gap-3">
                                        <Button
                                            variant="outline"
                                            type="button"
                                            onClick={() => setEditMapOpen(true)}
                                        >
                                            <MapPin className="mr-2 h-4 w-4" />
                                            {editForm.getValues("latitude") != null
                                                ? "Update Location"
                                                : "Set Location"}
                                        </Button>

                                        {editForm.getValues("latitude") != null &&
                                            editForm.getValues("longitude") != null && (
                                                <span className="text-xs text-muted-foreground">
                                                    {editForm.getValues("latitude")!.toFixed(4)},{" "}
                                                    {editForm.getValues("longitude")!.toFixed(4)}
                                                    {" — "}
                                                    {editForm.getValues("geoRadius") ?? 0} m radius
                                                </span>
                                            )}
                                    </div>

                                    <FieldError
                                        error={
                                            editForm.formState.errors.latitude?.message ||
                                            editForm.formState.errors.longitude?.message
                                        }
                                    />
                                </div>

                                {/* DANGER ZONE */}
                                {canDeleteBranch && (
                                    <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/20">
                                        <h4 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
                                            <AlertTriangle className="h-4 w-4" />
                                            Danger Zone
                                        </h4>

                                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                            Permanently delete this branch. This action cannot be
                                            undone. Branches with assigned employees or categories
                                            cannot be deleted.
                                        </p>

                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="sm"
                                            className="mt-3"
                                            onClick={() => {
                                                setConfirmText("");
                                                setDangerOpen(true);
                                            }}
                                        >
                                            Delete Branch
                                        </Button>
                                    </div>
                                )}
                            </div>

                            <div className="flex shrink-0 justify-end border-t bg-background px-5 py-3">
                                <Button
                                    type="submit"
                                    variant="add"
                                    className="w-full sm:w-auto"
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? "Updating..." : "Update Branch"}
                                </Button>
                            </div>
                        </form>
                    </DialogContent>
                </Dialog>
            )}

            {/* EDIT LOCATION PICKER */}
            {canEditBranch && editMapOpen && (
                <React.Suspense fallback={null}>
                    <LocationPicker
                        open={editMapOpen}
                        onOpenChange={setEditMapOpen}
                        initialLat={editForm.getValues("latitude")}
                        initialLng={editForm.getValues("longitude")}
                        initialRadius={editForm.getValues("geoRadius")}
                        initialLocationName={
                            editForm.getValues("locationName") as string | undefined
                        }
                        onConfirm={(lat, lng, radius, locationName) => {
                            editForm.setValue("latitude", lat, {
                                shouldValidate: true,
                                shouldDirty: true,
                            });
                            editForm.setValue("longitude", lng, {
                                shouldValidate: true,
                                shouldDirty: true,
                            });
                            editForm.setValue("geoRadius", radius, {
                                shouldValidate: true,
                                shouldDirty: true,
                            });
                            editForm.setValue("locationName", locationName, {
                                shouldDirty: true,
                            });
                        }}
                    />
                </React.Suspense>
            )}

            {/* DELETE CONFIRMATION DIALOG */}
            {canDeleteBranch && (
                <Dialog
                    open={dangerOpen}
                    onOpenChange={(value) => {
                        setDangerOpen(value);

                        if (!value) setConfirmText("");
                    }}
                >
                    <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
                                <AlertTriangle className="h-5 w-5" />
                                Delete Branch
                            </DialogTitle>

                            <DialogDescription>
                                Are you sure you want to permanently delete{" "}
                                <strong>{selectedBranch?.name}</strong>? This action cannot be
                                undone.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-2">
                            <Label>
                                Type <strong>{selectedBranch?.name}</strong> to confirm.
                            </Label>

                            <Input
                                value={confirmText}
                                onChange={(e) => setConfirmText(e.target.value)}
                                placeholder="Type branch name"
                                autoComplete="off"
                            />
                        </div>

                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSubmitting}
                                onClick={() => {
                                    setDangerOpen(false);
                                    setConfirmText("");
                                }}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="button"
                                variant="destructive"
                                disabled={confirmText !== selectedBranch?.name || isSubmitting}
                                onClick={handlePermanentDelete}
                            >
                                {isSubmitting ? "Deleting..." : "Delete Branch"}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* STATUS DIALOG */}
            {canEditBranch && (
                <Dialog
                    open={statusDialogOpen}
                    onOpenChange={(value) => {
                        setStatusDialogOpen(value);

                        if (!value) setSelectedBranch(null);
                    }}
                >
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Update Branch Status</DialogTitle>

                            <DialogDescription>
                                You are about to{" "}
                                <strong>
                                    {selectedBranch?.isActive ? "deactivate" : "activate"}
                                </strong>{" "}
                                <strong>{selectedBranch?.name}</strong>.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex justify-end gap-2">
                            <Button
                                variant="outline"
                                disabled={isSubmitting}
                                onClick={() => {
                                    setStatusDialogOpen(false);
                                    setSelectedBranch(null);
                                }}
                            >
                                Cancel
                            </Button>

                            <Button
                                variant="destructive"
                                disabled={isSubmitting}
                                onClick={handleToggleStatus}
                            >
                                {isSubmitting
                                    ? "Updating..."
                                    : selectedBranch?.isActive
                                      ? "Deactivate"
                                      : "Activate"}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* BRANCH TABLE */}
            <div className="grid w-full grid-cols-1 overflow-x-auto rounded-lg border bg-card">
                <div className="h-full overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-muted">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead
                                            key={header.id}
                                            className={
                                                header.id === "actions"
                                                    ? "sticky right-0 min-w-24 bg-muted"
                                                    : header.id === "name"
                                                      ? "min-w-37.5"
                                                      : header.id === "code"
                                                        ? "min-w-25"
                                                        : header.id === "company"
                                                          ? "min-w-37.5"
                                                          : header.id === "phone"
                                                            ? "min-w-32"
                                                            : header.id === "manager"
                                                              ? "min-w-37.5"
                                                              : header.id === "location"
                                                                ? "min-w-40"
                                                                : header.id === "status"
                                                                  ? "min-w-24"
                                                                  : ""
                                            }
                                        >
                                            {header.isPlaceholder ? null : (
                                                <div className="flex items-center">
                                                    {header.column.getCanSort() ? (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="-ml-3 h-8"
                                                            onClick={header.column.getToggleSortingHandler()}
                                                        >
                                                            {flexRender(
                                                                header.column.columnDef.header,
                                                                header.getContext(),
                                                            )}

                                                            <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
                                                        </Button>
                                                    ) : (
                                                        flexRender(
                                                            header.column.columnDef.header,
                                                            header.getContext(),
                                                        )
                                                    )}
                                                </div>
                                            )}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            ))}
                        </TableHeader>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        Loading branches...
                                    </TableCell>
                                </TableRow>
                            ) : table.getRowModel().rows.length > 0 ? (
                                table.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id}>
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                className={
                                                    cell.column.id === "actions"
                                                        ? "sticky right-0 bg-card"
                                                        : ""
                                                }
                                            >
                                                {flexRender(
                                                    cell.column.columnDef.cell,
                                                    cell.getContext(),
                                                )}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        {isSuperAdmin && !companyScopeId
                                            ? "Select a company to view branches."
                                            : "No branches found."}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* PAGINATION */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span>Rows per page</span>

                        <Select
                            value={String(table.getState().pagination.pageSize)}
                            onValueChange={(value) => table.setPageSize(Number(value))}
                        >
                            <SelectTrigger className="h-8 w-20">
                                <SelectValue />
                            </SelectTrigger>

                            <SelectContent position="popper">
                                {[10, 20, 50].map((size) => (
                                    <SelectItem key={size} value={String(size)}>
                                        {size}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <span>
                            {filteredBranches.length === 0
                                ? "0 results"
                                : `${table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1}-${Math.min(
                                      (table.getState().pagination.pageIndex + 1) *
                                          table.getState().pagination.pageSize,
                                      filteredBranches.length,
                                  )} of ${filteredBranches.length}`}
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => table.previousPage()}
                            disabled={!table.getCanPreviousPage()}
                        >
                            Previous
                        </Button>

                        <span className="text-sm text-muted-foreground">
                            Page {table.getState().pagination.pageIndex + 1} of{" "}
                            {Math.max(table.getPageCount(), 1)}
                        </span>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => table.nextPage()}
                            disabled={!table.getCanNextPage()}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BranchList;
