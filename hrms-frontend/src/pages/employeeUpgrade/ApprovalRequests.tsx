import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ClipboardCheck,
    RefreshCw,
    Search,
    Eye,
    Clock,
    User,
    CalendarDays,
    AlertCircle,
    CheckCircle2,
    History,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
} from "lucide-react";
import { toast } from "sonner";

import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";

import type { ColumnDef, SortingState } from "@tanstack/react-table";

import { getUpgradeRequests, actOnUpgradeRequest } from "@/services/employeeUpgrade.service";

import { useAuthStore } from "@/store/auth.store";

import { isSuperAdminRole, canViewModule, canEditInModule } from "@/utilis/roleUtils";

import type { EmployeeUpgradeStatus } from "@/types/employeeUpgrade.types";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

// --------------------------------------------------
// Types
// --------------------------------------------------

interface UpgradeApproval {
    id: string;
    sequence: number;
    status: string;
    comments?: string | null;
    approvedAt?: string | null;
    createdAt?: string;
    approverId?: string;
    approver?: {
        id: string;
        name: string;
    } | null;
}

interface UpgradeRequest {
    id: string;
    employeeId: string;
    upgradeType: string;
    status: EmployeeUpgradeStatus;

    currentData?: Record<string, unknown>;
    proposedData?: Record<string, unknown>;
    changedFields?: string[];

    effectiveDate: string;
    reason: string;
    remarks?: string | null;
    createdAt: string;

    employee?: {
        id: string;
        name: string;
        employeeCode?: string | null;
        designation?: string | null;
    };

    requestedBy?: {
        id: string;
        name: string;
    };

    approvals?: UpgradeApproval[];
    myApprovals?: UpgradeApproval[];
}

type ActionType = "APPROVE" | "REJECT" | "SEND_BACK";
type ApprovalView = "PENDING" | "COMPLETED";

const MODULE_NAME = "upgrade_approvals";

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getRequestArray = (response: unknown): UpgradeRequest[] => {
    const body = (
        response as {
            data?: {
                data?: unknown;
            };
        }
    )?.data;

    if (Array.isArray(body?.data)) {
        return body.data as UpgradeRequest[];
    }

    if (
        body?.data &&
        typeof body.data === "object" &&
        Array.isArray((body.data as { data?: unknown }).data)
    ) {
        return (body.data as { data: UpgradeRequest[] }).data;
    }

    if (Array.isArray(body)) {
        return body as UpgradeRequest[];
    }

    return [];
};

const formatLabel = (value: string) =>
    value
        .replace(/([A-Z])/g, " $1")
        .replace(/Id$/, "")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());

const formatValue = (value: unknown): string => {
    if (value === null || value === undefined || value === "") {
        return "Not specified";
    }

    if (typeof value === "number") {
        return value.toLocaleString("en-IN");
    }

    if (typeof value === "boolean") {
        return value ? "Yes" : "No";
    }

    if (typeof value === "object") {
        return JSON.stringify(value);
    }

    return String(value);
};

const formatDate = (date?: string | null) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "—";

    return parsedDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const formatDateTime = (date?: string | null) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "—";

    return parsedDate.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const getUpgradeTypeLabel = (type: string) => type.replace(/_/g, " ");

const getApprovalDecision = (status: string) => {
    switch (status) {
        case "APPROVED":
            return {
                label: "Approved",
                variant: "default" as const,
                className: "bg-green-600 hover:bg-green-700",
            };

        case "REJECTED":
            return {
                label: "Rejected",
                variant: "destructive" as const,
                className: "",
            };

        case "SENT_BACK":
            return {
                label: "Sent Back",
                variant: "secondary" as const,
                className: "",
            };

        case "PENDING":
            return {
                label: "Pending",
                variant: "outline" as const,
                className: "",
            };

        case "SKIPPED":
            return {
                label: "Skipped",
                variant: "outline" as const,
                className: "",
            };

        default:
            return {
                label: status,
                variant: "outline" as const,
                className: "",
            };
    }
};

// --------------------------------------------------
// Current User Approval Records
// --------------------------------------------------

