import React from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ArrowUpDown, FileSpreadsheet, RefreshCw } from "lucide-react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

import { getAttendanceReport } from "@/services/attendanceReport.service";
import { getCompanies } from "@/services/company.service";
import { useAuthStore } from "@/store/auth.store";
import { canViewModule, isSuperAdminRole } from "@/utilis/roleUtils";
import UserAvatar from "../common/UserAvatar";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

interface Company {
    id: string;
    name: string;
}

interface Summary {
    employeeCount: number;
    present: number;
    late: number;
    halfDay: number;
    absent: number;
    leave: number;
    unpaidDays: number;
    totalHours: number;
    avgAttendancePercent: number;
}

interface BranchRow extends Summary {
    name: string;
}

interface EmployeeRow {
    id: string;
    userId: string;
    name: string;
    profilePhoto: string | null;
    profilePhotoId: string | null;
    employeeCode: string | null;
    branchName: string;
    present: number;
    late: number;
    halfDay: number;
    absent: number;
    paidLeave: number;
    unpaidLeave: number;
    weekOff: number;
    holiday: number;
    attendancePercent: number;
    unpaidDays: number;
    totalHours: number;
    avgHours: number;
}

interface Report {
    month: number;
    year: number;
    totals: Summary;
    byBranch: BranchRow[];
    employees: EmployeeRow[];
}

interface ReportColumn<T> {
    label: string;
    get: (row: T) => number;
}

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const MODULE_NAME = "attendance_report";
const PAGE_SIZE_OPTIONS = [10, 25, 50];

const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

const getYearOptions = () => {
    const currentYear = new Date().getFullYear();

    return Array.from({ length: 5 }, (_, index) => currentYear - index);
};

const BRANCH_COLUMNS: ReportColumn<BranchRow>[] = [
    { label: "Employees", get: (row) => row.employeeCount },
    { label: "Present", get: (row) => row.present },
    { label: "Late", get: (row) => row.late },
    { label: "Half-day", get: (row) => row.halfDay },
    { label: "Absent", get: (row) => row.absent },
    { label: "Leave", get: (row) => row.leave },
    {
        label: "Avg attendance %",
        get: (row) => row.avgAttendancePercent,
    },
];

const EMPLOYEE_COLUMNS: ReportColumn<EmployeeRow>[] = [
    { label: "Present", get: (row) => row.present },
    { label: "Late", get: (row) => row.late },
    { label: "Half-day", get: (row) => row.halfDay },
    { label: "Absent", get: (row) => row.absent },
    {
        label: "Leave",
        get: (row) => row.paidLeave + row.unpaidLeave,
    },
    { label: "Week off", get: (row) => row.weekOff },
    { label: "Hours", get: (row) => row.totalHours },
    { label: "Avg hrs/day", get: (row) => row.avgHours },
    { label: "Unpaid days", get: (row) => row.unpaidDays },
];

const SUMMARY_CARD_CONFIG = [
    {
        label: "Employees",
        getValue: (summary: Summary) => summary.employeeCount,
    },
    {
        label: "Avg attendance",
        getValue: (summary: Summary) => `${summary.avgAttendancePercent}%`,
    },
    {
        label: "Present days",
        getValue: (summary: Summary) => summary.present,
    },
    {
        label: "Late marks",
        getValue: (summary: Summary) => summary.late,
    },
    {
        label: "Absent days",
        getValue: (summary: Summary) => summary.absent,
    },
    {
        label: "Total hours",
        getValue: (summary: Summary) => `${summary.totalHours}h`,
    },
];

const percentClass = (percent: number) =>
    percent >= 90
        ? "bg-green-100 text-green-700"
        : percent >= 75
          ? "bg-yellow-100 text-yellow-700"
          : "bg-red-100 text-red-700";

const getErrorMessage = (error: unknown): string => {
    if (
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof error.response === "object" &&
        error.response !== null &&
        "data" in error.response &&
        typeof error.response.data === "object" &&
        error.response.data !== null &&
        "message" in error.response.data &&
        typeof error.response.data.message === "string"
    ) {
        return error.response.data.message;
    }

    return "Failed to load attendance report.";
};

