import React from "react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";
import {
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    Loader2,
    MoreVertical,
    PlusIcon,
} from "lucide-react";
import { toast } from "sonner";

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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

import type { LeaveType } from "@/types/leave.types";
import {
    getLeaveTypes,
    createLeaveType,
    updateLeaveType,
    deleteLeaveType,
} from "@/services/leaveType.service";
import { useAuthStore } from "@/store/auth.store";
import {
    canViewModule,
    canCreateInModule,
    canEditInModule,
    canDeleteInModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";
import { CompanySelector } from "@/pages/common/CompanySelector";
import { createLeaveTypeSchema, updateLeaveTypeSchema } from "@/validation/leavepolicy.validation";

const MODULE_NAME = "leave_policy";

const initialForm = {
    name: "",
    description: "",
    daysPerYear: 0,
    isPaid: false,
};

const LeavePolicy = () => {
    const { user } = useAuthStore();

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewLeavePolicy = canViewModule(user, MODULE_NAME);
    const canCreateLeavePolicy = canCreateInModule(user, MODULE_NAME);
    const canEditLeavePolicy = canEditInModule(user, MODULE_NAME);
    const canDeleteLeavePolicy = canDeleteInModule(user, MODULE_NAME);

    const hasActions = canEditLeavePolicy || canDeleteLeavePolicy;

    const [leaveTypes, setLeaveTypes] = React.useState<LeaveType[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = React.useState<string | null>(null);

    const [loading, setLoading] = React.useState(false);
    const [saving, setSaving] = React.useState(false);
    const [deactivating, setDeactivating] = React.useState(false);

    const [open, setOpen] = React.useState(false);
    const [editType, setEditType] = React.useState<LeaveType | null>(null);

    const [form, setForm] = React.useState(initialForm);
    const [errors, setErrors] = React.useState<Record<string, string>>({});

    const [deactivateDialogOpen, setDeactivateDialogOpen] = React.useState(false);
    const [selectedLeaveType, setSelectedLeaveType] = React.useState<LeaveType | null>(null);

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pagination, setPagination] = React.useState({
        pageIndex: 0,
        pageSize: 10,
    });

    const loadLeaveTypes = React.useCallback(async () => {
        if (!canViewLeavePolicy || (isSuperAdmin && !selectedCompanyId)) {
            setLeaveTypes([]);
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const res = await getLeaveTypes(isSuperAdmin ? selectedCompanyId : undefined);

            setLeaveTypes(res.data.data ?? []);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Failed to load leave types";

            toast.error(message);
            setLeaveTypes([]);
        } finally {
            setLoading(false);
        }
    }, [canViewLeavePolicy, isSuperAdmin, selectedCompanyId]);

    React.useEffect(() => {
        void loadLeaveTypes();
    }, [loadLeaveTypes]);

    const handleClose = () => {
        setOpen(false);
        setEditType(null);
        setErrors({});
        setForm(initialForm);
    };

    const handleCompanyChange = (companyId: string | null) => {
        setSelectedCompanyId(companyId);
        setLeaveTypes([]);
        setPagination((previous) => ({ ...previous, pageIndex: 0 }));
        handleClose();
    };

    const handleChange = (field: keyof typeof form, value: string | number | boolean) => {
        const updatedForm = { ...form, [field]: value };
        setForm(updatedForm);

        const schema = editType ? updateLeaveTypeSchema : createLeaveTypeSchema;
        const result = schema.safeParse(updatedForm);

        if (result.success) {
            setErrors({});
            return;
        }

        const fieldError = result.error.issues.find((issue) => issue.path[0] === field);

        setErrors((previous) => ({
            ...previous,
            [field]: fieldError?.message ?? "",
        }));
    };

    const handleSubmit = async () => {
        if (editType && !canEditLeavePolicy) {
            toast.error("You don't have permission to edit leave types");
            return;
        }

        if (!editType && !canCreateLeavePolicy) {
            toast.error("You don't have permission to create leave types");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first");
            return;
        }

        const schema = editType ? updateLeaveTypeSchema : createLeaveTypeSchema;
        const result = schema.safeParse(form);

        if (!result.success) {
            const fieldErrors: Record<string, string> = {};

            result.error.issues.forEach((issue) => {
                const field = issue.path[0];

                if (typeof field === "string") {
                    fieldErrors[field] = issue.message;
                }
            });

            setErrors(fieldErrors);
            return;
        }

        setErrors({});
        setSaving(true);

        try {
            if (editType) {
                await updateLeaveType(
                    editType.id,
                    form,
                    isSuperAdmin ? selectedCompanyId : undefined,
                );

                toast.success("Leave type updated successfully");
            } else {
                await createLeaveType(form, isSuperAdmin ? selectedCompanyId : undefined);

                toast.success("Leave type created successfully");
            }

            handleClose();
            await loadLeaveTypes();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to save leave type");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = React.useCallback(async () => {
        if (!canDeleteLeavePolicy) {
            toast.error("You don't have permission to deactivate leave types");
            return;
        }

        if (!selectedLeaveType) return;

        setDeactivating(true);

        try {
            await deleteLeaveType(
                selectedLeaveType.id,
                isSuperAdmin ? selectedCompanyId : undefined,
            );

            toast.success("Leave type deactivated successfully");
            setDeactivateDialogOpen(false);
            setSelectedLeaveType(null);

            await loadLeaveTypes();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to deactivate leave type");
        } finally {
            setDeactivating(false);
        }
    }, [canDeleteLeavePolicy, isSuperAdmin, loadLeaveTypes, selectedCompanyId, selectedLeaveType]);

    const handleActivate = React.useCallback(
        async (id: string) => {
            if (!canEditLeavePolicy) {
                toast.error("You don't have permission to edit leave types");
                return;
            }

            try {
                await updateLeaveType(
                    id,
                    { isActive: true },
                    isSuperAdmin ? selectedCompanyId : undefined,
                );

                toast.success("Leave type activated successfully");
                await loadLeaveTypes();
            } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : "Failed to activate leave type");
            }
        },
        [canEditLeavePolicy, isSuperAdmin, loadLeaveTypes, selectedCompanyId],
    );

    const handleEdit = React.useCallback(
        (leaveType: LeaveType) => {
            if (!canEditLeavePolicy) return;

            setEditType(leaveType);
            setForm({
                name: leaveType.name,
                description: leaveType.description ?? "",
                daysPerYear: leaveType.daysPerYear,
                isPaid: leaveType.isPaid,
            });

            setErrors({});
            setOpen(true);
        },
        [canEditLeavePolicy],
    );

    const handleAdd = () => {
        if (!canCreateLeavePolicy) return;

        setEditType(null);
        setForm(initialForm);
        setErrors({});
        setOpen(true);
    };

    const columns = React.useMemo<ColumnDef<LeaveType>[]>(
        () => [
            {
                id: "serial",
                header: "#",
                enableSorting: false,
                cell: ({ row, table }) =>
                    table.getState().pagination.pageIndex * table.getState().pagination.pageSize +
                    row.index +
                    1,
            },
            {
                accessorKey: "name",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Name
                        <ChevronsUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => row.original.name,
            },
            {
                accessorKey: "description",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Description
                        <ChevronsUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => row.original.description || "—",
            },
            {
                accessorKey: "daysPerYear",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Days/Year
                        <ChevronsUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
            },
            {
                accessorKey: "isActive",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Status
                        <ChevronsUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => (
                    <Badge
                        className={
                            row.original.isActive
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                        }
                    >
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
            ...(hasActions
                ? [
                      {
                          id: "actions",
                          header: () => <div className="text-right">Actions</div>,
                          enableSorting: false,
                          cell: ({ row }) => {
                              const leaveType = row.original;

                              return (
                                  <div className="flex justify-end">
                                      <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                              <Button variant="ghost" size="icon">
                                                  <MoreVertical className="h-4 w-4" />
                                              </Button>
                                          </DropdownMenuTrigger>

                                          <DropdownMenuContent align="end">
                                              {canEditLeavePolicy && (
                                                  <DropdownMenuItem
                                                      onClick={() => handleEdit(leaveType)}
                                                  >
                                                      Edit
                                                  </DropdownMenuItem>
                                              )}

                                              {leaveType.isActive
                                                  ? canDeleteLeavePolicy && (
                                                        <DropdownMenuItem
                                                            variant="destructive"
                                                            onClick={() => {
                                                                setSelectedLeaveType(leaveType);
                                                                setDeactivateDialogOpen(true);
                                                            }}
                                                        >
                                                            Deactivate
                                                        </DropdownMenuItem>
                                                    )
                                                  : canEditLeavePolicy && (
                                                        <DropdownMenuItem
                                                            className="text-[var(--theme-primary)]"
                                                            onClick={() =>
                                                                void handleActivate(leaveType.id)
                                                            }
                                                        >
                                                            Activate
                                                        </DropdownMenuItem>
                                                    )}
                                          </DropdownMenuContent>
                                      </DropdownMenu>
                                  </div>
                              );
                          },
                      } satisfies ColumnDef<LeaveType>,
                  ]
                : []),
        ],
        [canDeleteLeavePolicy, canEditLeavePolicy, handleActivate, handleEdit, hasActions],
    );

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: leaveTypes,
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

    if (!canViewLeavePolicy) return null;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                {isSuperAdmin && (
                    <CompanySelector
                        selectedCompanyId={selectedCompanyId}
                        onCompanyChange={handleCompanyChange}
                    />
                )}

                {canCreateLeavePolicy && (
                    <Button
                        size="sm"
                        className="cursor-pointer"
                        variant="add"
                        disabled={isSuperAdmin && !selectedCompanyId}
                        onClick={handleAdd}
                    >
                        <PlusIcon className="mr-2 h-4 w-4" />
                        Add Leave Type
                    </Button>
                )}
            </div>

            <Dialog
                open={open}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) {
                        handleClose();
                    } else {
                        setOpen(true);
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editType ? "Edit Leave Type" : "Add Leave Type"}</DialogTitle>
                    </DialogHeader>

                    <div className="flex flex-col gap-3">
                        {isSuperAdmin && selectedCompanyId && (
                            <p className="text-sm text-muted-foreground">
                                This leave type will belong to the selected company.
                            </p>
                        )}

                        <div>
                            <Label>Name *</Label>
                            <Input
                                placeholder="e.g. Sick Leave"
                                value={form.name}
                                onChange={(e) => handleChange("name", e.target.value)}
                            />
                            {errors.name && (
                                <p className="mt-1 text-sm text-red-500">{errors.name}</p>
                            )}
                        </div>

                        <div>
                            <Label>Description</Label>
                            <Input
                                value={form.description}
                                onChange={(e) => handleChange("description", e.target.value)}
                            />
                            {errors.description && (
                                <p className="mt-1 text-sm text-red-500">{errors.description}</p>
                            )}
                        </div>

                        <div>
                            <Label>Days Per Year</Label>
                            <Input
                                type="number"
                                min={0}
                                value={form.daysPerYear}
                                onChange={(e) =>
                                    handleChange("daysPerYear", Number(e.target.value))
                                }
                            />
                            {errors.daysPerYear && (
                                <p className="mt-1 text-sm text-red-500">{errors.daysPerYear}</p>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                id="isPaid"
                                type="checkbox"
                                checked={form.isPaid}
                                onChange={(e) => handleChange("isPaid", e.target.checked)}
                                className="h-4 w-4 cursor-pointer"
                            />
                            <Label htmlFor="isPaid">Paid Leave</Label>
                        </div>

                        <Button
                            variant="add"
                            className="cursor-pointer"
                            disabled={saving}
                            onClick={handleSubmit}
                        >
                            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {editType ? "Update" : "Create"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            <AlertDialog
                open={deactivateDialogOpen}
                onOpenChange={(nextOpen) => {
                    if (!deactivating) {
                        setDeactivateDialogOpen(nextOpen);

                        if (!nextOpen) {
                            setSelectedLeaveType(null);
                        }
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Deactivate Leave Type?</AlertDialogTitle>

                        <AlertDialogDescription>
                            Are you sure you want to deactivate{" "}
                            <span className="font-medium text-foreground">
                                {selectedLeaveType?.name}
                            </span>
                            ? It will no longer be available for new leave requests.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deactivating}>Cancel</AlertDialogCancel>

                        <AlertDialogAction
                            disabled={deactivating}
                            onClick={(event) => {
                                event.preventDefault();
                                void handleDelete();
                            }}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deactivating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Deactivate
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <div className="w-full overflow-hidden rounded border bg-card">
                <div className="h-full overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-muted">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead
                                            key={header.id}
                                            className={
                                                header.column.id === "actions"
                                                    ? "sticky right-0 bg-muted text-right"
                                                    : undefined
                                            }
                                        >
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                      header.column.columnDef.header,
                                                      header.getContext(),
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
                                        colSpan={columns.length}
                                        className="h-32 text-center"
                                    >
                                        <div className="flex items-center justify-center gap-2 text-muted-foreground">
                                            <Loader2 className="h-5 w-5 animate-spin" />
                                            Loading leave types...
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : table.getRowModel().rows.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="h-32 text-center text-muted-foreground"
                                    >
                                        {isSuperAdmin && !selectedCompanyId
                                            ? "Select a company first"
                                            : "No leave types found"}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                table.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id}>
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                className={
                                                    cell.column.id === "actions"
                                                        ? "sticky right-0 bg-card"
                                                        : undefined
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
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Rows per page</span>
                    <select
                        className="h-8 rounded-md border bg-background px-2 text-sm"
                        value={pagination.pageSize}
                        onChange={(e) =>
                            setPagination({
                                pageIndex: 0,
                                pageSize: Number(e.target.value),
                            })
                        }
                    >
                        {[10, 25, 50].map((size) => (
                            <option key={size} value={size}>
                                {size}
                            </option>
                        ))}
                    </select>
                    <span>
                        {leaveTypes.length === 0
                            ? "0 of 0"
                            : `${pagination.pageIndex * pagination.pageSize + 1}-${Math.min(
                                  (pagination.pageIndex + 1) * pagination.pageSize,
                                  leaveTypes.length,
                              )} of ${leaveTypes.length}`}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!table.getCanPreviousPage()}
                        onClick={() => table.previousPage()}
                    >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                    </Button>

                    <span className="text-sm text-muted-foreground">
                        Page {table.getState().pagination.pageIndex + 1} of{" "}
                        {Math.max(table.getPageCount(), 1)}
                    </span>

                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!table.getCanNextPage()}
                        onClick={() => table.nextPage()}
                    >
                        Next
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default LeavePolicy;
