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
    DialogHeader,
    DialogTitle,
    DialogDescription,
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
import {
    Check,
    MoreVertical,
    X,
    AlertTriangle,
    Loader2,
    ChevronsUpDown,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import type { LeaveRequest } from "@/types/leave.types";
import {
    getAllLeaveRequests,
    approveRejectLeave,
    revokeLeave,
} from "@/services/leaveRequest.service";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/store/auth.store";
import {
    canDeleteInModule,
    canEditInModule,
    canViewModule,
    getUserName,
    isEmployeeRole,
    isSuperAdminRole,
} from "@/utilis/roleUtils";
import { CompanySelector } from "@/pages/common/CompanySelector";
import UserAvatar from "./common/UserAvatar";

const MODULE_NAME = "leave_approval";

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

const LeaveApproval = () => {
    const { user } = useAuthStore();

    const isEmployee = isEmployeeRole(user);
    const isSuperAdmin = isSuperAdminRole(user);

    const canViewLeaveApproval = canViewModule(user, MODULE_NAME);
    const canEditLeaveApproval = canEditInModule(user, MODULE_NAME);
    const canDeleteLeaveApproval = canDeleteInModule(user, MODULE_NAME);

    const hasActions = !isEmployee && (canEditLeaveApproval || canDeleteLeaveApproval);

    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [leaves, setLeaves] = React.useState<LeaveRequest[]>([]);
    const [statusFilter, setStatusFilter] = React.useState("Pending");
    const [loading, setLoading] = React.useState(false);

    const [rejectOpen, setRejectOpen] = React.useState(false);
    const [selectedLeave, setSelectedLeave] = React.useState<LeaveRequest | null>(null);
    const [rejectReason, setRejectReason] = React.useState("");

    const [revokeOpen, setRevokeOpen] = React.useState(false);
    const [leaveToRevoke, setLeaveToRevoke] = React.useState<LeaveRequest | null>(null);

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pagination, setPagination] = React.useState({
        pageIndex: 0,
        pageSize: 10,
    });

    const loadLeaves = React.useCallback(async () => {
        if (!canViewLeaveApproval) {
            setLeaves([]);
            setLoading(false);
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            setLeaves([]);
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const res = await getAllLeaveRequests(
                statusFilter === "all" ? undefined : statusFilter,
                isSuperAdmin ? selectedCompanyId : undefined,
            );

            setLeaves(res.data.data ?? []);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to load leave requests");
            setLeaves([]);
        } finally {
            setLoading(false);
        }
    }, [canViewLeaveApproval, statusFilter, isSuperAdmin, selectedCompanyId]);

    React.useEffect(() => {
        void loadLeaves();
    }, [loadLeaves]);

    React.useEffect(() => {
        setPagination((previous) => ({
            ...previous,
            pageIndex: 0,
        }));
    }, [statusFilter, selectedCompanyId]);

    const handleApprove = React.useCallback(
        async (id: string) => {
            if (!canEditLeaveApproval) return;

            try {
                await approveRejectLeave(
                    id,
                    "Approved",
                    undefined,
                    isSuperAdmin ? selectedCompanyId : undefined,
                );

                toast.success("Leave approved!");
                await loadLeaves();
            } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : "Failed to approve leave");
            }
        },
        [canEditLeaveApproval, isSuperAdmin, selectedCompanyId, loadLeaves],
    );

    const handleReject = React.useCallback(async () => {
        if (!selectedLeave || !canEditLeaveApproval) return;

        try {
            await approveRejectLeave(
                selectedLeave.id,
                "Rejected",
                rejectReason,
                isSuperAdmin ? selectedCompanyId : undefined,
            );

            toast.success("Leave rejected");
            setRejectOpen(false);
            setSelectedLeave(null);
            setRejectReason("");
            await loadLeaves();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to reject leave");
        }
    }, [
        selectedLeave,
        canEditLeaveApproval,
        rejectReason,
        isSuperAdmin,
        selectedCompanyId,
        loadLeaves,
    ]);

    const openRevokeDialog = React.useCallback(
        (leave: LeaveRequest) => {
            if (!canDeleteLeaveApproval) return;

            setLeaveToRevoke(leave);
            setRevokeOpen(true);
        },
        [canDeleteLeaveApproval],
    );

    const handleRevoke = React.useCallback(async () => {
        if (!leaveToRevoke || !canDeleteLeaveApproval) return;

        try {
            await revokeLeave(leaveToRevoke.id, isSuperAdmin ? selectedCompanyId : undefined);

            toast.success("Leave revoked successfully");
            setRevokeOpen(false);
            setLeaveToRevoke(null);
            await loadLeaves();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to revoke leave");
        }
    }, [leaveToRevoke, canDeleteLeaveApproval, isSuperAdmin, selectedCompanyId, loadLeaves]);

    const columns = React.useMemo<ColumnDef<LeaveRequest>[]>(() => {
        const sortableHeader =
            (label: string) =>
            ({ column }: { column: import("@tanstack/react-table").Column<LeaveRequest> }) => (
                <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-3 h-8 px-2"
                    onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                >
                    {label}
                    <ChevronsUpDown className="ml-2 h-4 w-4" />
                </Button>
            );

        const result: ColumnDef<LeaveRequest>[] = [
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
                id: "employee",
                accessorFn: (leave) => getUserName(leave.user),
                header: sortableHeader("Employee"),
                cell: ({ row }) => {
                    const leave = row.original;

                    return (
                        <div className="flex items-center gap-2">
                            {leave.user && <UserAvatar user={leave.user} size="sm" />}
                            <div>
                                <p className="font-medium">{getUserName(leave.user)}</p>
                                <p className="text-xs text-muted-foreground">
                                    {leave.user?.employeeCode ?? "—"}
                                </p>
                            </div>
                        </div>
                    );
                },
            },
            {
                id: "leaveType",
                accessorFn: (leave) => leave.leaveType?.name ?? "",
                header: sortableHeader("Leave Type"),
                cell: ({ row }) => row.original.leaveType?.name ?? "—",
            },
            {
                id: "startDate",
                accessorFn: (leave) => new Date(leave.startDate).getTime(),
                header: sortableHeader("Start Date"),
                cell: ({ row }) => formatDate(row.original.startDate),
            },
            {
                id: "endDate",
                accessorFn: (leave) => new Date(leave.endDate).getTime(),
                header: sortableHeader("End Date"),
                cell: ({ row }) => formatDate(row.original.endDate),
            },
            {
                id: "days",
                accessorFn: (leave) => leave.totalDays,
                header: sortableHeader("Days"),
                cell: ({ row }) => row.original.totalDays,
            },
            {
                id: "reason",
                accessorFn: (leave) => leave.reason ?? "",
                header: sortableHeader("Reason"),
                cell: ({ row }) => row.original.reason ?? "—",
            },
            {
                id: "status",
                accessorFn: (leave) => leave.status,
                header: sortableHeader("Status"),
                cell: ({ row }) => (
                    <Badge className={getStatusColor(row.original.status)}>
                        {row.original.status}
                    </Badge>
                ),
            },
        ];

        if (hasActions) {
            result.push({
                id: "actions",
                header: "Actions",
                enableSorting: false,
                cell: ({ row }) => {
                    const leave = row.original;

                    return (
                        <div className="flex items-center gap-2">
                            {canEditLeaveApproval && leave.status === "Pending" && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon">
                                            <MoreVertical className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>

                                    <DropdownMenuContent align="end">
                                        <DropdownMenuGroup>
                                            <DropdownMenuItem
                                                onClick={() => void handleApprove(leave.id)}
                                                className="cursor-pointer"
                                            >
                                                <Check className="mr-2 h-4 w-4 text-green-600" />
                                                Approve
                                            </DropdownMenuItem>

                                            <DropdownMenuItem
                                                onClick={() => {
                                                    setSelectedLeave(leave);
                                                    setRejectReason("");
                                                    setRejectOpen(true);
                                                }}
                                                className="cursor-pointer text-red-600"
                                            >
                                                <X className="mr-2 h-4 w-4" />
                                                Reject
                                            </DropdownMenuItem>
                                        </DropdownMenuGroup>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}

                            {canDeleteLeaveApproval && leave.status === "Approved" && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-red-600"
                                    onClick={() => openRevokeDialog(leave)}
                                >
                                    Revoke
                                </Button>
                            )}
                        </div>
                    );
                },
            });
        }

        return result;
    }, [hasActions, canEditLeaveApproval, canDeleteLeaveApproval, handleApprove, openRevokeDialog]);

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: leaves,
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

    if (!canViewLeaveApproval) {
        return null;
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
                {isSuperAdmin && (
                    <div className="w-full max-w-60">
                        <CompanySelector
                            selectedCompanyId={selectedCompanyId}
                            onCompanyChange={(companyId) => {
                                setSelectedCompanyId(companyId ?? "");
                                setLeaves([]);
                                setSelectedLeave(null);
                                setLeaveToRevoke(null);
                                setRejectOpen(false);
                                setRevokeOpen(false);
                            }}
                        />
                    </div>
                )}

                <Label>Filter:</Label>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40">
                        <SelectValue />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="Pending">Pending</SelectItem>
                        <SelectItem value="Approved">Approved</SelectItem>
                        <SelectItem value="Rejected">Rejected</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {isSuperAdmin && !selectedCompanyId && (
                <p className="text-sm text-muted-foreground">
                    Select a company to view and manage leave requests.
                </p>
            )}

            <Dialog
                open={rejectOpen}
                onOpenChange={(open) => {
                    setRejectOpen(open);

                    if (!open) {
                        setSelectedLeave(null);
                        setRejectReason("");
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Reject Leave — {getUserName(selectedLeave?.user)}</DialogTitle>
                    </DialogHeader>

                    <div className="flex flex-col gap-3">
                        <Label>Reason for Rejection</Label>
                        <Input
                            value={rejectReason}
                            onChange={(event) => setRejectReason(event.target.value)}
                            placeholder="Optional"
                        />

                        <Button variant="destructive" onClick={() => void handleReject()}>
                            Reject Leave
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog
                open={revokeOpen}
                onOpenChange={(open) => {
                    setRevokeOpen(open);

                    if (!open) {
                        setLeaveToRevoke(null);
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-700">
                            <AlertTriangle className="h-4 w-4" />
                            Revoke Approved Leave
                        </DialogTitle>

                        <DialogDescription>
                            Are you sure you want to revoke{" "}
                            <strong>{getUserName(leaveToRevoke?.user)}</strong>
                            's approved <strong>{leaveToRevoke?.leaveType?.name}</strong> from{" "}
                            {leaveToRevoke && formatDate(leaveToRevoke.startDate)} to{" "}
                            {leaveToRevoke && formatDate(leaveToRevoke.endDate)}? This will
                            permanently delete the leave record and cannot be undone.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setRevokeOpen(false)}>
                            Cancel
                        </Button>

                        <Button variant="destructive" onClick={() => void handleRevoke()}>
                            Yes, Revoke Leave
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            <div className="w-full overflow-hidden rounded border bg-card">
                <div className="overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-muted">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead key={header.id}>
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
                                            Loading leave requests...
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : isSuperAdmin && !selectedCompanyId ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="h-32 text-center text-muted-foreground"
                                    >
                                        Select a company first
                                    </TableCell>
                                </TableRow>
                            ) : table.getRowModel().rows.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="h-32 text-center text-muted-foreground"
                                    >
                                        No leave requests found
                                    </TableCell>
                                </TableRow>
                            ) : (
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
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            {!loading && leaves.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-muted-foreground">
                        Showing{" "}
                        {table.getState().pagination.pageIndex *
                            table.getState().pagination.pageSize +
                            1}{" "}
                        to{" "}
                        {Math.min(
                            (table.getState().pagination.pageIndex + 1) *
                                table.getState().pagination.pageSize,
                            table.getFilteredRowModel().rows.length,
                        )}{" "}
                        of {table.getFilteredRowModel().rows.length} records
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Select
                            value={String(pagination.pageSize)}
                            onValueChange={(value) =>
                                setPagination({
                                    pageIndex: 0,
                                    pageSize: Number(value),
                                })
                            }
                        >
                            <SelectTrigger className="h-8 w-20">
                                <SelectValue />
                            </SelectTrigger>

                            <SelectContent>
                                <SelectItem value="10">10</SelectItem>
                                <SelectItem value="25">25</SelectItem>
                                <SelectItem value="50">50</SelectItem>
                            </SelectContent>
                        </Select>

                        <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            disabled={!table.getCanPreviousPage()}
                            onClick={() => table.previousPage()}
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>

                        <span className="text-sm tabular-nums">
                            Page {pagination.pageIndex + 1} of {Math.max(table.getPageCount(), 1)}
                        </span>

                        <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            disabled={!table.getCanNextPage()}
                            onClick={() => table.nextPage()}
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default LeaveApproval;
