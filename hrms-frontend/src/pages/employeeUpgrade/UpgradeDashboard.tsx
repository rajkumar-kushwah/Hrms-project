import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Ban,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    ClipboardList,
    Clock,
    Eye,
    History,
    MoreVertical,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    X,
    XCircle,
} from "lucide-react";

import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";

import type { ColumnDef, SortingState } from "@tanstack/react-table";

import { getUpgradeRequests, revokeUpgradeApproval } from "@/services/employeeUpgrade.service";

import type { EmployeeUpgrade, EmployeeUpgradeStatus } from "@/types/employeeUpgrade.types";

import { useAuthStore } from "@/store/auth.store";

import {
    canViewModule,
    canCreateInModule,
    canEditInModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// CONSTANTS

const MODULE_NAME = "upgrade_dashboard";
const APPROVAL_MODULE = "upgrade_approvals";

// HELPERS

const getStatusClass = (status: EmployeeUpgradeStatus) => {
    const styles: Record<EmployeeUpgradeStatus, string> = {
        DRAFT: "bg-gray-100 text-gray-700 border-gray-300",
        PENDING: "bg-yellow-100 text-yellow-800 border-yellow-300",
        APPROVED: "bg-green-100 text-green-800 border-green-300",
        APPLIED: "bg-emerald-100 text-emerald-800 border-emerald-300",
        REJECTED: "bg-red-100 text-red-800 border-red-300",
        SENT_BACK: "bg-orange-100 text-orange-800 border-orange-300",
        CANCELLED: "bg-slate-100 text-slate-700 border-slate-300",
        REVOKED: "bg-purple-100 text-purple-800 border-purple-300",
    };

    return styles[status] ?? "bg-gray-100 text-gray-700 border-gray-300";
};

const formatLabel = (value: string) =>
    value
        .toLowerCase()
        .replaceAll("_", " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());

const formatDate = (value?: string | null) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const getErrorMessage = (error: unknown, fallback: string) => {
    const responseError = error as {
        response?: {
            data?: {
                message?: string;
            };
        };
    };

    return responseError.response?.data?.message || fallback;
};

// PAGE

const UpgradeDashboard = () => {
    const { user } = useAuthStore();
    const navigate = useNavigate();

    // PERMISSIONS

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewUpgrade = !isSuperAdmin && canViewModule(user, MODULE_NAME);

    const canCreateUpgrade = canViewUpgrade && canCreateInModule(user, MODULE_NAME);

    const canEditUpgrade = canViewUpgrade && canEditInModule(user, MODULE_NAME);

    const canRevokeApproval = canEditUpgrade && canEditInModule(user, APPROVAL_MODULE);

    const canShowActions = canEditUpgrade || canCreateUpgrade || canRevokeApproval;

    // STATE

    const [requests, setRequests] = useState<EmployeeUpgrade[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);

    const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);

    const [viewRevokeReason, setViewRevokeReason] = useState<string | null>(null);

    const [revokeTarget, setRevokeTarget] = useState<EmployeeUpgrade | null>(null);

    const [revokeReason, setRevokeReason] = useState("");
    const [revokeLoading, setRevokeLoading] = useState(false);

    const isLoading = loading && Boolean(canViewUpgrade && user?.companyId);

    // LOAD REQUESTS

    const fetchRequests = useCallback(async () => {
        if (!canViewUpgrade || !user?.companyId) {
            setRequests([]);
            setLoading(false);
            return;
        }

        try {
            setLoading(true);

            const response = await getUpgradeRequests();

            setRequests(response.data.data ?? []);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load upgrade requests."));

            setRequests([]);
        } finally {
            setLoading(false);
        }
    }, [canViewUpgrade, user?.companyId]);

    // INITIAL LOAD

    useEffect(() => {
        if (!canViewUpgrade || !user?.companyId) {
            return;
        }

        let active = true;

        getUpgradeRequests()
            .then((response) => {
                if (!active) return;

                setRequests(response.data.data ?? []);
            })
            .catch((error: unknown) => {
                if (!active) return;

                toast.error(getErrorMessage(error, "Failed to load upgrade requests."));

                setRequests([]);
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [canViewUpgrade, user?.companyId]);

    // STATISTICS

    const stats = useMemo(
        () => ({
            total: requests.length,

            draft: requests.filter((item) => item.status === "DRAFT").length,

            pending: requests.filter((item) => item.status === "PENDING").length,

            approved: requests.filter(
                (item) => item.status === "APPROVED" || item.status === "APPLIED",
            ).length,

            rejected: requests.filter((item) => item.status === "REJECTED").length,

            revoked: requests.filter((item) => item.status === "REVOKED").length,
        }),
        [requests],
    );

    const statCards = [
        {
            title: "Total Requests",
            value: stats.total,
            icon: ClipboardList,
            color: "text-blue-600",
        },
        {
            title: "Draft Requests",
            value: stats.draft,
            icon: Clock,
            color: "text-orange-600",
        },
        {
            title: "Pending Requests",
            value: stats.pending,
            icon: Clock,
            color: "text-yellow-600",
        },
        {
            title: "Approved Requests",
            value: stats.approved,
            icon: CheckCircle2,
            color: "text-green-600",
        },
        {
            title: "Rejected Requests",
            value: stats.rejected,
            icon: XCircle,
            color: "text-red-600",
        },
        {
            title: "Revoked Requests",
            value: stats.revoked,
            icon: Ban,
            color: "text-purple-600",
        },
    ];

    // SEARCH

    const filteredRequests = useMemo(() => {
        const value = search.trim().toLowerCase();

        if (!value) return requests;

        return requests.filter((item) =>
            [
                item.employee?.name,
                item.employee?.employeeCode,
                item.upgradeType,
                item.status,
                item.requestedBy?.name,
            ]
                .filter(Boolean)
                .some((field) => String(field).toLowerCase().includes(value)),
        );
    }, [requests, search]);

    // EDIT & RESUBMIT

    const handleEditRequest = useCallback(
        (item: EmployeeUpgrade) => {
            const requestedById = String(item.requestedBy?.id ?? "");
            const currentUserId = String(user?.id ?? "");

            if (!canEditUpgrade) {
                toast.error("You do not have permission to edit upgrade requests.");
                return;
            }

            if (item.status !== "SENT_BACK") {
                toast.error("Only sent-back requests can be edited.");
                return;
            }

            if (!requestedById || requestedById !== currentUserId) {
                toast.error("You are not allowed to edit this request.");
                return;
            }

            navigate(`/employee-upgrade/${item.id}/edit`);
        },
        [canEditUpgrade, user?.id, navigate],
    );

    // CREATE CORRECTION

    const handleCreateCorrection = useCallback(
        (item: EmployeeUpgrade) => {
            if (!canCreateUpgrade) {
                toast.error("You do not have permission to create correction requests.");
                return;
            }

            if (item.status !== "APPLIED") {
                toast.error("Correction can only be created for applied upgrades.");
                return;
            }

            navigate(`/employee-upgrade/${item.id}/correction`);
        },
        [canCreateUpgrade, navigate],
    );
    // REVOKE APPROVAL

    const openRevokeDialog = (item: EmployeeUpgrade) => {
        setRevokeTarget(item);
        setRevokeReason("");
    };

    const closeRevokeDialog = () => {
        if (revokeLoading) return;

        setRevokeTarget(null);
        setRevokeReason("");
    };

    const handleRevokeApproval = async () => {
        if (!revokeTarget || !canRevokeApproval) return;

        const reason = revokeReason.trim();

        if (!reason) {
            toast.error("Revocation reason is required.");
            return;
        }

        try {
            setRevokeLoading(true);

            await revokeUpgradeApproval(revokeTarget.id, reason);

            toast.success("Upgrade approval revoked successfully.");

            setRevokeTarget(null);
            setRevokeReason("");

            await fetchRequests();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to revoke upgrade approval."));
        } finally {
            setRevokeLoading(false);
        }
    };

    // TABLE COLUMNS

    const columns = useMemo<ColumnDef<EmployeeUpgrade>[]>(() => {
        const sortableHeader =
            (label: string) =>
            ({
                column,
            }: {
                column: import("@tanstack/react-table").Column<EmployeeUpgrade, unknown>;
            }) => {
                const sorted = column.getIsSorted();

                return (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="-ml-3 h-8"
                        onClick={() => column.toggleSorting(sorted === "asc")}
                    >
                        {label}

                        {sorted === "asc" ? (
                            <ArrowUp className="ml-2 h-4 w-4" />
                        ) : sorted === "desc" ? (
                            <ArrowDown className="ml-2 h-4 w-4" />
                        ) : (
                            <ArrowUpDown className="ml-2 h-4 w-4 opacity-50" />
                        )}
                    </Button>
                );
            };

        const tableColumns: ColumnDef<EmployeeUpgrade>[] = [
            {
                id: "employee",
                accessorFn: (row) => row.employee?.name ?? "",
                header: sortableHeader("Employee"),
                cell: ({ row }) => (
                    <div>
                        <div className="font-medium">{row.original.employee?.name ?? "—"}</div>

                        <div className="text-xs text-muted-foreground">
                            {row.original.employee?.employeeCode ?? "—"}
                        </div>
                    </div>
                ),
            },
            {
                accessorKey: "upgradeType",
                header: sortableHeader("Upgrade Type"),
                cell: ({ row }) => formatLabel(row.original.upgradeType),
            },
            {
                id: "effectiveDate",
                accessorFn: (row) =>
                    row.effectiveDate ? new Date(row.effectiveDate).getTime() : 0,
                header: sortableHeader("Effective Date"),
                cell: ({ row }) => formatDate(row.original.effectiveDate),
            },
            {
                id: "requestedBy",
                accessorFn: (row) => row.requestedBy?.name ?? "",
                header: sortableHeader("Requested By"),
                cell: ({ row }) => row.original.requestedBy?.name ?? "—",
            },
            {
                accessorKey: "status",
                header: sortableHeader("Status"),
                cell: ({ row }) => (
                    <Badge variant="outline" className={getStatusClass(row.original.status)}>
                        {formatLabel(row.original.status)}
                    </Badge>
                ),
            },
            {
                id: "createdAt",
                accessorFn: (row) => (row.createdAt ? new Date(row.createdAt).getTime() : 0),
                header: sortableHeader("Created At"),
                cell: ({ row }) => formatDate(row.original.createdAt),
            },
            {
                id: "revokeReason",
                accessorFn: (row) => row.revokeReason ?? "",
                header: sortableHeader("Revoke Reason"),
                cell: ({ row }) =>
                    row.original.status === "REVOKED" ? (
                        <Button
                            className="cursor-pointer"
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                                setViewRevokeReason(
                                    row.original.revokeReason || "No reason provided",
                                )
                            }
                            title="View revoke reason"
                        >
                            <Eye className="h-4 w-4" />
                        </Button>
                    ) : (
                        "—"
                    ),
            },
        ];

        if (canShowActions) {
            tableColumns.push({
                id: "actions",
                header: () => <div className="text-right">Action</div>,
                enableSorting: false,
                cell: ({ row }) => {
                    const item = row.original;

                    const isRequester =
                        String(item.requestedBy?.id ?? "") === String(user?.id ?? "");

                    const canEdit = canEditUpgrade && item.status === "SENT_BACK" && isRequester;

                    const canRevoke =
                        canRevokeApproval && item.status === "APPROVED" && !item.appliedAt;

                    const canCorrect = canCreateUpgrade && item.status === "APPLIED";

                    const showAction = canEdit || canRevoke || canCorrect;

                    if (!showAction) return null;

                    return (
                        <div className="flex justify-end">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button type="button" variant="ghost" size="icon">
                                        <MoreVertical className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>

                                <DropdownMenuContent align="end">
                                    {canEdit && (
                                        <DropdownMenuItem onClick={() => handleEditRequest(item)}>
                                            <Pencil className="mr-2 h-4 w-4" />
                                            Edit & Resubmit
                                        </DropdownMenuItem>
                                    )}

                                    {canCorrect && (
                                        <DropdownMenuItem
                                            onClick={() => handleCreateCorrection(item)}
                                        >
                                            <Pencil className="mr-2 h-4 w-4" />
                                            Create Correction
                                        </DropdownMenuItem>
                                    )}

                                    {canRevoke && (
                                        <DropdownMenuItem
                                            className="text-red-600 focus:text-red-600"
                                            onClick={() => openRevokeDialog(item)}
                                        >
                                            <Ban className="mr-2 h-4 w-4" />
                                            Revoke Approval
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
        canEditUpgrade,
        canCreateUpgrade,
        canRevokeApproval,
        canShowActions,
        user?.id,
        handleCreateCorrection,
        handleEditRequest,
    ]);

    // TANSTACK TABLE
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredRequests,
        columns,
        state: { sorting },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: {
            pagination: {
                pageIndex: 0,
                pageSize: 10,
            },
        },
    });

    const pageSize = table.getState().pagination.pageSize;
    const pageIndex = table.getState().pagination.pageIndex;
    const totalRows = table.getPrePaginationRowModel().rows.length;

    const startRow = totalRows === 0 ? 0 : pageIndex * pageSize + 1;

    const endRow = Math.min((pageIndex + 1) * pageSize, totalRows);

    // PAGE PERMISSION

    if (isSuperAdmin || !canViewUpgrade) {
        return (
            <div className="p-6">
                <Card>
                    <CardContent className="py-10 text-center">
                        <ClipboardList className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

                        <p className="font-medium">Access Denied</p>

                        <p className="mt-1 text-sm text-muted-foreground">
                            You do not have permission to view Employee Upgrade.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    // JSX

    return (
        <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
            {/* HEADER */}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Employee Upgrade</h1>

                    <p className="text-sm text-muted-foreground">
                        Monitor employee promotion, increment and transfer requests.
                    </p>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        variant="add"
                        size="sm"
                        onClick={() => void fetchRequests()}
                        disabled={isLoading}
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>

                    {canCreateUpgrade && (
                        <Button variant="add" size="sm" asChild>
                            <Link to="/employee-upgrade/initiate">
                                <Plus className="mr-2 h-4 w-4" />
                                Initiate Upgrade
                            </Link>
                        </Button>
                    )}

                    <Button variant="add" size="sm" asChild>
                        <Link to="/employee-upgrade/history">
                            <History className="mr-2 h-4 w-4" />
                            View History
                        </Link>
                    </Button>
                </div>
            </div>

            {/* STATISTICS */}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {statCards.map((item) => {
                    const Icon = item.icon;

                    return (
                        <Card key={item.title}>
                            <CardContent className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {item.title}
                                    </p>

                                    <p className="mt-1 text-2xl font-bold">
                                        {isLoading ? "—" : item.value}
                                    </p>
                                </div>

                                <Icon className={`h-6 w-6 ${item.color}`} />
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* REQUESTS TABLE */}

            <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-base">Recent Upgrade Requests</CardTitle>

                        <p className="text-sm text-muted-foreground">
                            View and track employee upgrade requests.
                        </p>
                    </div>

                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />

                        <Input
                            placeholder="Search employee or type..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                table.setPageIndex(0);
                            }}
                            className="pl-9"
                        />
                    </div>
                </CardHeader>

                <CardContent>
                    <div className="w-full overflow-x-auto">
                        <Table>
                            <TableHeader>
                                {table.getHeaderGroups().map((headerGroup) => (
                                    <TableRow key={headerGroup.id}>
                                        {headerGroup.headers.map((header) => (
                                            <TableHead
                                                key={header.id}
                                                className={
                                                    header.id === "actions"
                                                        ? "sticky right-0 bg-card text-right"
                                                        : ""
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
                                {isLoading ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={columns.length}
                                            className="h-24 text-center text-muted-foreground"
                                        >
                                            Loading upgrade requests...
                                        </TableCell>
                                    </TableRow>
                                ) : table.getRowModel().rows.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={columns.length}
                                            className="h-24 text-center text-muted-foreground"
                                        >
                                            No upgrade requests found.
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
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    {/* PAGINATION */}

                    <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-sm text-muted-foreground">
                            Showing{" "}
                            <span className="font-medium text-foreground">
                                {startRow}-{endRow}
                            </span>{" "}
                            of <span className="font-medium text-foreground">{totalRows}</span>{" "}
                            requests
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                            <div className="flex items-center gap-2">
                                <span className="whitespace-nowrap text-sm text-muted-foreground">
                                    Rows per page
                                </span>

                                <select
                                    value={pageSize}
                                    onChange={(event) =>
                                        table.setPageSize(Number(event.target.value))
                                    }
                                    className="h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                                >
                                    {[10, 25, 50, 100].map((size) => (
                                        <option key={size} value={size}>
                                            {size}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => table.setPageIndex(0)}
                                    disabled={!table.getCanPreviousPage()}
                                    title="First page"
                                >
                                    <ChevronsLeft className="h-4 w-4" />
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => table.previousPage()}
                                    disabled={!table.getCanPreviousPage()}
                                    title="Previous page"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>

                                <span className="min-w-[90px] text-center text-sm">
                                    Page{" "}
                                    <span className="font-medium">
                                        {table.getPageCount() === 0 ? 0 : pageIndex + 1}
                                    </span>{" "}
                                    of <span className="font-medium">{table.getPageCount()}</span>
                                </span>

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => table.nextPage()}
                                    disabled={!table.getCanNextPage()}
                                    title="Next page"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8"
                                    onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                                    disabled={!table.getCanNextPage()}
                                    title="Last page"
                                >
                                    <ChevronsRight className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* REVOKE REASON MODAL */}

            {viewRevokeReason !== null && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <Card className="w-full max-w-md bg-background p-5 shadow-lg">
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Revoke Reason</h3>

                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setViewRevokeReason(null)}
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>

                        <div className="rounded-md border bg-muted/30 p-3">
                            <p className="whitespace-pre-wrap break-words text-sm">
                                {viewRevokeReason}
                            </p>
                        </div>

                        <div className="mt-5 flex justify-end">
                            <Button
                                className="cursor-pointer"
                                variant="add"
                                onClick={() => setViewRevokeReason(null)}
                            >
                                Close
                            </Button>
                        </div>
                    </Card>
                </div>
            )}

            {/* REVOKE APPROVAL MODAL */}

            {revokeTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10 p-4">
                    <Card className="w-full max-w-md bg-background">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <Ban className="h-5 w-5 text-red-600" />
                                Revoke Approval
                            </CardTitle>

                            <p className="text-sm text-muted-foreground">
                                Revoke the approval for{" "}
                                <span className="font-medium text-foreground">
                                    {revokeTarget.employee?.name ?? "this employee"}
                                </span>
                                ? Please provide a reason.
                            </p>
                        </CardHeader>

                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <label htmlFor="revoke-reason" className="text-sm font-medium">
                                    Revocation Reason
                                </label>

                                <Textarea
                                    id="revoke-reason"
                                    placeholder="Enter reason for revoking approval..."
                                    value={revokeReason}
                                    onChange={(event) => setRevokeReason(event.target.value)}
                                    rows={3}
                                    disabled={revokeLoading}
                                />
                            </div>

                            <div className="flex justify-end gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={closeRevokeDialog}
                                    disabled={revokeLoading}
                                >
                                    Cancel
                                </Button>

                                <Button
                                    type="button"
                                    variant="destructive"
                                    onClick={() => void handleRevokeApproval()}
                                    disabled={revokeLoading || !revokeReason.trim()}
                                >
                                    {revokeLoading ? "Revoking..." : "Revoke Approval"}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
};

export default UpgradeDashboard;
