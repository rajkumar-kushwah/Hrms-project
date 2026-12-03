import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    type ColumnDef,
    type PaginationState,
    type SortingState,
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";
import { toast } from "sonner";
import {
    CalendarDays,
    MoreHorizontal,
    Pencil,
    Plus,
    RefreshCw,
    ToggleLeft,
    ToggleRight,
    Trash2,
    ArrowUpDown,
} from "lucide-react";

import { api } from "@/api/axios";
import type {
    HolidayType,
    CreateHolidayPayload,
    UpdateHolidayPayload,
} from "@/types/holiday.types";
import { createHolidaySchema } from "@/validation/holiday.validation";
import { useAuthStore } from "@/store/auth.store";
import {
    isSuperAdminRole,
    canViewModule,
    canCreateInModule,
    canEditInModule,
    canDeleteInModule,
} from "@/utilis/roleUtils";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

// Types & Constants

type HolidayForm = {
    name: string;
    startDate: string;
    endDate: string;
};

type CompanyOption = {
    id: string;
    name: string;
};

const MODULE_NAME = "holiday";

const EMPTY_FORM: HolidayForm = {
    name: "",
    startDate: "",
    endDate: "",
};

// Helpers

const getErrorMessage = (error: unknown): string => {
    if (typeof error === "object" && error !== null && "response" in error) {
        const response = error.response;

        if (typeof response === "object" && response !== null && "data" in response) {
            const data = response.data;

            if (
                typeof data === "object" &&
                data !== null &&
                "message" in data &&
                typeof data.message === "string"
            ) {
                return data.message;
            }
        }
    }

    return error instanceof Error ? error.message : "Something went wrong. Please try again.";
};

