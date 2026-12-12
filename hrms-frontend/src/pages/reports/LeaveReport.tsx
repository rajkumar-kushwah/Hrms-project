import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    CalendarDays,
    CheckCircle2,
    Clock,
    Download,
    RefreshCw,
    X,
    XCircle,
} from "lucide-react";
import {
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";

import { useAuthStore } from "@/store/auth.store";
import { getCompanies } from "@/services/company.service";
import { getLeaveReport, exportLeaveReport, } from "@/services/leaveReport.service";
import { getUserName, isSuperAdminRole, canViewModule } from "@/utilis/roleUtils";

import type {
    LeaveReportItem,
    LeaveReportResponse,
    LeaveReportFilters,
} from "@/types/leaveReport.types";

import { Card, CardContent } from "@/components/ui/card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationLink,
    PaginationNext,
    PaginationPrevious,
} from "@/components/ui/pagination";

import UserAvatar from "../common/UserAvatar";

// TYPES

interface Company {
    id: string;
    name: string;
}

interface SummaryCard {
    title: string;
    value: number;
    icon: typeof CalendarDays;
}

// CONSTANTS

const PAGE_LIMIT = 10;
const MODULE_NAME = "leave_report";

const EMPTY_SUMMARY = {
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    cancelled: 0,
};

// HELPERS

const formatDate = (date: string): string =>
    new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });

const getStatusVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (status.toLowerCase()) {
        case "approved":
            return "default";
        case "pending":
            return "secondary";
        case "rejected":
        case "cancelled":
            return "destructive";
        default:
            return "outline";
    }
};

const getCompanyList = (payload: unknown): Company[] => {
    if (Array.isArray(payload)) {
        return payload as Company[];
    }

    if (
        typeof payload === "object" &&
        payload !== null &&
        "companies" in payload &&
        Array.isArray(payload.companies)
    ) {
        return payload.companies as Company[];
    }

    return [];
};



// TABLE COLUMNS

const TABLE_COLUMNS: ColumnDef<LeaveReportItem>[] = [
    {
        id: "employee",
        accessorFn: (row) => getUserName(row.user, "N/A"),
        header: "Employee",
        cell: ({ row }) => {
            const item = row.original;

            return (
                <div className="flex items-center gap-2">
                    <UserAvatar user={item.user} size="sm" />

                    <div>
                        <div className="font-medium">{getUserName(item.user, "N/A")}</div>

                        <div className="text-xs text-muted-foreground">{item.user.email}</div>
                    </div>
                </div>
            );
        },
    },
    {
        id: "employeeCode",
        accessorFn: (row) => row.user.employeeCode ?? "",
        header: "Code",
        cell: ({ row }) => row.original.user.employeeCode ?? "—",
    },
    {
        id: "branch",
        accessorFn: (row) => row.user.branch?.name ?? "",
        header: "Branch",
        cell: ({ row }) => row.original.user.branch?.name ?? "—",
    },
    {
        id: "category",
        accessorFn: (row) => row.user.category?.name ?? "",
        header: "Category",
        cell: ({ row }) => row.original.user.category?.name ?? "—",
    },
    {
        id: "leaveType",
        accessorFn: (row) => row.leaveType.name,
        header: "Leave Type",
        cell: ({ row }) => row.original.leaveType.name,
    },
    {
        id: "startDate",
        accessorFn: (row) => new Date(row.startDate).getTime(),
        header: "From",
        cell: ({ row }) => formatDate(row.original.startDate),
    },
    {
        id: "endDate",
        accessorFn: (row) => new Date(row.endDate).getTime(),
        header: "To",
        cell: ({ row }) => formatDate(row.original.endDate),
    },
    {
        accessorKey: "totalDays",
        header: "Days",
        cell: ({ row }) => row.original.totalDays,
    },
    {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
            <Badge variant={getStatusVariant(row.original.status)}>{row.original.status}</Badge>
        ),
    },
    {
        id: "createdAt",
        accessorFn: (row) => new Date(row.createdAt).getTime(),
        header: "Applied On",
        cell: ({ row }) => formatDate(row.original.createdAt),
    },
];