// ─────────────────────────────────────────────
// Sortable Table Header
// ─────────────────────────────────────────────

interface SortableHeaderProps {
    label: string;
    sorted: false | "asc" | "desc";
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
    align?: "left" | "right";
}

const SortableHeader = ({ label, sorted, onClick, align = "left" }: SortableHeaderProps) => (
    <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1.5 font-medium hover:text-foreground ${
            align === "right" ? "justify-end" : "justify-start"
        }`}
    >
        {label}
        {sorted === "asc" ? (
            <ArrowUp className="h-3.5 w-3.5" />
        ) : sorted === "desc" ? (
            <ArrowDown className="h-3.5 w-3.5" />
        ) : (
            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
        )}
    </button>
);

// ─────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────

const AttendanceReport = () => {
    const today = new Date();

    const user = useAuthStore((state) => state.user);
    const canViewAttendanceReport = canViewModule(user, MODULE_NAME);
    const isSuperAdmin = isSuperAdminRole(user);

    const [month, setMonth] = React.useState(today.getMonth() + 1);
    const [year, setYear] = React.useState(today.getFullYear());

    const [report, setReport] = React.useState<Report | null>(null);

    const [companies, setCompanies] = React.useState<Company[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");

    const [companiesLoading, setCompaniesLoading] = React.useState(false);
    const [loading, setLoading] = React.useState(false);
    const [isSpinning, setIsSpinning] = React.useState(false);

    const [branchSorting, setBranchSorting] = React.useState<SortingState>([]);
    const [employeeSorting, setEmployeeSorting] = React.useState<SortingState>([]);

    const requestIdRef = React.useRef(0);

    // ─────────────────────────────────────────
    // Load Companies
    // ─────────────────────────────────────────

    React.useEffect(() => {
        if (!canViewAttendanceReport || !isSuperAdmin) {
            return;
        }

        let cancelled = false;

        const loadCompanies = async () => {
            setCompaniesLoading(true);

            try {
                const response = await getCompanies();
                const payload = response.data?.data;

                const list: Company[] = Array.isArray(payload)
                    ? payload
                    : Array.isArray(payload?.companies)
                      ? payload.companies
                      : [];

                if (cancelled) return;

                setCompanies(list);

                setSelectedCompanyId((current) => {
                    const currentExists = list.some((company) => company.id === current);

                    if (current && currentExists) return current;

                    return list.length === 1 ? list[0].id : "";
                });
            } catch {
                if (!cancelled) {
                    toast.error("Failed to load companies.");
                    setCompanies([]);
                    setSelectedCompanyId("");
                }
            } finally {
                if (!cancelled) {
                    setCompaniesLoading(false);
                }
            }
        };

        void loadCompanies();

        return () => {
            cancelled = true;
        };
    }, [canViewAttendanceReport, isSuperAdmin]);

    // ─────────────────────────────────────────
    // Load Attendance Report
    // ─────────────────────────────────────────

    const loadReport = React.useCallback(async () => {
        const requestId = ++requestIdRef.current;

        if (!canViewAttendanceReport) {
            setReport(null);
            setLoading(false);
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            setReport(null);
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const response = await getAttendanceReport({
                month,
                year,
                ...(isSuperAdmin ? { companyId: selectedCompanyId } : {}),
            });

            if (requestId !== requestIdRef.current) return;

            const reportData = response.data?.data ?? null;
            setReport(reportData);
            setBranchSorting([]);
            setEmployeeSorting([]);
        } catch (error: unknown) {
            if (requestId !== requestIdRef.current) return;

            setReport(null);
            toast.error(getErrorMessage(error));
        } finally {
            if (requestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [month, year, isSuperAdmin, selectedCompanyId, canViewAttendanceReport]);

    // ─────────────────────────────────────────
    // Report Effect
    // ─────────────────────────────────────────

    React.useEffect(() => {
        void loadReport();

        return () => {
            requestIdRef.current += 1;
        };
    }, [loadReport]);

    // ─────────────────────────────────────────
    // Filter Handlers
    // ─────────────────────────────────────────

    const handleCompanyChange = (value: string) => {
        requestIdRef.current += 1;
        setReport(null);
        setLoading(true);
        setSelectedCompanyId(value);
    };

    const handleMonthChange = (value: string) => {
        requestIdRef.current += 1;
        setReport(null);
        setLoading(true);
        setMonth(Number(value));
    };

    const handleYearChange = (value: string) => {
        requestIdRef.current += 1;
        setReport(null);
        setLoading(true);
        setYear(Number(value));
    };

    // ─────────────────────────────────────────
    // Excel Export
    // ─────────────────────────────────────────

    const handleExport = async () => {
        if (!report || loading || (isSuperAdmin && !selectedCompanyId)) {
            return;
        }

        if (report.month !== month || report.year !== year) {
            toast.error("Please wait for the latest report to load.");
            return;
        }

        try {
            const XLSX = await import("xlsx");

            const toSheet = (rows: Record<string, string | number>[], headers: string[]) => {
                const sheet = XLSX.utils.json_to_sheet(rows, {
                    header: headers,
                });

                sheet["!cols"] = headers.map((key) => ({
                    wch:
                        Math.max(key.length, ...rows.map((row) => String(row[key] ?? "").length)) +
                        2,
                }));

                return sheet;
            };

            // Export all employees, not only the current pagination page.
            const employeeRows = report.employees.map((employee) => ({
                Code: employee.employeeCode ?? "",
                Name: employee.name,
                Branch: employee.branchName,
                ...Object.fromEntries(
                    EMPLOYEE_COLUMNS.map((column) => [column.label, column.get(employee)]),
                ),
                "Attendance %": employee.attendancePercent,
                Holiday: employee.holiday,
            }));

            const branchRows = report.byBranch.map((branch) => ({
                Branch: branch.name,
                ...Object.fromEntries(
                    BRANCH_COLUMNS.map((column) => [column.label, column.get(branch)]),
                ),
                "Total Hours": branch.totalHours,
                "Unpaid Days": branch.unpaidDays,
            }));

            const workbook = XLSX.utils.book_new();

            const employeeHeaders = [
                "Code",
                "Name",
                "Branch",
                ...EMPLOYEE_COLUMNS.map((column) => column.label),
                "Attendance %",
                "Holiday",
            ];

            const branchHeaders = [
                "Branch",
                ...BRANCH_COLUMNS.map((column) => column.label),
                "Total Hours",
                "Unpaid Days",
            ];

            XLSX.utils.book_append_sheet(
                workbook,
                toSheet(employeeRows, employeeHeaders),
                "Employees",
            );

            XLSX.utils.book_append_sheet(workbook, toSheet(branchRows, branchHeaders), "By Branch");

            XLSX.writeFile(workbook, `attendance-report-${month}-${year}.xlsx`);

            toast.success("Attendance report exported successfully.");
        } catch {
            toast.error("Failed to export attendance report.");
        }
    };

    // ─────────────────────────────────────────
    // Refresh
    // ─────────────────────────────────────────

    const handleRefresh = async () => {
        if (loading || isSpinning || (isSuperAdmin && !selectedCompanyId)) {
            return;
        }

        setIsSpinning(true);

        try {
            await loadReport();
        } finally {
            setIsSpinning(false);
        }
    };

    // ─────────────────────────────────────────
    // Table Columns
    // ─────────────────────────────────────────

    const branchTableColumns = React.useMemo<ColumnDef<BranchRow>[]>(
        () => [
            {
                accessorKey: "name",
                header: "Branch",
                cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
            },
            ...BRANCH_COLUMNS.map((column) => ({
                id: column.label,
                accessorFn: column.get,
                header: column.label,
                cell: ({ getValue }: { getValue: () => unknown }) => getValue() as number,
                meta: { align: "right" as const },
            })),
        ],
        [],
    );

    const employeeTableColumns = React.useMemo<ColumnDef<EmployeeRow>[]>(
        () => [
            {
                accessorKey: "name",
                header: "Employee",
                cell: ({ row }) => {
                    const employee = row.original;

                    return (
                        <div className="flex items-center gap-2">
                            <UserAvatar user={employee} size="sm" />
                            <div>
                                <p className="font-medium">{employee.name}</p>
                                <p className="text-xs text-muted-foreground">
                                    {employee.employeeCode ?? "—"}
                                </p>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: "branchName",
                header: "Branch",
                cell: ({ row }) => (
                    <span className="text-muted-foreground">{row.original.branchName}</span>
                ),
            },
            ...EMPLOYEE_COLUMNS.map((column) => ({
                id: column.label,
                accessorFn: column.get,
                header: column.label,
                cell: ({ getValue }: { getValue: () => unknown }) => getValue() as number,
                meta: { align: "right" as const },
            })),
            {
                accessorKey: "attendancePercent",
                header: "Attendance",
                cell: ({ row }) => (
                    <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${percentClass(
                            row.original.attendancePercent,
                        )}`}
                    >
                        {row.original.attendancePercent}%
                    </span>
                ),
                meta: { align: "right" as const },
            },
        ],
        [],
    );

    // eslint-disable-next-line react-hooks/incompatible-library
    const branchTable = useReactTable({
        data: report?.byBranch ?? [],
        columns: branchTableColumns,
        state: { sorting: branchSorting },
        onSortingChange: setBranchSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    const employeeTable = useReactTable({
        data: report?.employees ?? [],
        columns: employeeTableColumns,
        state: { sorting: employeeSorting },
        onSortingChange: setEmployeeSorting,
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

    // ─────────────────────────────────────────
    // Summary Cards
    // ─────────────────────────────────────────

    const cards = report
        ? SUMMARY_CARD_CONFIG.map((card) => ({
              label: card.label,
              value: card.getValue(report.totals),
          }))
        : [];

    const employeePageCount = employeeTable.getPageCount();
    const employeePageIndex = employeeTable.getState().pagination.pageIndex;
    const employeePageSize = employeeTable.getState().pagination.pageSize;
    const totalEmployees = report?.employees.length ?? 0;

    // ─────────────────────────────────────────
    // UI
    // ─────────────────────────────────────────

    if (!canViewAttendanceReport) return null;

    return (
        <div className="space-y-4 p-1">
            {/* HEADER */}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    Monthly attendance summary, same rules as payroll
                </p>

                <Button
                    className="cursor-pointer"
                    variant="add"
                    size="sm"
                    onClick={handleRefresh}
                    disabled={isSpinning || loading || (isSuperAdmin && !selectedCompanyId)}
                >
                    <RefreshCw className={`mr-2 h-4 w-4 ${isSpinning ? "animate-spin" : ""}`} />
                    Refresh
                </Button>
            </div>

            {/* FILTERS */}

            <div className="flex flex-wrap items-center justify-end gap-2">
                {isSuperAdmin && (
                    <Select
                        value={selectedCompanyId}
                        onValueChange={handleCompanyChange}
                        disabled={companiesLoading}
                    >
                        <SelectTrigger className="w-full sm:w-[220px]">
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
                                <SelectItem
                                    className="cursor-pointer"
                                    key={company.id}
                                    value={company.id}
                                >
                                    {company.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                )}

                <Select value={String(month)} onValueChange={handleMonthChange}>
                    <SelectTrigger className="w-[145px]">
                        <SelectValue placeholder="Month" />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        {MONTHS.map((label, index) => (
                            <SelectItem key={label} value={String(index + 1)}>
                                {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select value={String(year)} onValueChange={handleYearChange}>
                    <SelectTrigger className="w-[100px]">
                        <SelectValue placeholder="Year" />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        {getYearOptions().map((value) => (
                            <SelectItem key={value} value={String(value)}>
                                {value}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Button
                    className="cursor-pointer"
                    variant="add"
                    onClick={handleExport}
                    disabled={!report || loading || (isSuperAdmin && !selectedCompanyId)}
                >
                    <FileSpreadsheet className="mr-2 h-4 w-4" />
                    Export Excel
                </Button>
            </div>

            {/* REPORT CONTENT */}

            {isSuperAdmin && !selectedCompanyId ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                    Select a company to view its attendance report.
                </div>
            ) : loading && !report ? (
                <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Loading report...
                </div>
            ) : !report ? (
                <div className="py-12 text-center text-muted-foreground">
                    No data available for this period.
                </div>
            ) : (
                <>
                    {/* SUMMARY CARDS */}

                    <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
                        {cards.map((card) => (
                            <Card key={card.label} className="p-3">
                                <p className="text-xs text-muted-foreground">{card.label}</p>
                                <p className="text-2xl font-bold">{card.value}</p>
                            </Card>
                        ))}
                    </div>

                    <div className="relative">
                        {/* REFRESH OVERLAY */}

                        {loading && (
                            <div className="absolute inset-0 z-10 flex items-start justify-center bg-background/60 pt-16 backdrop-blur-[1px]">
                                <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm shadow-sm">
                                    <RefreshCw className="h-4 w-4 animate-spin" />
                                    Refreshing report...
                                </div>
                            </div>
                        )}

                        {/* BRANCH SUMMARY */}

                        <div className="mb-6">
                            <h3 className="mb-2 text-sm font-medium">Branch-wise Summary</h3>

                            <div className="overflow-x-auto rounded border bg-card">
                                <Table>
                                    <TableHeader className="bg-muted">
                                        {branchTable.getHeaderGroups().map((headerGroup) => (
                                            <TableRow key={headerGroup.id}>
                                                {headerGroup.headers.map((header) => {
                                                    const align =
                                                        header.column.columnDef.meta &&
                                                        "align" in header.column.columnDef.meta
                                                            ? header.column.columnDef.meta.align
                                                            : "left";

                                                    return (
                                                        <TableHead
                                                            key={header.id}
                                                            className={
                                                                align === "right"
                                                                    ? "text-right"
                                                                    : ""
                                                            }
                                                        >
                                                            {header.isPlaceholder ? null : (
                                                                <div
                                                                    className={
                                                                        align === "right"
                                                                            ? "flex justify-end"
                                                                            : ""
                                                                    }
                                                                >
                                                                    <SortableHeader
                                                                        label={String(
                                                                            flexRender(
                                                                                header.column
                                                                                    .columnDef
                                                                                    .header,
                                                                                header.getContext(),
                                                                            ),
                                                                        )}
                                                                        sorted={header.column.getIsSorted()}
                                                                        onClick={
                                                                            header.column.getToggleSortingHandler() as (
                                                                                event: React.MouseEvent<HTMLButtonElement>,
                                                                            ) => void
                                                                        }
                                                                        align={
                                                                            align === "right"
                                                                                ? "right"
                                                                                : "left"
                                                                        }
                                                                    />
                                                                </div>
                                                            )}
                                                        </TableHead>
                                                    );
                                                })}
                                            </TableRow>
                                        ))}
                                    </TableHeader>

                                    <TableBody>
                                        {branchTable.getRowModel().rows.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={BRANCH_COLUMNS.length + 1}
                                                    className="py-6 text-center text-muted-foreground"
                                                >
                                                    No data
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            branchTable.getRowModel().rows.map((row) => (
                                                <TableRow key={row.id}>
                                                    {row.getVisibleCells().map((cell) => {
                                                        const align =
                                                            cell.column.columnDef.meta &&
                                                            "align" in cell.column.columnDef.meta
                                                                ? cell.column.columnDef.meta.align
                                                                : "left";

                                                        return (
                                                            <TableCell
                                                                key={cell.id}
                                                                className={
                                                                    align === "right"
                                                                        ? "text-right"
                                                                        : ""
                                                                }
                                                            >
                                                                {flexRender(
                                                                    cell.column.columnDef.cell,
                                                                    cell.getContext(),
                                                                )}
                                                            </TableCell>
                                                        );
                                                    })}
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>

                        {/* EMPLOYEE DETAILS */}

                        <div>
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-medium">Employee-wise Detail</h3>

                                <p className="text-xs text-muted-foreground">
                                    {totalEmployees} employees
                                </p>
                            </div>

                            <div className="overflow-x-auto rounded border bg-card">
                                <Table>
                                    <TableHeader className="bg-muted">
                                        {employeeTable.getHeaderGroups().map((headerGroup) => (
                                            <TableRow key={headerGroup.id}>
                                                {headerGroup.headers.map((header) => {
                                                    const align =
                                                        header.column.columnDef.meta &&
                                                        "align" in header.column.columnDef.meta
                                                            ? header.column.columnDef.meta.align
                                                            : "left";

                                                    return (
                                                        <TableHead
                                                            key={header.id}
                                                            className={
                                                                align === "right"
                                                                    ? "text-right"
                                                                    : ""
                                                            }
                                                        >
                                                            {header.isPlaceholder ? null : (
                                                                <div
                                                                    className={
                                                                        align === "right"
                                                                            ? "flex justify-end"
                                                                            : ""
                                                                    }
                                                                >
                                                                    <SortableHeader
                                                                        label={String(
                                                                            flexRender(
                                                                                header.column
                                                                                    .columnDef
                                                                                    .header,
                                                                                header.getContext(),
                                                                            ),
                                                                        )}
                                                                        sorted={header.column.getIsSorted()}
                                                                        onClick={
                                                                            header.column.getToggleSortingHandler() as (
                                                                                event: React.MouseEvent<HTMLButtonElement>,
                                                                            ) => void
                                                                        }
                                                                        align={
                                                                            align === "right"
                                                                                ? "right"
                                                                                : "left"
                                                                        }
                                                                    />
                                                                </div>
                                                            )}
                                                        </TableHead>
                                                    );
                                                })}
                                            </TableRow>
                                        ))}
                                    </TableHeader>

                                    <TableBody>
                                        {employeeTable.getRowModel().rows.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={EMPLOYEE_COLUMNS.length + 3}
                                                    className="py-6 text-center text-muted-foreground"
                                                >
                                                    No employees found
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            employeeTable.getRowModel().rows.map((row) => (
                                                <TableRow key={row.original.userId}>
                                                    {row.getVisibleCells().map((cell) => {
                                                        const align =
                                                            cell.column.columnDef.meta &&
                                                            "align" in cell.column.columnDef.meta
                                                                ? cell.column.columnDef.meta.align
                                                                : "left";

                                                        return (
                                                            <TableCell
                                                                key={cell.id}
                                                                className={
                                                                    align === "right"
                                                                        ? "text-right"
                                                                        : ""
                                                                }
                                                            >
                                                                {flexRender(
                                                                    cell.column.columnDef.cell,
                                                                    cell.getContext(),
                                                                )}
                                                            </TableCell>
                                                        );
                                                    })}
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>

                            {/* PAGINATION */}

                            {totalEmployees > 0 && (
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground">
                                            Rows per page
                                        </span>

                                        <Select
                                            value={String(employeePageSize)}
                                            onValueChange={(value) =>
                                                employeeTable.setPageSize(Number(value))
                                            }
                                        >
                                            <SelectTrigger className="h-8 w-[75px]">
                                                <SelectValue />
                                            </SelectTrigger>

                                            <SelectContent position="popper">
                                                {PAGE_SIZE_OPTIONS.map((size) => (
                                                    <SelectItem key={size} value={String(size)}>
                                                        {size}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>

                                        <span className="text-xs text-muted-foreground">
                                            Showing {employeePageIndex * employeePageSize + 1}–
                                            {Math.min(
                                                (employeePageIndex + 1) * employeePageSize,
                                                totalEmployees,
                                            )}{" "}
                                            of {totalEmployees}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground">
                                            Page {employeePageIndex + 1} of {employeePageCount}
                                        </span>

                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8"
                                            onClick={() => employeeTable.previousPage()}
                                            disabled={!employeeTable.getCanPreviousPage()}
                                        >
                                            Previous
                                        </Button>

                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8"
                                            onClick={() => employeeTable.nextPage()}
                                            disabled={!employeeTable.getCanNextPage()}
                                        >
                                            Next
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default AttendanceReport;