const formatDate = (value: string): string => {
    if (!value) return "-";

    const date = new Date(`${value.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const toDateInputValue = (value: string): string => (value ? value.slice(0, 10) : "");

// Holiday Page

export default function HolidayPage() {
    const user = useAuthStore((state) => state.user);

    // PBAC Permissions
    const isSuperAdmin = isSuperAdminRole(user);
    const canViewHoliday = canViewModule(user, MODULE_NAME);
    const canCreateHoliday = canCreateInModule(user, MODULE_NAME);
    const canEditHoliday = canEditInModule(user, MODULE_NAME);
    const canDeleteHoliday = canDeleteInModule(user, MODULE_NAME);

    const hasActions = canEditHoliday || canDeleteHoliday;

    // Company State
    const [companies, setCompanies] = useState<CompanyOption[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = useState("");

    // Holiday State
    const [holidays, setHolidays] = useState<HolidayType[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [actionId, setActionId] = useState<string | null>(null);

    // Dialog State
    const [open, setOpen] = useState(false);
    const [editHoliday, setEditHoliday] = useState<HolidayType | null>(null);
    const [deleteHolidayItem, setDeleteHolidayItem] = useState<HolidayType | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Table State
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    // React Hook Form + Zod
    const {
        register,
        handleSubmit,
        reset,
        trigger,
        setValue,
        formState: { errors },
    } = useForm<HolidayForm>({
        resolver: zodResolver(createHolidaySchema),
        defaultValues: EMPTY_FORM,
        mode: "onChange",
    });

    const startDateField = register("startDate");
    const endDateField = register("endDate");

    // Request Configuration

    const requestConfig = useCallback(() => {
        if (isSuperAdmin) {
            if (!selectedCompanyId) {
                throw new Error("Please select a company first");
            }

            return {
                headers: {
                    "x-company-id": selectedCompanyId,
                },
            };
        }

        return {};
    }, [isSuperAdmin, selectedCompanyId]);

    // Load Companies (Super Admin)

    useEffect(() => {
        if (!canViewHoliday || !isSuperAdmin) return;

        let cancelled = false;

        const loadCompanies = async () => {
            try {
                const response = await api.get("/company");

                if (cancelled) return;

                const result = response?.data?.data;

                if (!Array.isArray(result)) {
                    setCompanies([]);
                    toast.error("Company list response is invalid");
                    return;
                }

                const options: CompanyOption[] = result
                    .filter(
                        (company: unknown): company is Record<string, unknown> =>
                            typeof company === "object" &&
                            company !== null &&
                            "id" in company &&
                            typeof company.id === "string",
                    )
                    .map((company) => ({
                        id: company.id as string,
                        name:
                            typeof company.name === "string"
                                ? company.name
                                : typeof company.companyName === "string"
                                  ? company.companyName
                                  : "Unnamed Company",
                    }));

                setCompanies(options);

                if (options.length === 0) {
                    toast.error("No companies found");
                }
            } catch (error: unknown) {
                if (!cancelled) {
                    toast.error(getErrorMessage(error));
                }
            }
        };

        void loadCompanies();

        return () => {
            cancelled = true;
        };
    }, [canViewHoliday, isSuperAdmin]);

    // Load Holidays

    const loadHolidays = useCallback(
        async (isRefresh = false) => {
            if (!canViewHoliday) {
                setHolidays([]);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            if (isSuperAdmin && !selectedCompanyId) {
                setHolidays([]);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            try {
                if (isRefresh) {
                    setRefreshing(true);
                } else {
                    setLoading(true);
                }

                const response = await api.get("/holidays", requestConfig());

                const result = response?.data?.data;
                setHolidays(Array.isArray(result) ? result : []);
            } catch (error: unknown) {
                setHolidays([]);
                toast.error(getErrorMessage(error));
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [canViewHoliday, isSuperAdmin, selectedCompanyId, requestConfig],
    );

    // Initial Load / Company Change

    useEffect(() => {
        let cancelled = false;

        const fetchHolidays = async () => {
            await Promise.resolve();

            if (cancelled) return;

            if (!canViewHoliday || (isSuperAdmin && !selectedCompanyId)) {
                setHolidays([]);
                setLoading(false);
                return;
            }

            setLoading(true);

            try {
                const response = await api.get("/holidays", requestConfig());

                if (cancelled) return;

                const result = response?.data?.data;
                setHolidays(Array.isArray(result) ? result : []);
            } catch (error: unknown) {
                if (!cancelled) {
                    setHolidays([]);
                    toast.error(getErrorMessage(error));
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void fetchHolidays();

        return () => {
            cancelled = true;
        };
    }, [canViewHoliday, isSuperAdmin, selectedCompanyId, requestConfig]);

    // Form Helpers

    const resetForm = () => {
        reset(EMPTY_FORM);
        setEditHoliday(null);
    };

    const openAddDialog = () => {
        if (!canCreateHoliday) {
            toast.error("You don't have permission to create holidays.");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first");
            return;
        }

        resetForm();
        setOpen(true);
    };

    const openEditDialog = useCallback(
        (holiday: HolidayType) => {
            if (!canEditHoliday) {
                toast.error("You don't have permission to edit holidays.");
                return;
            }

            setEditHoliday(holiday);

            reset({
                name: holiday.name,
                startDate: toDateInputValue(holiday.startDate),
                endDate: toDateInputValue(holiday.endDate),
            });

            setOpen(true);
        },
        [canEditHoliday, reset],
    );

    const handleOpenChange = (nextOpen: boolean) => {
        setOpen(nextOpen);

        if (!nextOpen && !saving) {
            resetForm();
        }
    };

    // Create / Update Holiday

    const onSubmit = async (values: HolidayForm) => {
        if (editHoliday ? !canEditHoliday : !canCreateHoliday) {
            toast.error("You don't have permission to perform this action.");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first");
            return;
        }

        setSaving(true);

        try {
            const config = requestConfig();

            const payload: CreateHolidayPayload = {
                name: values.name,
                startDate: values.startDate,
                endDate: values.endDate,
            };

            if (editHoliday) {
                const updatePayload: UpdateHolidayPayload = payload;

                await api.put(`/holidays/${editHoliday.id}`, updatePayload, config);

                toast.success("Holiday updated successfully");
            } else {
                await api.post("/holidays", payload, config);
                toast.success("Holiday created successfully");
            }

            setOpen(false);
            resetForm();

            await loadHolidays(true);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    // Delete Holiday

    const handleDelete = async () => {
        if (!canDeleteHoliday) {
            toast.error("You don't have permission to delete holidays.");
            return;
        }

        if (!deleteHolidayItem) return;

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first");
            return;
        }

        try {
            setDeleting(true);

            await api.delete(`/holidays/${deleteHolidayItem.id}`, requestConfig());

            toast.success("Holiday deleted successfully");
            setDeleteHolidayItem(null);

            await loadHolidays(true);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error));
        } finally {
            setDeleting(false);
        }
    };

    // Toggle Holiday Status

    const handleToggleStatus = useCallback(
        async (holiday: HolidayType) => {
            if (!canEditHoliday) {
                toast.error("You don't have permission to change holiday status.");
                return;
            }

            try {
                setActionId(holiday.id);

                const config = requestConfig();

                if (holiday.isActive) {
                    await api.patch(`/holidays/${holiday.id}/deactivate`, {}, config);

                    toast.success("Holiday deactivated successfully");
                } else {
                    await api.patch(`/holidays/${holiday.id}/activate`, {}, config);

                    toast.success("Holiday activated successfully");
                }

                await loadHolidays(true);
            } catch (error: unknown) {
                toast.error(getErrorMessage(error));
            } finally {
                setActionId(null);
            }
        },
        [canEditHoliday, requestConfig, loadHolidays],
    );

    // TanStack Table Columns

    const columns = useMemo<ColumnDef<HolidayType>[]>(() => {
        const tableColumns: ColumnDef<HolidayType>[] = [
            {
                accessorKey: "name",
                header: "Holiday",
                cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
            },
            {
                id: "startDate",
                accessorFn: (row) => new Date(`${row.startDate.slice(0, 10)}T00:00:00`).getTime(),
                header: "Start Date",
                cell: ({ row }) => formatDate(row.original.startDate),
            },
            {
                id: "endDate",
                accessorFn: (row) => new Date(`${row.endDate.slice(0, 10)}T00:00:00`).getTime(),
                header: "End Date",
                cell: ({ row }) => formatDate(row.original.endDate),
            },
            {
                id: "status",
                accessorFn: (row) => (row.isActive ? "Active" : "Inactive"),
                header: "Status",
                cell: ({ row }) => (
                    <Badge variant={row.original.isActive ? "default" : "secondary"}>
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
        ];

        if (hasActions) {
            tableColumns.push({
                id: "actions",
                header: "Actions",
                enableSorting: false,
                cell: ({ row }) => {
                    const holiday = row.original;

                    return (
                        <div className="sticky right-0 bg-card">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Actions for ${holiday.name}`}
                                        disabled={actionId === holiday.id}
                                    >
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>

                                <DropdownMenuContent align="end">
                                    {canEditHoliday && (
                                        <>
                                            <DropdownMenuItem
                                                onClick={() => openEditDialog(holiday)}
                                            >
                                                <Pencil className="mr-2 h-4 w-4" />
                                                Edit
                                            </DropdownMenuItem>

                                            <DropdownMenuItem
                                                onClick={() => void handleToggleStatus(holiday)}
                                            >
                                                {holiday.isActive ? (
                                                    <ToggleLeft className="mr-2 h-4 w-4" />
                                                ) : (
                                                    <ToggleRight className="mr-2 h-4 w-4" />
                                                )}

                                                {holiday.isActive ? "Deactivate" : "Activate"}
                                            </DropdownMenuItem>
                                        </>
                                    )}

                                    {canDeleteHoliday && (
                                        <DropdownMenuItem
                                            className="text-destructive focus:text-destructive"
                                            onSelect={() => setDeleteHolidayItem(holiday)}
                                        >
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    );
                },
            });
        }

        return tableColumns;
    }, [
        hasActions,
        canEditHoliday,
        canDeleteHoliday,
        actionId,
        openEditDialog,
        handleToggleStatus,
    ]);

    // TanStack Table
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: holidays,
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
    });

    // Reset page when company changes
    useEffect(() => {
        setPagination((prev) => ({
            ...prev,
            pageIndex: 0,
        }));
    }, [selectedCompanyId]);

    // Permission Guard

    if (!canViewHoliday) return null;

    // Render

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                        Manage company holidays and their date ranges.
                    </p>

                    {isSuperAdmin && (
                        <div className="w-full max-w-sm space-y-1">
                            <Label htmlFor="holiday-company">Select Company</Label>

                            <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                                <SelectTrigger id="holiday-company">
                                    <SelectValue placeholder="Choose a company" />
                                </SelectTrigger>

                                <SelectContent position="popper" avoidCollisions={true}>
                                    {companies.map((company) => (
                                        <SelectItem key={company.id} value={company.id}>
                                            {company.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="add"
                        size="sm"
                        onClick={() => void loadHolidays(true)}
                        disabled={refreshing || loading || (isSuperAdmin && !selectedCompanyId)}
                    >
                        <RefreshCw className={refreshing ? "animate-spin" : ""} />
                        Refresh
                    </Button>

                    {canCreateHoliday && (
                        <Button
                            type="button"
                            variant="add"
                            onClick={openAddDialog}
                            disabled={isSuperAdmin && !selectedCompanyId}
                        >
                            <Plus className="mr-2 h-4 w-4" />
                            Add Holiday
                        </Button>
                    )}
                </div>
            </div>

            {/* Delete Confirmation Dialog */}

            {canDeleteHoliday && (
                <Dialog
                    open={Boolean(deleteHolidayItem)}
                    onOpenChange={(nextOpen) => {
                        if (!nextOpen && !deleting) {
                            setDeleteHolidayItem(null);
                        }
                    }}
                >
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Delete Holiday</DialogTitle>

                            <DialogDescription>
                                Are you sure you want to delete{" "}
                                <span className="font-medium text-foreground">
                                    {deleteHolidayItem?.name}
                                </span>
                                ? This action cannot be undone.
                            </DialogDescription>
                        </DialogHeader>

                        <DialogFooter className="gap-2 sm:gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDeleteHolidayItem(null)}
                                disabled={deleting}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="button"
                                variant="destructive"
                                onClick={() => void handleDelete()}
                                disabled={deleting}
                            >
                                {deleting ? "Deleting..." : "Delete Holiday"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {/* Holiday Table */}

            <div className="rounded-md border">
                <Table>
                    <TableHeader className="bg-muted">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                    <TableHead
                                        key={header.id}
                                        className={
                                            header.column.id === "actions"
                                                ? "sticky right-0 z-10 bg-muted text-right"
                                                : ""
                                        }
                                    >
                                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                            <Button
                                                variant="ghost"
                                                className="-ml-3 h-8 cursor-pointer"
                                                onClick={header.column.getToggleSortingHandler()}
                                            >
                                                {flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext(),
                                                )}
                                                <ArrowUpDown className="ml-2 h-4 w-4" />
                                            </Button>
                                        ) : (
                                            flexRender(
                                                header.column.columnDef.header,
                                                header.getContext(),
                                            )
                                        )}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>

                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell
                                    colSpan={table.getVisibleLeafColumns().length}
                                    className="h-24 text-center text-muted-foreground"
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <RefreshCw className="h-4 w-4 animate-spin" />
                                        Loading holidays...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : isSuperAdmin && !selectedCompanyId ? (
                            <TableRow>
                                <TableCell
                                    colSpan={table.getVisibleLeafColumns().length}
                                    className="h-24 text-center text-muted-foreground"
                                >
                                    Select a company to view its holidays.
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
                                                    ? "sticky right-0 bg-card text-right"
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
                                    colSpan={table.getVisibleLeafColumns().length}
                                    className="h-24 text-center text-muted-foreground"
                                >
                                    <CalendarDays className="mx-auto mb-2 h-5 w-5" />
                                    No holidays found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Pagination */}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Rows per page</span>

                    <Select
                        value={String(pagination.pageSize)}
                        onValueChange={(value) => table.setPageSize(Number(value))}
                    >
                        <SelectTrigger className="h-8 w-[75px]">
                            <SelectValue />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            <SelectItem value="10">10</SelectItem>
                            <SelectItem value="20">20</SelectItem>
                            <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                    </Select>

                    <span>
                        Showing{" "}
                        {holidays.length === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1}{" "}
                        to{" "}
                        {Math.min(
                            (pagination.pageIndex + 1) * pagination.pageSize,
                            holidays.length,
                        )}{" "}
                        of {holidays.length}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        className="cursor-pointer"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                    >
                        Previous
                    </Button>

                    <span className="text-sm text-muted-foreground">
                        Page {pagination.pageIndex + 1} of {Math.max(table.getPageCount(), 1)}
                    </span>

                    <Button
                        variant="outline"
                        size="sm"
                        className="cursor-pointer"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                    >
                        Next
                    </Button>
                </div>
            </div>

            {/* Add / Edit Holiday Dialog */}

            {(canCreateHoliday || canEditHoliday) && (
                <Dialog open={open} onOpenChange={handleOpenChange}>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>
                                {editHoliday ? "Edit Holiday" : "Add Holiday"}
                            </DialogTitle>

                            <DialogDescription>
                                Enter the holiday name and its start and end dates.
                            </DialogDescription>
                        </DialogHeader>

                        <form onSubmit={handleSubmit(onSubmit)} noValidate>
                            <div className="space-y-4 py-3">
                                <div className="space-y-2">
                                    <Label htmlFor="holiday-name">Holiday Name</Label>

                                    <Input
                                        id="holiday-name"
                                        placeholder="Enter holiday name"
                                        aria-invalid={Boolean(errors.name)}
                                        {...register("name")}
                                    />

                                    {errors.name?.message && (
                                        <p className="text-sm text-destructive">
                                            {errors.name.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="holiday-start-date">Start Date</Label>

                                    <Input
                                        id="holiday-start-date"
                                        type="date"
                                        aria-invalid={Boolean(errors.startDate)}
                                        {...startDateField}
                                        onChange={(event) => {
                                            setValue("startDate", event.target.value, {
                                                shouldDirty: true,
                                                shouldValidate: true,
                                            });

                                            void trigger(["startDate", "endDate"]);
                                        }}
                                    />

                                    {errors.startDate?.message && (
                                        <p className="text-sm text-destructive">
                                            {errors.startDate.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="holiday-end-date">End Date</Label>

                                    <Input
                                        id="holiday-end-date"
                                        type="date"
                                        aria-invalid={Boolean(errors.endDate)}
                                        {...endDateField}
                                        onChange={(event) => {
                                            setValue("endDate", event.target.value, {
                                                shouldDirty: true,
                                                shouldValidate: true,
                                            });

                                            void trigger(["startDate", "endDate"]);
                                        }}
                                    />

                                    {errors.endDate?.message && (
                                        <p className="text-sm text-destructive">
                                            {errors.endDate.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <DialogFooter className="gap-2 sm:gap-2">
                                <Button
                                    className="cursor-pointer"
                                    type="button"
                                    variant="add"
                                    onClick={() => handleOpenChange(false)}
                                    disabled={saving}
                                >
                                    Cancel
                                </Button>

                                <Button
                                    className="cursor-pointer"
                                    type="submit"
                                    variant="add"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : editHoliday
                                          ? "Update Holiday"
                                          : "Create Holiday"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
