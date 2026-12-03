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
    Table,
    TableHeader,
    TableBody,
    TableHead,
    TableRow,
    TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import { PlusIcon, X, ChevronsUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

import type { LeaveRequest, LeaveType } from "@/types/leave.types";
import {
    getMyLeaveRequests,
    createLeaveRequest,
    cancelLeaveRequest,
} from "@/services/leaveRequest.service";
import { getLeaveTypes } from "@/services/leaveType.service";
import { useAuthStore } from "@/store/auth.store";

import {
    canViewModule,
    canCreateInModule,
    canDeleteInModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";

import { createLeaveRequestSchema } from "@/validation/leaveRequest.validation";
import { CompanySelector } from "@/pages/common/CompanySelector";
import UserAvatar from "./common/UserAvatar";

const MODULE_NAME = "leave_request";

const initialForm = {
    leaveTypeId: "",
    startDate: "",
    endDate: "",
    reason: "",
};

const PAGE_SIZE_OPTIONS = [10, 25, 50];

const getErrorMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback;

const getStatusColor = (status: string) => {
    switch (status) {
        case "Approved":
            return "bg-green-100 text-green-700";
        case "Rejected":
            return "bg-red-100 text-red-700";
        default:
            return "bg-yellow-100 text-yellow-700";
    }
};

const formatDate = (date: string | Date) => new Date(date).toLocaleDateString("en-IN");

const LeaveRequestPage = () => {
    const { user } = useAuthStore();

    const isSuperAdmin = isSuperAdminRole(user);

    // Module permissions
    const canViewLeaveRequest = canViewModule(user, MODULE_NAME);
    const canCreateLeaveRequest = canCreateInModule(user, MODULE_NAME);
    const canCancelLeaveRequest = canDeleteInModule(user, MODULE_NAME);

    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");

    const [leaves, setLeaves] = React.useState<LeaveRequest[]>([]);
    const [leaveTypes, setLeaveTypes] = React.useState<LeaveType[]>([]);

    const [open, setOpen] = React.useState(false);
    const [loading, setLoading] = React.useState(false);
    const [submitting, setSubmitting] = React.useState(false);
    const [cancellingId, setCancellingId] = React.useState<string | null>(null);

    const [form, setForm] = React.useState(initialForm);
    const [errors, setErrors] = React.useState<Record<string, string>>({});

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pageSize, setPageSize] = React.useState(10);

    // Load leave requests
    const loadLeaves = React.useCallback(async () => {
        if (!canViewLeaveRequest) {
            setLeaves([]);
            setLoading(false);
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            setLeaves([]);
            setLoading(false);
            return;
        }

        try {
            setLoading(true);

            const response = await getMyLeaveRequests(isSuperAdmin ? selectedCompanyId : undefined);

            setLeaves(response.data.data ?? []);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load leaves"));
            setLeaves([]);
        } finally {
            setLoading(false);
        }
    }, [canViewLeaveRequest, isSuperAdmin, selectedCompanyId]);

    // Load active leave types
    const loadLeaveTypes = React.useCallback(async () => {
        if (!canCreateLeaveRequest) {
            setLeaveTypes([]);
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            setLeaveTypes([]);
            return;
        }

        try {
            const response = await getLeaveTypes(isSuperAdmin ? selectedCompanyId : undefined);

            setLeaveTypes(
                ((response.data.data ?? []) as LeaveType[]).filter(
                    (leaveType) => leaveType.isActive,
                ),
            );
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load leave types"));
            setLeaveTypes([]);
        }
    }, [canCreateLeaveRequest, isSuperAdmin, selectedCompanyId]);

    React.useEffect(() => {
        void loadLeaves();
        void loadLeaveTypes();
    }, [loadLeaves, loadLeaveTypes]);

    // Company selection
    const handleCompanyChange = (companyId: string | null) => {
        setSelectedCompanyId(companyId ?? "");
        setLeaves([]);
        setLeaveTypes([]);
        setOpen(false);
        setForm(initialForm);
        setErrors({});
    };

    // Form validation
    const handleChange = (field: keyof typeof form, value: string) => {
        const updatedForm = { ...form, [field]: value };

        setForm(updatedForm);

        const result = createLeaveRequestSchema.safeParse(updatedForm);
        const nextErrors = { ...errors };

        delete nextErrors[field];

        if (!result.success) {
            const fieldError = result.error.issues.find((issue) => issue.path[0] === field);

            if (fieldError) {
                nextErrors[field] = fieldError.message;
            }
        }

        setErrors(nextErrors);
    };

    // Submit leave request
    const handleSubmit = async () => {
        if (!canCreateLeaveRequest) {
            toast.error("You don't have permission to apply for leave");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first.");
            return;
        }

        const result = createLeaveRequestSchema.safeParse(form);

        if (!result.success) {
            const fieldErrors: Record<string, string> = {};

            result.error.issues.forEach((issue) => {
                const field = issue.path[0];

                if (typeof field === "string" && !fieldErrors[field]) {
                    fieldErrors[field] = issue.message;
                }
            });

            setErrors(fieldErrors);
            return;
        }

        try {
            setSubmitting(true);

            await createLeaveRequest(form, isSuperAdmin ? selectedCompanyId : undefined);

            toast.success("Leave request submitted successfully!");

            setOpen(false);
            setForm(initialForm);
            setErrors({});

            await loadLeaves();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to submit leave request"));
        } finally {
            setSubmitting(false);
        }
    };

    // Cancel leave request
    const handleCancel = React.useCallback(
        async (id: string) => {
            if (!canCancelLeaveRequest) {
                toast.error("You don't have permission to cancel leave requests");
                return;
            }

            try {
                setCancellingId(id);

                await cancelLeaveRequest(id, isSuperAdmin ? selectedCompanyId : undefined);

                toast.success("Leave request cancelled");
                await loadLeaves();
            } catch (error: unknown) {
                toast.error(getErrorMessage(error, "Failed to cancel leave request"));
            } finally {
                setCancellingId(null);
            }
        },
        [canCancelLeaveRequest, isSuperAdmin, selectedCompanyId, loadLeaves],
    );

    // TanStack Table columns
    const columns = React.useMemo<ColumnDef<LeaveRequest>[]>(
        () => [
            {
                id: "serial",
                header: "#",
                enableSorting: false,
                cell: ({ row, table }) => {
                    const pagination = table.getState().pagination;

                    return pagination.pageIndex * pagination.pageSize + row.index + 1;
                },
            },
            {
                id: "employee",
                accessorFn: (leave) => leave.user?.name ?? "N/A",
                header: "Employee",
                cell: ({ row }) => (
                    <div className="flex items-center gap-2">
                        {row.original.user && <UserAvatar user={row.original.user} size="sm" />}
                        <span className="font-medium">{row.original.user?.name ?? "N/A"}</span>
                    </div>
                ),
            },
            {
                id: "leaveType",
                accessorFn: (leave) => leave.leaveType?.name ?? "",
                header: "Leave Type",
                cell: ({ row }) => row.original.leaveType?.name ?? "—",
            },
            {
                id: "startDate",
                accessorFn: (leave) => new Date(leave.startDate).getTime(),
                header: "Start Date",
                cell: ({ row }) => formatDate(row.original.startDate),
            },
            {
                id: "endDate",
                accessorFn: (leave) => new Date(leave.endDate).getTime(),
                header: "End Date",
                cell: ({ row }) => formatDate(row.original.endDate),
            },
            {
                accessorKey: "totalDays",
                header: "Days",
                cell: ({ row }) => row.original.totalDays,
            },
            {
                accessorKey: "reason",
                header: "Reason",
                cell: ({ row }) => row.original.reason ?? "—",
            },
            {
                accessorKey: "status",
                header: "Status",
                cell: ({ row }) => (
                    <div>
                        <Badge className={getStatusColor(row.original.status)}>
                            {row.original.status}
                        </Badge>

                        {row.original.status === "Rejected" && row.original.rejectReason && (
                            <p className="mt-1 text-xs text-red-500">{row.original.rejectReason}</p>
                        )}
                    </div>
                ),
            },
            ...(canCancelLeaveRequest
                ? [
                      {
                          id: "actions",
                          header: "Actions",
                          enableSorting: false,
                          cell: ({ row }) => {
                              const leave = row.original;

                              return leave.status === "Pending" ? (
                                  <Button
                                      className="cursor-pointer"
                                      variant="destructive"
                                      size="sm"
                                      disabled={cancellingId === leave.id}
                                      onClick={() => void handleCancel(leave.id)}
                                  >
                                      <X className="h-4 w-4" />
                                      {cancellingId === leave.id ? "Cancelling..." : "Cancel"}
                                  </Button>
                              ) : null;
                          },
                      } satisfies ColumnDef<LeaveRequest>,
                  ]
                : []),
        ],
        [canCancelLeaveRequest, cancellingId, handleCancel],
    );

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: leaves,
        columns,
        state: {
            sorting,
            pagination: {
                pageIndex: 0,
                pageSize,
            },
        },
        onSortingChange: setSorting,
        onPaginationChange: (updater) => {
            const current = {
                pageIndex: table.getState().pagination.pageIndex,
                pageSize,
            };

            const next = typeof updater === "function" ? updater(current) : updater;

            setPageSize(next.pageSize);
        },
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
    });

    // Hide complete page when user has no view permission
    if (!canViewLeaveRequest) return null;

    return (
        <div className="flex flex-col gap-4">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                {isSuperAdmin && (
                    <div className="w-full max-w-60">
                        <CompanySelector
                            selectedCompanyId={selectedCompanyId}
                            onCompanyChange={handleCompanyChange}
                        />
                    </div>
                )}

                {canCreateLeaveRequest && (
                    <Button
                        size="sm"
                        variant="add"
                        onClick={() => {
                            setForm(initialForm);
                            setErrors({});
                            setOpen(true);
                        }}
                        disabled={isSuperAdmin && !selectedCompanyId}
                    >
                        <PlusIcon className="mr-2 h-4 w-4" />
                        Apply Leave
                    </Button>
                )}
            </div>

            {isSuperAdmin && !selectedCompanyId && (
                <p className="text-sm text-muted-foreground">
                    Select a company to view and manage leave requests.
                </p>
            )}

            {/* Apply Leave Dialog */}
            <Dialog
                open={open}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) {
                        setOpen(false);
                        setForm(initialForm);
                        setErrors({});
                    } else if (canCreateLeaveRequest) {
                        setOpen(true);
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Apply for Leave</DialogTitle>
                        <DialogDescription>
                            Fill out the form below to apply for leave.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex flex-col gap-3">
                        <div>
                            <Label>Leave Type *</Label>

                            <Select
                                value={form.leaveTypeId}
                                onValueChange={(value) => handleChange("leaveTypeId", value)}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select Leave Type" />
                                </SelectTrigger>

                                <SelectContent position="popper">
                                    {leaveTypes.map((leaveType) => (
                                        <SelectItem key={leaveType.id} value={leaveType.id}>
                                            {leaveType.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {errors.leaveTypeId && (
                                <p className="mt-1 text-sm text-red-500">{errors.leaveTypeId}</p>
                            )}
                        </div>

                        <div className="flex gap-2">
                            <div className="flex-1">
                                <Label>Start Date *</Label>

                                <Input
                                    type="date"
                                    value={form.startDate}
                                    onChange={(event) =>
                                        handleChange("startDate", event.target.value)
                                    }
                                />

                                {errors.startDate && (
                                    <p className="mt-1 text-sm text-red-500">{errors.startDate}</p>
                                )}
                            </div>

                            <div className="flex-1">
                                <Label>End Date *</Label>

                                <Input
                                    type="date"
                                    value={form.endDate}
                                    onChange={(event) =>
                                        handleChange("endDate", event.target.value)
                                    }
                                />

                                {errors.endDate && (
                                    <p className="mt-1 text-sm text-red-500">{errors.endDate}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <Label>Reason</Label>

                            <Input
                                value={form.reason}
                                onChange={(event) => handleChange("reason", event.target.value)}
                                placeholder="Optional"
                            />

                            {errors.reason && (
                                <p className="mt-1 text-sm text-red-500">{errors.reason}</p>
                            )}
                        </div>

                        <Button variant="add" disabled={submitting} onClick={handleSubmit}>
                            {submitting ? "Submitting..." : "Submit Request"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Leave Requests Table */}
            <div className="w-full overflow-x-auto rounded border bg-card">
                <Table className="table-auto">
                    <TableHeader className="bg-muted">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id}>
                                        {header.isPlaceholder ? null : (
                                            <div
                                                className={`flex items-center gap-1 ${
                                                    header.column.getCanSort()
                                                        ? "cursor-pointer select-none"
                                                        : ""
                                                }`}
                                                onClick={header.column.getToggleSortingHandler()}
                                            >
                                                {flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext(),
                                                )}

                                                {header.column.getCanSort() && (
                                                    <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                                                )}
                                            </div>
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
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    Loading leave requests...
                                </TableCell>
                            </TableRow>
                        ) : table.getRowModel().rows.length > 0 ? (
                            table.getRowModel().rows.map((row) => (
                                <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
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
                                    {isSuperAdmin && !selectedCompanyId
                                        ? "Select a company first"
                                        : "No leave requests found"}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Pagination */}
            {!loading && leaves.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Rows per page</span>

                        <Select
                            value={String(pageSize)}
                            onValueChange={(value) => {
                                setPageSize(Number(value));
                                table.setPageIndex(0);
                            }}
                        >
                            <SelectTrigger className="h-8 w-[75px]">
                                <SelectValue />
                            </SelectTrigger>

                            <SelectContent>
                                {PAGE_SIZE_OPTIONS.map((size) => (
                                    <SelectItem key={size} value={String(size)}>
                                        {size}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">
                            Page {table.getState().pagination.pageIndex + 1} of{" "}
                            {Math.max(table.getPageCount(), 1)}
                        </span>

                        <div className="flex items-center gap-1">
                            <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => table.previousPage()}
                                disabled={!table.getCanPreviousPage()}
                                aria-label="Previous page"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </Button>

                            <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => table.nextPage()}
                                disabled={!table.getCanNextPage()}
                                aria-label="Next page"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LeaveRequestPage;
