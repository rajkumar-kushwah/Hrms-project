import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw, Search, History } from "lucide-react";
import { toast } from "sonner";

import {
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";

import type { ColumnDef, HeaderContext, SortingState } from "@tanstack/react-table";

import { getEmployeeUpgradeHistory } from "@/services/employeeUpgrade.service";

import type {
    EmployeeCareerHistory,
    EmployeeUpgradeType,
    EmployeeUpgradeHistoryResponse,
    EmployeeUpgradeStatus,
} from "@/types/employeeUpgrade.types";

import { useAuthStore } from "@/store/auth.store";

import { isSuperAdminRole, canViewModule } from "@/utilis/roleUtils";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

// --------------------------------------------------
// Constants
// --------------------------------------------------

const MODULE_NAME = "upgrade_dashboard";

const changeTypes: EmployeeUpgradeType[] = ["PROMOTION", "INCREMENT", "TRANSFER", "ROLE_CHANGE"];

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getChangeTypeClass = (type: EmployeeUpgradeType) => {
    switch (type) {
        case "PROMOTION":
            return "bg-purple-100 text-purple-800 border-purple-300";

        case "INCREMENT":
            return "bg-green-100 text-green-800 border-green-300";

        case "TRANSFER":
            return "bg-blue-100 text-blue-800 border-blue-300";

        case "ROLE_CHANGE":
            return "bg-orange-100 text-orange-800 border-orange-300";

        default:
            return "bg-gray-100 text-gray-700 border-gray-300";
    }
};

const getHistoryStatusClass = (status: EmployeeUpgradeStatus) => {
    switch (status) {
        case "DRAFT":
            return "bg-gray-100 text-gray-700 border-gray-300";

        case "PENDING":
            return "bg-yellow-100 text-yellow-800 border-yellow-300";

        case "APPROVED":
            return "bg-green-100 text-green-800 border-green-300";

        case "APPLIED":
            return "bg-emerald-100 text-emerald-800 border-emerald-300";

        case "REJECTED":
            return "bg-red-100 text-red-800 border-red-300";

        case "SENT_BACK":
            return "bg-orange-100 text-orange-800 border-orange-300";

        case "CANCELLED":
            return "bg-slate-100 text-slate-700 border-slate-300";

        default:
            return "bg-gray-100 text-gray-700 border-gray-300";
    }
};

const formatLabel = (value?: string | null) => {
    if (!value) return "—";

    return value
        .toLowerCase()
        .replaceAll("_", " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
};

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

const formatSalary = (value?: number | null) => {
    if (value === null || value === undefined) return "—";

    return `₹${value.toLocaleString("en-IN")}`;
};

const getChangeSummary = (
    item: EmployeeCareerHistory,
    field: "designation" | "categoryId" | "grossSalary",
) => {
    const previous = item.previousData?.[field];
    const next = item.newData?.[field];

    if (previous === next) return null;

    if (field === "grossSalary") {
        return {
            previous: formatSalary(previous as number | null | undefined),
            next: formatSalary(next as number | null | undefined),
        };
    }

    return {
        previous: previous || "—",
        next: next || "—",
    };
};

// --------------------------------------------------
// Sortable Header
// --------------------------------------------------

const sortableHeader =
    (label: string) =>
    ({ column }: HeaderContext<EmployeeCareerHistory, unknown>) => {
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

// --------------------------------------------------
// Component
// --------------------------------------------------

const UpgradeHistory = () => {
    const { user } = useAuthStore();

    const isSuperAdmin = isSuperAdminRole(user);
    const canViewHistory = canViewModule(user, MODULE_NAME);

    // Company is taken only from authenticated session.
    const companyId = String(user?.companyId ?? "");

    // --------------------------------------------------
    // States
    // --------------------------------------------------

    const [history, setHistory] = useState<EmployeeCareerHistory[]>([]);

    const [search, setSearch] = useState("");
    const [changeType, setChangeType] = useState("");

    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);

    const [loading, setLoading] = useState(false);

    const [sorting, setSorting] = useState<SortingState>([{ id: "effectiveDate", desc: true }]);

    // --------------------------------------------------
    // Fetch History
    // --------------------------------------------------

    const fetchHistory = useCallback(async () => {
        if (isSuperAdmin || !canViewHistory || !companyId) {
            return;
        }

        try {
            setLoading(true);

            const response = await getEmployeeUpgradeHistory({
                ...(search.trim() ? { search: search.trim() } : {}),
                ...(changeType ? { changeType } : {}),
                page,
                limit: 10,
            });

            const result = response.data as EmployeeUpgradeHistoryResponse;

            setHistory(result.data ?? []);
            setTotal(result.pagination?.total ?? 0);
            setTotalPages(result.pagination?.totalPages ?? 1);
        } catch (error: unknown) {
            const message = (
                error as {
                    response?: {
                        data?: {
                            message?: string;
                        };
                    };
                }
            )?.response?.data?.message;

            toast.error(message || "Failed to load upgrade history");

            setHistory([]);
            setTotal(0);
            setTotalPages(1);
        } finally {
            setLoading(false);
        }
    }, [isSuperAdmin, canViewHistory, companyId, search, changeType, page]);

    useEffect(() => {
        if (!isSuperAdmin && canViewHistory && companyId) {
            void fetchHistory();
        }
    }, [fetchHistory, isSuperAdmin, canViewHistory, companyId]);

    // --------------------------------------------------
    // Filters
    // --------------------------------------------------

    const handleSearch = (value: string) => {
        setSearch(value);
        setPage(1);
    };

    const handleChangeType = (value: string) => {
        setChangeType(value);
        setPage(1);
    };

    // --------------------------------------------------
    // TanStack Table Columns
    // --------------------------------------------------

    const columns = useMemo<ColumnDef<EmployeeCareerHistory>[]>(
        () => [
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
                accessorKey: "changeType",
                header: sortableHeader("Change Type"),
                cell: ({ row }) => (
                    <Badge
                        variant="outline"
                        className={getChangeTypeClass(row.original.changeType)}
                    >
                        {formatLabel(row.original.changeType)}
                    </Badge>
                ),
            },
            {
                id: "status",
                accessorFn: (row) => row.upgrade?.status ?? "",
                header: sortableHeader("Status"),
                cell: ({ row }) => {
                    const status = row.original.upgrade?.status;

                    return status ? (
                        <Badge variant="outline" className={getHistoryStatusClass(status)}>
                            {formatLabel(status)}
                        </Badge>
                    ) : (
                        "—"
                    );
                },
            },
            {
                id: "previousDetails",
                header: "Previous Details",
                enableSorting: false,
                cell: ({ row }) => {
                    const item = row.original;

                    const designation = getChangeSummary(item, "designation");
                    const salary = getChangeSummary(item, "grossSalary");
                    const category = getChangeSummary(item, "categoryId");

                    return (
                        <div className="space-y-1 text-xs">
                            {designation && (
                                <p>
                                    <span className="text-muted-foreground">Designation: </span>
                                    {designation.previous}
                                </p>
                            )}

                            {salary && (
                                <p>
                                    <span className="text-muted-foreground">Salary: </span>
                                    {salary.previous}
                                </p>
                            )}

                            {category && (
                                <p className="max-w-40 truncate">
                                    <span className="text-muted-foreground">Category: </span>
                                    {category.previous}
                                </p>
                            )}

                            {!designation && !salary && !category && "—"}
                        </div>
                    );
                },
            },
            {
                id: "updatedDetails",
                header: "Updated Details",
                enableSorting: false,
                cell: ({ row }) => {
                    const item = row.original;

                    const designation = getChangeSummary(item, "designation");
                    const salary = getChangeSummary(item, "grossSalary");
                    const category = getChangeSummary(item, "categoryId");

                    return (
                        <div className="space-y-1 text-xs">
                            {designation && (
                                <p>
                                    <span className="text-muted-foreground">Designation: </span>
                                    <span className="font-medium">{designation.next}</span>
                                </p>
                            )}

                            {salary && (
                                <p>
                                    <span className="text-muted-foreground">Salary: </span>
                                    <span className="font-medium">{salary.next}</span>
                                </p>
                            )}

                            {category && (
                                <p className="max-w-40 truncate">
                                    <span className="text-muted-foreground">Category: </span>
                                    <span className="font-medium">{category.next}</span>
                                </p>
                            )}

                            {!designation && !salary && !category && "—"}
                        </div>
                    );
                },
            },
            {
                id: "effectiveDate",
                accessorFn: (row) =>
                    row.effectiveDate ? new Date(row.effectiveDate).getTime() : 0,
                header: sortableHeader("Effective Date"),
                cell: ({ row }) => formatDate(row.original.effectiveDate),
            },
            {
                id: "updatedBy",
                accessorFn: (row) => row.createdBy?.name ?? "",
                header: sortableHeader("Updated By"),
                cell: ({ row }) => row.original.createdBy?.name ?? "—",
            },
        ],
        [],
    );

    // --------------------------------------------------
    // TanStack Table
    // --------------------------------------------------

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: history,
        columns,
        state: {
            sorting,
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    // --------------------------------------------------
    // Permission Guard
    // --------------------------------------------------

    if (isSuperAdmin || !canViewHistory) {
        return (
            <div className="p-4 md:p-6">
                <Card>
                    <CardContent className="py-10 text-center">
                        <History className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

                        <p className="font-medium">Access Denied</p>

                        <p className="mt-1 text-sm text-muted-foreground">
                            You do not have permission to view Employee Upgrade History.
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
        <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
            {/* HEADER */}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Upgrade History</h1>

                    <p className="text-sm text-muted-foreground">
                        Track employee promotions, increments and department transfers.
                    </p>
                </div>

                <Button
                    className="cursor-pointer"
                    variant="add"
                    size="sm"
                    onClick={() => void fetchHistory()}
                    disabled={loading || !companyId}
                >
                    <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </Button>
            </div>

            {/* SUMMARY */}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Card>
                    <CardContent className="flex items-center justify-between p-4">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground">
                                Total History Records
                            </p>

                            <p className="mt-1 text-2xl font-bold">{loading ? "—" : total}</p>
                        </div>

                        <History className="h-6 w-6 text-blue-600" />
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="flex items-center justify-between p-4">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground">
                                Current Page
                            </p>

                            <p className="mt-1 text-2xl font-bold">
                                {loading ? "—" : `${page} / ${totalPages}`}
                            </p>
                        </div>

                        <Badge variant="secondary">Page</Badge>
                    </CardContent>
                </Card>
            </div>

            {/* HISTORY TABLE */}

            <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-base">Employee Career History</CardTitle>

                        <p className="text-sm text-muted-foreground">
                            Previous and updated employee details.
                        </p>

                        <p className="mt-1 text-xs text-muted-foreground">
                            Sorting applies to records on the current page.
                        </p>
                    </div>

                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                        <div className="relative w-full sm:max-w-xs">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                            <Input
                                placeholder="Search employee..."
                                value={search}
                                onChange={(event) => handleSearch(event.target.value)}
                                className="pl-9"
                            />
                        </div>

                        <select
                            value={changeType}
                            onChange={(event) => handleChangeType(event.target.value)}
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="">All Types</option>

                            {changeTypes.map((type) => (
                                <option key={type} value={type}>
                                    {formatLabel(type)}
                                </option>
                            ))}
                        </select>
                    </div>
                </CardHeader>

                <CardContent>
                    {!companyId ? (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                            Your account is not associated with a company.
                        </div>
                    ) : loading ? (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                            Loading upgrade history...
                        </div>
                    ) : (
                        <div className="w-full overflow-x-auto">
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
                                                className="h-24 text-center text-muted-foreground"
                                            >
                                                No upgrade history found.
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

                    {/* PAGINATION */}

                    <div className="mt-4 flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-muted-foreground">
                            Showing {history.length} of {total} records
                        </p>

                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={loading || page <= 1}
                                onClick={() => setPage((current) => current - 1)}
                            >
                                Previous
                            </Button>

                            <span className="text-xs text-muted-foreground">
                                {page} / {totalPages}
                            </span>

                            <Button
                                variant="outline"
                                size="sm"
                                disabled={loading || page >= totalPages}
                                onClick={() => setPage((current) => current + 1)}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
};

export default UpgradeHistory;