// PAGE

const LeaveReport = () => {
    const user = useAuthStore((state) => state.user);

    // PERMISSIONS

    const canViewLeaveReport = canViewModule(user, MODULE_NAME);
    const isSuperAdmin = isSuperAdminRole(user);

    // COMPANY STATES

    const [companies, setCompanies] = useState<Company[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = useState("");
    const [companiesLoading, setCompaniesLoading] = useState(false);

    // REPORT STATES

    const [report, setReport] = useState<LeaveReportResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const [exporting, setExporting] = useState(false);

    // FILTER STATES

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    // PAGINATION

    const [page, setPage] = useState(1);

    // TABLE SORTING

    const [sorting, setSorting] = useState<SortingState>([]);

    // REQUEST TRACKING

    const requestIdRef = useRef(0);

    // LOAD COMPANIES

    useEffect(() => {
        if (!canViewLeaveReport || !isSuperAdmin) return;

        let cancelled = false;

        const fetchCompanies = async () => {
            setCompaniesLoading(true);

            try {
                const response = await getCompanies();
                const companyList = getCompanyList(response.data.data);

                if (cancelled) return;

                setCompanies(companyList);

                setSelectedCompanyId((current) => {
                    if (current && companyList.some((company) => company.id === current)) {
                        return current;
                    }

                    return companyList.length === 1 ? companyList[0].id : "";
                });
            } catch {
                if (cancelled) return;

                toast.error("Failed to load companies.");
                setCompanies([]);
                setSelectedCompanyId("");
            } finally {
                if (!cancelled) {
                    setCompaniesLoading(false);
                }
            }
        };

        void fetchCompanies();

        return () => {
            cancelled = true;
        };
    }, [canViewLeaveReport, isSuperAdmin]);

    // FETCH REPORT

    const fetchReport = useCallback(
        async (isRefresh = false) => {
            const requestId = ++requestIdRef.current;

            if (!canViewLeaveReport) {
                setReport(null);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            if (isSuperAdmin && !selectedCompanyId) {
                setReport(null);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            try {
                const filters: LeaveReportFilters = {
                    ...(startDate ? { startDate } : {}),
                    ...(endDate ? { endDate } : {}),
                    ...(search.trim() ? { search: search.trim() } : {}),
                    ...(status !== "all" ? { status } : {}),
                    page,
                    limit: PAGE_LIMIT,
                };

                const result = await getLeaveReport(
                    filters,
                    isSuperAdmin ? selectedCompanyId : undefined,
                );

                if (requestId !== requestIdRef.current) return;

                setReport(result);
            } catch {
                if (requestId !== requestIdRef.current) return;

                setReport(null);
                toast.error("Failed to fetch leave report.");
            } finally {
                if (requestId === requestIdRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [
            canViewLeaveReport,
            isSuperAdmin,
            selectedCompanyId,
            startDate,
            endDate,
            search,
            status,
            page,
        ],
    );

    // AUTOMATIC REPORT FETCH

    useEffect(() => {
        if (!canViewLeaveReport) return;

        void fetchReport();

        return () => {
            requestIdRef.current += 1;
        };
    }, [canViewLeaveReport, fetchReport]);

    // TABLE

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: report?.data ?? [],
        columns: TABLE_COLUMNS,
        state: {
            sorting,
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        manualPagination: true,
    });

    // SUMMARY CARDS

    const summaryCards = useMemo<SummaryCard[]>(
        () => [
            {
                title: "Total Leaves",
                value: report?.summary?.total ?? EMPTY_SUMMARY.total,
                icon: CalendarDays,
            },
            {
                title: "Approved",
                value: report?.summary?.approved ?? EMPTY_SUMMARY.approved,
                icon: CheckCircle2,
            },
            {
                title: "Pending",
                value: report?.summary?.pending ?? EMPTY_SUMMARY.pending,
                icon: Clock,
            },
            {
                title: "Rejected",
                value: report?.summary?.rejected ?? EMPTY_SUMMARY.rejected,
                icon: XCircle,
            },
            {
                title: "Cancelled",
                value: report?.summary?.cancelled ?? EMPTY_SUMMARY.cancelled,
                icon: X,
            },
        ],
        [report?.summary],
    );

    // FILTER HANDLERS

    const handleCompanyChange = (value: string) => {
        setSelectedCompanyId(value);
        setPage(1);
        setReport(null);
    };

    const handleClearFilters = () => {
        setSearch("");
        setStatus("all");
        setStartDate("");
        setEndDate("");
        setPage(1);
    };


    const handleExport = async () => {
        if (!canViewLeaveReport) return;

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company.");
            return;
        }

        setExporting(true);

        try {
            const filters: Partial<LeaveReportFilters> = {
                ...(startDate ? { startDate } : {}),
                ...(endDate ? { endDate } : {}),
                ...(search.trim() ? { search: search.trim() } : {}),
                ...(status !== "all" ? { status } : {}),
            };

            const blob = await exportLeaveReport(
                filters,
                isSuperAdmin ? selectedCompanyId : undefined,
            );

            if (!blob.size) {
                toast.error("No data available to export.");
                return;
            }

            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = "leave-report.xlsx";

            document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(url);

            toast.success("Leave report exported successfully.");
        } catch {
            toast.error("Failed to export leave report.");
        } finally {
            setExporting(false);
        }
    };


    // PERMISSION CHECK

    if (!canViewLeaveReport) {
        return null;
    }

    // UI

    return (
        <div className="space-y-4">
            {/* HEADER */}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    View and manage employee leave reports.
                </p>

                <div className="flex flex-wrap items-center gap-2">
                    {isSuperAdmin && (
                        <Select
                            value={selectedCompanyId}
                            onValueChange={handleCompanyChange}
                            disabled={companiesLoading || companies.length === 0}
                        >
                            <SelectTrigger className="h-9 w-[190px]">
                                <SelectValue
                                    placeholder={
                                        companiesLoading
                                            ? "Loading companies..."
                                            : companies.length === 0
                                                ? "No companies available"
                                                : "Select company"
                                    }
                                />
                            </SelectTrigger>

                            <SelectContent position="popper">
                                {companies.map((company) => (
                                    <SelectItem key={company.id} value={company.id}>
                                        {company.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}


                    <Button
                        className="cursor-pointer"
                        variant="add"
                        size="sm"
                        onClick={() => void handleExport()}
                        disabled={exporting || loading || !report?.pagination.total}
                    >
                        {exporting ? (
                            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <Download className="mr-2 h-4 w-4" />
                        )}
                        {exporting ? "Exporting..." : "Export Excel"}
                    </Button>


                    <Button
                        className="cursor-pointer"
                        variant="add"
                        size="sm"
                        onClick={() => void fetchReport(true)}
                        disabled={loading || refreshing || (isSuperAdmin && !selectedCompanyId)}
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* FILTERS */}

            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <Input
                            type="search"
                            placeholder="Search employee..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                            className="h-9 w-full sm:w-[200px]"
                        />

                        <Input
                            type="date"
                            value={startDate}
                            max={endDate || undefined}
                            onChange={(event) => {
                                setStartDate(event.target.value);
                                setPage(1);
                            }}
                            className="h-9 w-full sm:w-[160px]"
                        />

                        <Input
                            type="date"
                            value={endDate}
                            min={startDate || undefined}
                            onChange={(event) => {
                                setEndDate(event.target.value);
                                setPage(1);
                            }}
                            className="h-9 w-full sm:w-[160px]"
                        />

                        <Select
                            value={status}
                            onValueChange={(value) => {
                                setStatus(value);
                                setPage(1);
                            }}
                        >
                            <SelectTrigger className="h-9 w-full sm:w-[150px]">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>

                            <SelectContent position="popper">
                                <SelectItem value="all">All Status</SelectItem>
                                <SelectItem value="Pending">Pending</SelectItem>
                                <SelectItem value="Approved">Approved</SelectItem>
                                <SelectItem value="Rejected">Rejected</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                            </SelectContent>
                        </Select>

                        <Button
                            className="cursor-pointer"
                            variant="add"
                            size="sm"
                            onClick={handleClearFilters}
                        >
                            <X className="mr-2 h-4 w-4" />
                            Clear Filters
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* SUMMARY CARDS */}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {summaryCards.map((item) => {
                    const Icon = item.icon;

                    return (
                        <Card key={item.title}>
                            <CardContent className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">{item.title}</p>

                                    <p className="mt-1 text-xl font-semibold">{item.value}</p>
                                </div>

                                <Icon className="h-5 w-5 text-muted-foreground" />
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* LEAVE TABLE */}

            <Card>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                {table.getHeaderGroups().map((headerGroup) => (
                                    <TableRow key={headerGroup.id}>
                                        {headerGroup.headers.map((header) => {
                                            const sorted = header.column.getIsSorted();

                                            return (
                                                <TableHead key={header.id}>
                                                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                                        <button
                                                            type="button"
                                                            onClick={header.column.getToggleSortingHandler()}
                                                            className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium"
                                                        >
                                                            {flexRender(
                                                                header.column.columnDef.header,
                                                                header.getContext(),
                                                            )}

                                                            {sorted === "asc" ? (
                                                                <ArrowUp className="h-3.5 w-3.5" />
                                                            ) : sorted === "desc" ? (
                                                                <ArrowDown className="h-3.5 w-3.5" />
                                                            ) : (
                                                                <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                                                            )}
                                                        </button>
                                                    ) : (
                                                        flexRender(
                                                            header.column.columnDef.header,
                                                            header.getContext(),
                                                        )
                                                    )}
                                                </TableHead>
                                            );
                                        })}
                                    </TableRow>
                                ))}
                            </TableHeader>

                            <TableBody>
                                {isSuperAdmin && !selectedCompanyId ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={TABLE_COLUMNS.length}
                                            className="h-28 text-center text-muted-foreground"
                                        >
                                            Please select a company.
                                        </TableCell>
                                    </TableRow>
                                ) : loading && !report?.data.length ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={TABLE_COLUMNS.length}
                                            className="h-28 text-center text-muted-foreground"
                                        >
                                            <RefreshCw className="mr-2 inline h-4 w-4 animate-spin" />
                                            Loading leave report...
                                        </TableCell>
                                    </TableRow>
                                ) : table.getRowModel().rows.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={TABLE_COLUMNS.length}
                                            className="h-28 text-center text-muted-foreground"
                                        >
                                            No leave records found.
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

                    {/* PAGINATION */}

                    {report && report.pagination.totalPages > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
                            <p className="text-sm text-muted-foreground">
                                Page {report.pagination.page} of {report.pagination.totalPages} (
                                {report.pagination.total} records)
                            </p>

                            <Pagination className="mx-0 w-auto justify-end">
                                <PaginationContent>
                                    <PaginationItem>
                                        <PaginationPrevious
                                            onClick={() =>
                                                setPage((current) => Math.max(1, current - 1))
                                            }
                                            className={
                                                page <= 1 || loading
                                                    ? "pointer-events-none opacity-50"
                                                    : "cursor-pointer"
                                            }
                                        />
                                    </PaginationItem>

                                    <PaginationItem>
                                        <PaginationLink isActive>
                                            {report.pagination.page}
                                        </PaginationLink>
                                    </PaginationItem>

                                    <PaginationItem>
                                        <PaginationNext
                                            onClick={() =>
                                                setPage((current) =>
                                                    Math.min(
                                                        report.pagination.totalPages,
                                                        current + 1,
                                                    ),
                                                )
                                            }
                                            className={
                                                page >= report.pagination.totalPages || loading
                                                    ? "pointer-events-none opacity-50"
                                                    : "cursor-pointer"
                                            }
                                        />
                                    </PaginationItem>
                                </PaginationContent>
                            </Pagination>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

export default LeaveReport;