const getMyApprovals = (request: UpgradeRequest) => {
    return [...(request.myApprovals ?? [])].sort((a, b) => b.sequence - a.sequence);
};

const getMyLatestApproval = (request: UpgradeRequest) => {
    return getMyApprovals(request)[0];
};

const getErrorMessage = (error: unknown): string | undefined => {
    if (typeof error === "string") {
        return error;
    }

    if (!error || typeof error !== "object") {
        return undefined;
    }

    const err = error as {
        message?: string;
        response?: {
            data?: {
                message?: string | string[];
                error?: string;
                errors?: string[];
                data?: {
                    message?: string;
                };
            };
        };
    };

    const responseData = err.response?.data;
    const backendMessage = responseData?.message;

    if (Array.isArray(backendMessage)) {
        return backendMessage[0];
    }

    return (
        backendMessage ||
        responseData?.error ||
        responseData?.data?.message ||
        responseData?.errors?.[0] ||
        err.message ||
        undefined
    );
};

// --------------------------------------------------
// Component
// --------------------------------------------------

const ApprovalRequests = () => {
    const { user } = useAuthStore();

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewApproval = canViewModule(user, MODULE_NAME);
    const canEditApproval = canEditInModule(user, MODULE_NAME);

    // Company is always taken from authenticated session.
    const companyId = String(user?.companyId ?? "");

    // --------------------------------------------------
    // States
    // --------------------------------------------------

    const [requests, setRequests] = useState<UpgradeRequest[]>([]);

    const [selectedRequest, setSelectedRequest] = useState<UpgradeRequest | null>(null);

    const [activeView, setActiveView] = useState<ApprovalView>("PENDING");

    const [search, setSearch] = useState("");
    const [comments, setComments] = useState("");

    const [loading, setLoading] = useState(false);

    const [actionLoading, setActionLoading] = useState<ActionType | null>(null);

    const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);

    const [pageSize, setPageSize] = useState(10);

    // --------------------------------------------------
    // Fetch Approval Requests
    // --------------------------------------------------

    const fetchRequests = useCallback(async () => {
        if (isSuperAdmin || !canViewApproval || !companyId) {
            return;
        }

        try {
            setLoading(true);

            const response = await getUpgradeRequests(undefined, activeView);

            const list = getRequestArray(response);

            setRequests(list);

            setSelectedRequest((previous) => {
                if (!previous) return null;

                return list.find((request) => request.id === previous.id) ?? null;
            });
        } catch (error: unknown) {
            setRequests([]);
            setSelectedRequest(null);

            toast.error(getErrorMessage(error) ?? "Unable to load approval requests");
        } finally {
            setLoading(false);
        }
    }, [isSuperAdmin, canViewApproval, companyId, activeView]);

    useEffect(() => {
        void fetchRequests();
    }, [fetchRequests]);

    // --------------------------------------------------
    // Filter Requests
    // --------------------------------------------------

    const filteredRequests = useMemo(() => {
        const value = search.trim().toLowerCase();

        if (!value) return requests;

        return requests.filter((request) => {
            return (
                request.employee?.name?.toLowerCase().includes(value) ||
                request.employee?.employeeCode?.toLowerCase().includes(value) ||
                request.upgradeType.toLowerCase().includes(value) ||
                request.requestedBy?.name?.toLowerCase().includes(value) ||
                request.status.toLowerCase().includes(value)
            );
        });
    }, [requests, search]);

    // --------------------------------------------------
    // Status Badges
    // --------------------------------------------------

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "PENDING":
                return <Badge variant="secondary">Pending</Badge>;

            case "APPROVED":
                return <Badge className="bg-green-600 hover:bg-green-700">Approved</Badge>;

            case "REJECTED":
                return <Badge variant="destructive">Rejected</Badge>;

            case "SENT_BACK":
                return <Badge variant="outline">Sent Back</Badge>;

            case "APPLIED":
                return <Badge className="bg-blue-600 hover:bg-blue-700">Applied</Badge>;

            case "REVOKED":
                return <Badge className="bg-red-600 text-white hover:bg-red-700">Revoked</Badge>;

            case "DRAFT":
                return <Badge variant="outline">Draft</Badge>;

            case "CANCELLED":
                return <Badge variant="outline">Cancelled</Badge>;

            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };

    const getDecisionBadge = (status: string) => {
        const decision = getApprovalDecision(status);

        return (
            <Badge variant={decision.variant} className={decision.className}>
                {decision.label}
            </Badge>
        );
    };

    // --------------------------------------------------
    // Comparison Table
    // --------------------------------------------------

    const renderComparison = (
        currentData: Record<string, unknown> = {},
        proposedData: Record<string, unknown> = {},
    ) => {
        const fields = Object.keys(proposedData);

        return (
            <div className="overflow-x-auto rounded-lg border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Field</TableHead>
                            <TableHead>Current Details</TableHead>
                            <TableHead>Proposed Details</TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {fields.map((field) => (
                            <TableRow key={field}>
                                <TableCell className="font-medium">{formatLabel(field)}</TableCell>

                                <TableCell className="text-muted-foreground">
                                    {formatValue(currentData[field])}
                                </TableCell>

                                <TableCell className="font-medium text-primary">
                                    {formatValue(proposedData[field])}
                                </TableCell>
                            </TableRow>
                        ))}

                        {!fields.length && (
                            <TableRow>
                                <TableCell
                                    colSpan={3}
                                    className="h-20 text-center text-muted-foreground"
                                >
                                    No comparison details available
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        );
    };

    // --------------------------------------------------
    // Approval History
    // --------------------------------------------------

    const renderApprovalHistory = (request: UpgradeRequest) => {
        const approvals = getMyApprovals(request);

        if (!approvals.length) return null;

        return (
            <div className="space-y-3">
                <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-muted-foreground" />

                    <h3 className="font-semibold">My Approval History</h3>
                </div>

                <div className="space-y-2">
                    {approvals.map((approval) => (
                        <div key={approval.id} className="rounded-lg border p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-sm font-medium">
                                        Approval Level {approval.sequence}
                                    </p>

                                    <p className="text-xs text-muted-foreground">
                                        {approval.approver?.name ?? "Approver"}
                                    </p>
                                </div>

                                {getDecisionBadge(approval.status)}
                            </div>

                            {approval.comments && (
                                <p className="mt-2 rounded-md bg-muted p-2 text-sm">
                                    {approval.comments}
                                </p>
                            )}

                            <p className="mt-2 text-xs text-muted-foreground">
                                {formatDateTime(approval.approvedAt ?? approval.createdAt)}
                            </p>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    // --------------------------------------------------
    // Approval Actions
    // --------------------------------------------------

    const handleApprovalAction = async (action: ActionType) => {
        if (!canEditApproval) {
            toast.error("You do not have permission to manage approval requests");
            return;
        }

        if (activeView !== "PENDING") return;

        if (isSuperAdmin || !companyId || !selectedRequest) {
            toast.error("Please select an upgrade request");
            return;
        }

        if ((action === "REJECT" || action === "SEND_BACK") && !comments.trim()) {
            toast.error("Comments are required for this action");
            return;
        }

        try {
            setActionLoading(action);

            await actOnUpgradeRequest(selectedRequest.id, {
                action,
                comments: comments.trim() || undefined,
            });

            if (action === "APPROVE") {
                toast.success("Upgrade request approved successfully");
            } else if (action === "REJECT") {
                toast.success("Upgrade request rejected successfully");
            } else {
                toast.success("Upgrade request sent back successfully");
            }

            setComments("");
            setSelectedRequest(null);

            await fetchRequests();
        } catch (error: unknown) {
            toast.error(
                getErrorMessage(error) ??
                    `Unable to ${action.toLowerCase().replace("_", " ")} request`,
            );
        } finally {
            setActionLoading(null);
        }
    };

    const isProcessing = actionLoading !== null;

    // --------------------------------------------------
    // TanStack Table Columns
    // --------------------------------------------------

    const columns = useMemo<ColumnDef<UpgradeRequest>[]>(() => {
        const sortableHeader =
            (label: string) =>
            ({
                column,
            }: {
                column: import("@tanstack/react-table").Column<UpgradeRequest, unknown>;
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

        const tableColumns: ColumnDef<UpgradeRequest>[] = [
            {
                id: "employee",
                accessorFn: (row) => row.employee?.name ?? "",
                header: sortableHeader("Employee"),
                cell: ({ row }) => (
                    <div>
                        <div className="font-medium">
                            {row.original.employee?.name ?? "Employee"}
                        </div>

                        <div className="text-xs text-muted-foreground">
                            {row.original.employee?.employeeCode ?? "—"}
                        </div>
                    </div>
                ),
            },
            {
                accessorKey: "upgradeType",
                header: sortableHeader("Upgrade Type"),
                cell: ({ row }) => (
                    <Badge variant="outline">{getUpgradeTypeLabel(row.original.upgradeType)}</Badge>
                ),
            },
            {
                id: "requestedBy",
                accessorFn: (row) => row.requestedBy?.name ?? "",
                header: sortableHeader("Requested By"),
                cell: ({ row }) => row.original.requestedBy?.name ?? "—",
            },
            {
                id: "effectiveDate",
                accessorFn: (row) =>
                    row.effectiveDate ? new Date(row.effectiveDate).getTime() : 0,
                header: sortableHeader("Effective Date"),
                cell: ({ row }) => formatDate(row.original.effectiveDate),
            },
            {
                accessorKey: "status",
                header: sortableHeader("Status"),
                cell: ({ row }) => getStatusBadge(row.original.status),
            },
        ];

        if (activeView === "COMPLETED") {
            tableColumns.push(
                {
                    id: "myDecision",
                    accessorFn: (row) => getMyLatestApproval(row)?.status ?? "",
                    header: sortableHeader("My Decision"),
                    cell: ({ row }) => {
                        const approval = getMyLatestApproval(row.original);

                        return approval ? (
                            getDecisionBadge(approval.status)
                        ) : (
                            <Badge variant="outline">No Decision</Badge>
                        );
                    },
                },
                {
                    id: "comments",
                    accessorFn: (row) => getMyLatestApproval(row)?.comments ?? "",
                    header: sortableHeader("Comments"),
                    cell: ({ row }) => {
                        const value = getMyLatestApproval(row.original)?.comments;

                        return (
                            <span
                                className="block max-w-[220px] truncate text-sm text-muted-foreground"
                                title={value ?? ""}
                            >
                                {value || "—"}
                            </span>
                        );
                    },
                },
            );
        }

        if (activeView === "PENDING" && canEditApproval) {
            tableColumns.push({
                id: "actions",
                header: () => <div className="text-right">Action</div>,
                enableSorting: false,
                cell: ({ row }) => (
                    <div className="text-right">
                        <Button
                            className="cursor-pointer"
                            size="sm"
                            variant="add"
                            onClick={() => {
                                setSelectedRequest(row.original);
                                setComments("");
                            }}
                        >
                            <Eye className="mr-2 h-4 w-4" />
                            Review
                        </Button>
                    </div>
                ),
            });
        }

        return tableColumns;
    }, [activeView, canEditApproval]);

    // --------------------------------------------------
    // TanStack Table
    // --------------------------------------------------

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredRequests,
        columns,
        state: {
            sorting,
            pagination: {
                pageIndex: 0,
                pageSize,
            },
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
    });

    // --------------------------------------------------
    // Permission Guard
    // --------------------------------------------------

    if (isSuperAdmin || !canViewApproval) {
        return (
            <div className="p-4 md:p-6">
                <Card>
                    <CardContent className="py-10 text-center">
                        <ClipboardCheck className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

                        <p className="font-medium">Access Denied</p>

                        <p className="mt-1 text-sm text-muted-foreground">
                            You do not have permission to view Approval Requests.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div className="space-y-5 p-4 md:p-6">
            {/* Header */}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-6 w-6" />

                    <div>
                        <p className="font-semibold">Approval Requests</p>

                        <p className="text-sm text-muted-foreground">
                            Review and track employee upgrade approvals
                        </p>
                    </div>
                </div>

                <Button
                    className="cursor-pointer"
                    variant="add"
                    size="sm"
                    onClick={() => void fetchRequests()}
                    disabled={loading || !companyId}
                >
                    <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </Button>
            </div>

            {/* Statistics */}

            <div className="grid gap-3 sm:grid-cols-2">
                <Card>
                    <CardContent className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-muted-foreground">
                                {activeView === "PENDING"
                                    ? "My Pending Approvals"
                                    : "My Completed Approvals"}
                            </p>

                            <p className="mt-1 text-2xl font-semibold">{requests.length}</p>
                        </div>

                        <div className="rounded-lg bg-orange-100 p-3 text-orange-600 dark:bg-orange-950">
                            {activeView === "PENDING" ? (
                                <Clock className="h-4 w-4" />
                            ) : (
                                <CheckCircle2 className="h-4 w-4" />
                            )}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-muted-foreground">
                                {activeView === "PENDING" ? "Pending Requests" : "Decision Records"}
                            </p>

                            <p className="mt-1 text-2xl font-semibold">{filteredRequests.length}</p>
                        </div>

                        <div className="rounded-lg bg-blue-100 p-3 text-blue-600 dark:bg-blue-950">
                            <ClipboardCheck className="h-4 w-4" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Requests Table */}

            <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            className="cursor-pointer"
                            size="sm"
                            variant={activeView === "PENDING" ? "add" : "outline"}
                            onClick={() => {
                                setActiveView("PENDING");
                                setSelectedRequest(null);
                                setComments("");
                                setSearch("");
                                setSorting([{ id: "createdAt", desc: true }]);
                            }}
                        >
                            <Clock className="mr-2 h-4 w-4" />
                            Pending
                        </Button>

                        <Button
                            className="cursor-pointer"
                            size="sm"
                            variant={activeView === "COMPLETED" ? "add" : "outline"}
                            onClick={() => {
                                setActiveView("COMPLETED");
                                setSelectedRequest(null);
                                setComments("");
                                setSearch("");
                                setSorting([{ id: "createdAt", desc: true }]);
                            }}
                        >
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            Completed
                        </Button>
                    </div>

                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />

                        <Input
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                            }}
                            placeholder="Search employee..."
                            className="pl-9"
                        />
                    </div>
                </CardHeader>

                <CardContent>
                    {!companyId ? (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                            Your account is not associated with a company.
                        </div>
                    ) : loading ? (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                            Loading approval requests...
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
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
                                    {table.getRowModel().rows.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={columns.length}
                                                className="h-28 text-center"
                                            >
                                                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                                                    <ClipboardCheck className="h-8 w-8 opacity-40" />

                                                    <p className="text-sm">
                                                        {activeView === "PENDING"
                                                            ? "No pending approval requests found"
                                                            : "No completed approval records found"}
                                                    </p>
                                                </div>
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
                    )}

                    {/* Pagination */}

                    <div className="mt-4 flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                            <p className="text-xs text-muted-foreground">
                                Showing {table.getRowModel().rows.length} of{" "}
                                {filteredRequests.length} records
                            </p>

                            <select
                                value={pageSize}
                                onChange={(event) => setPageSize(Number(event.target.value))}
                                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                                {[10, 25, 50, 100].map((size) => (
                                    <option key={size} value={size}>
                                        {size} / page
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={!table.getCanPreviousPage()}
                                onClick={() => table.previousPage()}
                            >
                                Previous
                            </Button>

                            <span className="text-xs text-muted-foreground">
                                {table.getPageCount() === 0
                                    ? 0
                                    : table.getState().pagination.pageIndex + 1}
                                {" / "}
                                {table.getPageCount()}
                            </span>

                            <Button
                                variant="outline"
                                size="sm"
                                disabled={!table.getCanNextPage()}
                                onClick={() => table.nextPage()}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Selected Request Details */}

            {selectedRequest && (
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-2">
                        <div>
                            <CardTitle className="text-lg">Upgrade Request Details</CardTitle>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Request ID: {selectedRequest.id}
                            </p>
                        </div>

                        <Button
                            className="cursor-pointer"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setSelectedRequest(null);
                                setComments("");
                            }}
                        >
                            Close
                        </Button>
                    </CardHeader>

                    <CardContent className="space-y-5">
                        {/* Employee Information */}

                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="space-y-1">
                                <p className="text-xs text-muted-foreground">Employee</p>

                                <p className="flex items-center gap-2 font-medium">
                                    <User className="h-4 w-4" />
                                    {selectedRequest.employee?.name ?? "—"}
                                </p>

                                <p className="text-xs text-muted-foreground">
                                    {selectedRequest.employee?.employeeCode ?? "—"}
                                </p>
                            </div>

                            <div className="space-y-1">
                                <p className="text-xs text-muted-foreground">Upgrade Type</p>

                                <p className="font-medium">
                                    {getUpgradeTypeLabel(selectedRequest.upgradeType)}
                                </p>
                            </div>

                            <div className="space-y-1">
                                <p className="text-xs text-muted-foreground">Effective Date</p>

                                <p className="flex items-center gap-2 font-medium">
                                    <CalendarDays className="h-4 w-4" />
                                    {formatDate(selectedRequest.effectiveDate)}
                                </p>
                            </div>

                            <div className="space-y-1">
                                <p className="text-xs text-muted-foreground">Requested By</p>

                                <p className="font-medium">
                                    {selectedRequest.requestedBy?.name ?? "—"}
                                </p>
                            </div>
                        </div>

                        {/* Request Status */}

                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-muted-foreground">Request Status:</span>

                            {getStatusBadge(selectedRequest.status)}
                        </div>

                        {/* Reason */}

                        <div className="space-y-2">
                            <h3 className="font-semibold">Reason</h3>

                            <p className="rounded-lg bg-muted p-3 text-sm">
                                {selectedRequest.reason || "No reason provided"}
                            </p>
                        </div>

                        {/* Remarks */}

                        {selectedRequest.remarks && (
                            <div className="space-y-2">
                                <h3 className="font-semibold">Remarks</h3>

                                <p className="rounded-lg bg-muted p-3 text-sm">
                                    {selectedRequest.remarks}
                                </p>
                            </div>
                        )}

                        {/* Comparison */}

                        <div className="space-y-3">
                            <div>
                                <h3 className="font-semibold">Current vs Proposed Details</h3>

                                <p className="text-xs text-muted-foreground">
                                    Review the employee details and proposed changes.
                                </p>
                            </div>

                            {renderComparison(
                                selectedRequest.currentData,
                                selectedRequest.proposedData,
                            )}
                        </div>

                        {/* Completed Approval History */}

                        {activeView === "COMPLETED" && renderApprovalHistory(selectedRequest)}

                        {/* Pending Approval Actions */}

                        {activeView === "PENDING" && canEditApproval && (
                            <div className="space-y-4 rounded-lg border p-4">
                                <div className="flex items-start gap-3">
                                    <AlertCircle className="mt-0.5 h-5 w-5 text-muted-foreground" />

                                    <div>
                                        <p className="text-sm font-medium">Approval Decision</p>

                                        <p className="mt-1 text-xs text-muted-foreground">
                                            Approve, reject or send this request back with comments.
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-medium">
                                        Comments
                                        <span className="ml-1 text-muted-foreground">
                                            (Required for Reject / Send Back)
                                        </span>
                                    </label>

                                    <Textarea
                                        value={comments}
                                        onChange={(event) => setComments(event.target.value)}
                                        placeholder="Enter your comments..."
                                        rows={3}
                                        disabled={isProcessing}
                                    />
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        className="cursor-pointer"
                                        size="sm"
                                        variant="add"
                                        onClick={() => void handleApprovalAction("APPROVE")}
                                        disabled={isProcessing}
                                    >
                                        {actionLoading === "APPROVE" ? "Approving..." : "Approve"}
                                    </Button>

                                    <Button
                                        className="cursor-pointer"
                                        size="sm"
                                        variant="destructive"
                                        onClick={() => void handleApprovalAction("REJECT")}
                                        disabled={isProcessing}
                                    >
                                        {actionLoading === "REJECT" ? "Rejecting..." : "Reject"}
                                    </Button>

                                    <Button
                                        className="cursor-pointer"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => void handleApprovalAction("SEND_BACK")}
                                        disabled={isProcessing}
                                    >
                                        {actionLoading === "SEND_BACK" ? "Sending..." : "Send Back"}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
};

export default ApprovalRequests;
