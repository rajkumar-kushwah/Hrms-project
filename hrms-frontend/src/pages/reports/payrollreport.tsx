import React from "react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type Column,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    FileSpreadsheet,
    RefreshCw,
    Search,
    X,
} from "lucide-react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

import { getMonthlyPayrollReport } from "@/services/payrollreport.service";
import { getCompanies } from "@/services/company.service";
import { useAuthStore } from "@/store/auth.store";
import { isSuperAdminRole, canViewModule } from "@/utilis/roleUtils";
import UserAvatar from "../common/UserAvatar";

// TYPES

type PayrollStatus = "DRAFT" | "CONFIRMED" | "PAID";

interface GroupTotals {
    id: string | null;
    name: string;
    employeeCount: number;
    totalGross: number;
    totalEarned: number;
    totalDeduction: number;
    totalperDaySalary: number;
    totalNet: number;
}

interface EmployeeRow {
    id: string;
    userId: string;
    name: string;
    profilePhoto: string | null;
    profilePhotoId: string | null;
    employeeCode: string | null;
    branchName: string;
    categoryName: string;
    gross: number;
    earned: number;
    deduction: number;
    perDaySalary: number;
    net: number;
    status: PayrollStatus;
}

interface Report {
    month: number;
    year: number;
    totals: {
        employeeCount: number;
        totalGross: number;
        totalEarned: number;
        totalDeduction: number;
        totalperDaySalary: number;
        totalNet: number;
        draftCount: number;
        confirmedCount: number;
        paidCount: number;
    };
    byBranch: GroupTotals[];
    byCategory: GroupTotals[];
    employees: EmployeeRow[];
}

interface CompanyOption {
    id: string;
    name: string;
}

interface SummaryCard {
    title: string;
    value: string | number;
    className?: string;
}

// CONSTANTS

const MODULE_NAME = "payroll_report";
const PAGE_SIZE = 10;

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
].map((label, index) => ({
    value: index + 1,
    label,
}));

const getYearOptions = () => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, index) => currentYear - index);
};

const formatCurrency = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;

const sumBy = <T,>(items: T[], getValue: (item: T) => number) =>
    Number(items.reduce((total, item) => total + getValue(item), 0).toFixed(2));

const fitColumns = (rows: Record<string, string | number>[]) => {
    if (!rows.length) return [];

    return Object.keys(rows[0]).map((key) => ({
        wch: Math.max(key.length, ...rows.map((row) => String(row[key] ?? "").length)) + 2,
    }));
};

// TABLE STYLES

const TABLE_HEADER_CLASS =
    "h-10 whitespace-nowrap border-b border-white/10 bg-[#26312b] px-3 text-left text-xs font-semibold text-white";

const TABLE_CELL_CLASS =
    "whitespace-nowrap border-b border-border/60 px-3 py-2.5 text-left align-middle text-sm";

// STATUS

const STATUS_CLASSES: Record<PayrollStatus, string> = {
    DRAFT: "bg-gray-200 text-gray-700",
    CONFIRMED: "bg-yellow-100 text-yellow-700",
    PAID: "bg-green-100 text-green-700",
};

const StatusBadge = ({ status }: { status: PayrollStatus }) => (
    <span
        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_CLASSES[status]}`}
    >
        {status}
    </span>
);

// SORTABLE HEADER

const SortableHeader = <TData, TValue = unknown>({
    column,
    label,
}: {
    column: Column<TData, TValue>;
    label: string;
}) => {
    const sorted = column.getIsSorted();

    return (
        <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto justify-start gap-1 rounded-none px-0 py-0 text-left text-xs font-semibold text-white hover:bg-transparent hover:text-white"
            onClick={() => column.toggleSorting(sorted === "asc")}
        >
            {label}

            {sorted === "asc" ? (
                <ArrowUp className="h-3.5 w-3.5 shrink-0" />
            ) : sorted === "desc" ? (
                <ArrowDown className="h-3.5 w-3.5 shrink-0" />
            ) : (
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
            )}
        </Button>
    );
};

// TABLE COLUMNS

const BRANCH_COLUMNS: ColumnDef<GroupTotals>[] = [
    {
        accessorKey: "name",
        header: ({ column }) => <SortableHeader column={column} label="Name" />,
        cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
        accessorKey: "employeeCount",
        header: ({ column }) => <SortableHeader column={column} label="Employees" />,
        cell: ({ row }) => row.original.employeeCount,
    },
    {
        accessorKey: "totalGross",
        header: ({ column }) => <SortableHeader column={column} label="Gross" />,
        cell: ({ row }) => formatCurrency(row.original.totalGross),
    },
    {
        accessorKey: "totalEarned",
        header: ({ column }) => <SortableHeader column={column} label="Earned" />,
        cell: ({ row }) => formatCurrency(row.original.totalEarned),
    },
    {
        accessorKey: "totalDeduction",
        header: ({ column }) => <SortableHeader column={column} label="Deduction" />,
        cell: ({ row }) => (
            <span className="font-medium text-red-600">
                {formatCurrency(row.original.totalDeduction)}
            </span>
        ),
    },
    {
        accessorKey: "totalNet",
        header: ({ column }) => <SortableHeader column={column} label="Net Payable" />,
        cell: ({ row }) => (
            <span className="font-semibold text-green-600">
                {formatCurrency(row.original.totalNet)}
            </span>
        ),
    },
];

const EMPLOYEE_COLUMNS: ColumnDef<EmployeeRow>[] = [
    {
        accessorKey: "name",
        header: ({ column }) => <SortableHeader column={column} label="Employee" />,
        cell: ({ row }) => {
            const employee = row.original;

            return (
                <div className="flex min-w-[190px] items-center gap-2.5">
                    <UserAvatar user={employee} size="sm" />
                    <div className="min-w-0">
                        <p className="whitespace-nowrap font-medium">{employee.name}</p>
                        <p className="text-xs text-muted-foreground">
                            {employee.employeeCode || "-"}
                        </p>
                    </div>
                </div>
            );
        },
    },
    {
        accessorKey: "branchName",
        header: ({ column }) => <SortableHeader column={column} label="Branch" />,
        cell: ({ row }) => <span className="text-muted-foreground">{row.original.branchName}</span>,
    },
    {
        accessorKey: "categoryName",
        header: ({ column }) => <SortableHeader column={column} label="Category" />,
        cell: ({ row }) => (
            <span className="text-muted-foreground">{row.original.categoryName}</span>
        ),
    },
    {
        accessorKey: "gross",
        header: ({ column }) => <SortableHeader column={column} label="Gross" />,
        cell: ({ row }) => formatCurrency(row.original.gross),
    },
    {
        accessorKey: "earned",
        header: ({ column }) => <SortableHeader column={column} label="Earned" />,
        cell: ({ row }) => formatCurrency(row.original.earned),
    },
    {
        accessorKey: "perDaySalary",
        header: ({ column }) => <SortableHeader column={column} label="Per Day Salary" />,
        cell: ({ row }) => (
            <span className="font-medium text-green-600">
                {formatCurrency(row.original.perDaySalary)}
            </span>
        ),
    },
    {
        accessorKey: "deduction",
        header: ({ column }) => <SortableHeader column={column} label="Deduction" />,
        cell: ({ row }) => (
            <span className="font-medium text-red-600">
                {formatCurrency(row.original.deduction)}
            </span>
        ),
    },
    {
        accessorKey: "net",
        header: ({ column }) => <SortableHeader column={column} label="Net" />,
        cell: ({ row }) => (
            <span className="font-semibold text-green-600">{formatCurrency(row.original.net)}</span>
        ),
    },
    {
        accessorKey: "status",
        header: ({ column }) => <SortableHeader column={column} label="Status" />,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
];

// PAGE

const PayrollReport = () => {
    const currentDate = new Date();
    const user = useAuthStore((state) => state.user);

    const canViewPayrollReport = canViewModule(user, MODULE_NAME);
    const isSuperAdmin = isSuperAdminRole(user);

    const [month, setMonth] = React.useState(currentDate.getMonth() + 1);
    const [year, setYear] = React.useState(currentDate.getFullYear());

    const [report, setReport] = React.useState<Report | null>(null);
    const [loading, setLoading] = React.useState(true);

    const [companies, setCompanies] = React.useState<CompanyOption[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [companiesLoading, setCompaniesLoading] = React.useState(false);

    const [search, setSearch] = React.useState("");
    const [branchSorting, setBranchSorting] = React.useState<SortingState>([]);
    const [employeeSorting, setEmployeeSorting] = React.useState<SortingState>([]);

    const requestIdRef = React.useRef(0);

    // LOAD COMPANIES

    React.useEffect(() => {
        if (!canViewPayrollReport || !isSuperAdmin) return;

        let cancelled = false;

        const loadCompanies = async () => {
            setCompaniesLoading(true);

            try {
                const response = await getCompanies();
                const companyList: CompanyOption[] = response.data.data ?? [];

                if (!cancelled) {
                    setCompanies(companyList);
                    setSelectedCompanyId((current) =>
                        companyList.some((company) => company.id === current) ? current : "",
                    );
                }
            } catch {
                if (!cancelled) {
                    toast.error("Failed to load companies");
                    setCompanies([]);
                    setSelectedCompanyId("");
                }
            } finally {
                if (!cancelled) setCompaniesLoading(false);
            }
        };

        void loadCompanies();

        return () => {
            cancelled = true;
        };
    }, [canViewPayrollReport, isSuperAdmin]);

    // LOAD REPORT

    const loadReport = React.useCallback(async () => {
        const requestId = ++requestIdRef.current;

        if (!canViewPayrollReport || (isSuperAdmin && !selectedCompanyId)) {
            setReport(null);
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const response = await getMonthlyPayrollReport(
                month,
                year,
                isSuperAdmin ? selectedCompanyId : undefined,
            );

            if (requestId === requestIdRef.current) {
                setReport(response.data.data ?? response.data);
            }
        } catch {
            if (requestId === requestIdRef.current) {
                toast.error("Failed to load payroll report");
                setReport(null);
            }
        } finally {
            if (requestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [canViewPayrollReport, isSuperAdmin, selectedCompanyId, month, year]);

    React.useEffect(() => {
        if (canViewPayrollReport) {
            void loadReport();
        }
    }, [canViewPayrollReport, loadReport]);

    // FILTER EMPLOYEES

    const filteredEmployees = React.useMemo(() => {
        if (!report) return [];

        const searchValue = search.trim().toLowerCase();

        if (!searchValue) return report.employees;

        return report.employees.filter(
            (employee) =>
                employee.name.toLowerCase().includes(searchValue) ||
                (employee.employeeCode ?? "").toLowerCase().includes(searchValue),
        );
    }, [report, search]);

    // TANSTACK TABLES

    // eslint-disable-next-line react-hooks/incompatible-library
    const branchTable = useReactTable({
        data: report?.byBranch ?? [],
        columns: BRANCH_COLUMNS,
        state: { sorting: branchSorting },
        onSortingChange: setBranchSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    
    const employeeTable = useReactTable({
        data: filteredEmployees,
        columns: EMPLOYEE_COLUMNS,
        state: { sorting: employeeSorting },
        onSortingChange: setEmployeeSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: {
            pagination: {
                pageSize: PAGE_SIZE,
                pageIndex: 0,
            },
        },
    });

    // SUMMARY DATA

    const summaryCards: SummaryCard[] = report
        ? [
              { title: "Employees", value: report.totals.employeeCount },
              { title: "Total Gross", value: formatCurrency(report.totals.totalGross) },
              { title: "Total Earned", value: formatCurrency(report.totals.totalEarned) },
              {
                  title: "Total Deduction",
                  value: formatCurrency(report.totals.totalDeduction),
                  className: "text-red-600",
              },
              {
                  title: "Total Disbursed",
                  value: formatCurrency(report.totals.totalNet),
                  className: "text-green-600",
              },
          ]
        : [];

    const payrollStatuses: { status: PayrollStatus; count: number }[] = report
        ? [
              { status: "DRAFT", count: report.totals.draftCount },
              { status: "CONFIRMED", count: report.totals.confirmedCount },
              { status: "PAID", count: report.totals.paidCount },
          ]
        : [];

    // EXPORT EXCEL

    const handleExport = async () => {
        if (!canViewPayrollReport || !report) return;

        try {
            const XLSX = await import("xlsx");
            const workbook = XLSX.utils.book_new();

            const makeSheet = (rows: Record<string, string | number>[]) => {
                const worksheet = XLSX.utils.json_to_sheet(rows);
                worksheet["!cols"] = fitColumns(rows);
                return worksheet;
            };

            const groupRows = (rows: GroupTotals[]) => [
                ...rows.map((row) => ({
                    Name: row.name,
                    Employees: row.employeeCount,
                    Gross: row.totalGross,
                    Earned: row.totalEarned,
                    Deduction: row.totalDeduction,
                    PerDaySalary: row.totalperDaySalary,
                    "Net Payable": row.totalNet,
                })),
                {
                    Name: "TOTAL",
                    Employees: sumBy(rows, (row) => row.employeeCount),
                    Gross: sumBy(rows, (row) => row.totalGross),
                    Earned: sumBy(rows, (row) => row.totalEarned),
                    Deduction: sumBy(rows, (row) => row.totalDeduction),
                    PerDaySalary: sumBy(rows, (row) => row.totalperDaySalary),
                    "Net Payable": sumBy(rows, (row) => row.totalNet),
                },
            ];

            const sortedEmployees = [...report.employees].sort(
                (a, b) =>
                    a.branchName.localeCompare(b.branchName) ||
                    a.categoryName.localeCompare(b.categoryName) ||
                    a.name.localeCompare(b.name),
            );

            const employeeRows = [
                ...sortedEmployees.map((employee) => ({
                    Code: employee.employeeCode ?? "",
                    Name: employee.name,
                    Branch: employee.branchName,
                    Category: employee.categoryName,
                    Gross: employee.gross,
                    Earned: employee.earned,
                    Deduction: employee.deduction,
                    PerDaySalary: employee.perDaySalary,
                    "Net Payable": employee.net,
                    Status: employee.status,
                })),
                {
                    Code: "",
                    Name: "TOTAL",
                    Branch: "",
                    Category: "",
                    Gross: sumBy(sortedEmployees, (employee) => employee.gross),
                    Earned: sumBy(sortedEmployees, (employee) => employee.earned),
                    Deduction: sumBy(sortedEmployees, (employee) => employee.deduction),
                    PerDaySalary: sumBy(sortedEmployees, (employee) => employee.perDaySalary),
                    "Net Payable": sumBy(sortedEmployees, (employee) => employee.net),
                    Status: "",
                },
            ];

            const detailHeader = [
                "Branch / Employee",
                "Code",
                "Category",
                "Gross",
                "Earned",
                "Deduction",
                "PerDaySalary",
                "Net Payable",
            ];

            const detailRows: (string | number)[][] = [detailHeader];

            const branchNames = [
                ...new Set(sortedEmployees.map((employee) => employee.branchName)),
            ];

            for (const branchName of branchNames) {
                const members = sortedEmployees.filter(
                    (employee) => employee.branchName === branchName,
                );

                detailRows.push([branchName.toUpperCase(), "", "", "", "", "", "", ""]);

                members.forEach((employee) => {
                    detailRows.push([
                        `   ${employee.name}`,
                        employee.employeeCode ?? "",
                        employee.categoryName,
                        employee.gross,
                        employee.earned,
                        employee.deduction,
                        employee.perDaySalary,
                        employee.net,
                    ]);
                });

                detailRows.push([
                    `Branch Total (${members.length} employees)`,
                    "",
                    "",
                    sumBy(members, (employee) => employee.gross),
                    sumBy(members, (employee) => employee.earned),
                    sumBy(members, (employee) => employee.deduction),
                    sumBy(members, (employee) => employee.perDaySalary),
                    sumBy(members, (employee) => employee.net),
                ]);

                detailRows.push(["", "", "", "", "", "", "", ""]);
            }

            detailRows.push([
                `GRAND TOTAL (${sortedEmployees.length} employees)`,
                "",
                "",
                sumBy(sortedEmployees, (employee) => employee.gross),
                sumBy(sortedEmployees, (employee) => employee.earned),
                sumBy(sortedEmployees, (employee) => employee.deduction),
                sumBy(sortedEmployees, (employee) => employee.perDaySalary),
                sumBy(sortedEmployees, (employee) => employee.net),
            ]);

            const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);

            detailSheet["!cols"] = detailHeader.map((header, index) => ({
                wch:
                    Math.max(
                        header.length,
                        ...detailRows.map((row) => String(row[index] ?? "").length),
                    ) + 2,
            }));

            XLSX.utils.book_append_sheet(workbook, detailSheet, "Branch-wise Detail");
            XLSX.utils.book_append_sheet(
                workbook,
                makeSheet(groupRows(report.byBranch)),
                "By Branch",
            );
            XLSX.utils.book_append_sheet(workbook, makeSheet(employeeRows), "Employees");

            XLSX.writeFile(workbook, `payroll-report-${month}-${year}.xlsx`);
            toast.success("Payroll report exported successfully.");
        } catch {
            toast.error("Failed to export payroll report.");
        }
    };

    // FILTER ACTIONS

    const clearFilters = () => {
        setSearch("");
        employeeTable.setPageIndex(0);
    };

    const hasActiveFilters = search.trim() !== "";

    // PERMISSION

    if (!canViewPayrollReport) return null;

    // UI

    return (
        <div className="w-full space-y-5">
            {/* HEADER */}

            <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                    Monthly payroll summary — view and export only
                </p>

                <div className="flex flex-wrap items-center gap-2">
                    {isSuperAdmin && (
                        <Select
                            value={selectedCompanyId}
                            onValueChange={setSelectedCompanyId}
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

                    <Select
                        value={String(month)}
                        onValueChange={(value) => setMonth(Number(value))}
                    >
                        <SelectTrigger className="h-9 w-[135px]">
                            <SelectValue placeholder="Month" />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            {MONTHS.map((item) => (
                                <SelectItem key={item.value} value={String(item.value)}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
                        <SelectTrigger className="h-9 w-[100px]">
                            <SelectValue placeholder="Year" />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            {getYearOptions().map((item) => (
                                <SelectItem key={item} value={String(item)}>
                                    {item}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Button
                        variant="add"
                        className="h-9"
                        onClick={handleExport}
                        disabled={!report || loading}
                    >
                        <FileSpreadsheet className="mr-2 h-4 w-4" />
                        Export Excel
                    </Button>
                </div>
            </div>

            {/* REPORT STATES */}

            {isSuperAdmin && !selectedCompanyId ? (
                <div className="flex min-h-[300px] items-center justify-center rounded-lg border bg-card text-sm text-muted-foreground">
                    Please select a company to view the payroll report.
                </div>
            ) : loading && !report ? (
                <div className="flex min-h-[300px] items-center justify-center rounded-lg border bg-card">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Loading report...
                    </div>
                </div>
            ) : !report ? (
                <div className="flex min-h-[300px] items-center justify-center rounded-lg border bg-card text-sm text-muted-foreground">
                    No data available for this period.
                </div>
            ) : (
                <>
                    {/* SUMMARY CARDS */}

                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                        {summaryCards.map((item) => (
                            <Card key={item.title} className="p-4">
                                <p className="text-xs font-medium text-muted-foreground">
                                    {item.title}
                                </p>

                                <p
                                    className={`mt-1 text-xl font-bold tracking-tight ${item.className ?? ""}`}
                                >
                                    {item.value}
                                </p>
                            </Card>
                        ))}
                    </div>

                    {/* PAYROLL STATUS */}

                    <div className="p-3">
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                            <span className="text-xs font-semibold text-muted-foreground">
                                Payroll Status
                            </span>

                            {payrollStatuses.map((item) => (
                                <span key={item.status} className="flex items-center gap-2 text-sm">
                                    <StatusBadge status={item.status} />
                                    <span className="font-medium">{item.count}</span>
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* BRANCH SUMMARY */}

                    <section>
                        <div className="mb-2">
                            <h3 className="text-sm font-semibold">Branch-wise Summary</h3>
                            <p className="text-xs text-muted-foreground">
                                Payroll totals grouped by branch
                            </p>
                        </div>

                        <div className="overflow-hidden rounded-lg border bg-card">
                            <div className="overflow-x-auto">
                                <Table className="min-w-[750px]">
                                    <TableHeader>
                                        {branchTable.getHeaderGroups().map((headerGroup) => (
                                            <TableRow
                                                key={headerGroup.id}
                                                className="hover:bg-transparent"
                                            >
                                                {headerGroup.headers.map((header) => (
                                                    <TableHead
                                                        key={header.id}
                                                        className={TABLE_HEADER_CLASS}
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
                                        {branchTable.getRowModel().rows.length ? (
                                            branchTable.getRowModel().rows.map((row) => (
                                                <TableRow
                                                    key={row.id}
                                                    className="bg-background transition-colors hover:bg-muted/50"
                                                >
                                                    {row.getVisibleCells().map((cell) => (
                                                        <TableCell
                                                            key={cell.id}
                                                            className={TABLE_CELL_CLASS}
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
                                                    colSpan={BRANCH_COLUMNS.length}
                                                    className="py-8 text-center text-sm text-muted-foreground"
                                                >
                                                    No data
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    </section>

                    {/* EMPLOYEE DETAILS */}

                    <section>
                        <div className="mb-2">
                            <h3 className="text-sm font-semibold">Employee-wise Detail</h3>
                            <p className="text-xs text-muted-foreground">
                                Individual employee payroll details
                            </p>
                        </div>

                        {/* SEARCH */}

                        <div className="mb-3 flex flex-wrap gap-2 rounded-lg border bg-card p-3 sm:items-center">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                <Input
                                    value={search}
                                    onChange={(event) => {
                                        setSearch(event.target.value);
                                        employeeTable.setPageIndex(0);
                                    }}
                                    placeholder="Search employee name or code..."
                                    className="h-9 w-full pl-9 sm:w-[300px]"
                                />
                            </div>

                            <Button
                                type="button"
                                variant="add"
                                className="h-9"
                                onClick={clearFilters}
                                disabled={!hasActiveFilters}
                            >
                                <X className="mr-2 h-4 w-4" />
                                Clear
                            </Button>
                        </div>

                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-xs text-muted-foreground">
                                Showing {filteredEmployees.length} of {report.employees.length}{" "}
                                employees
                            </p>
                        </div>

                        {/* EMPLOYEE TABLE */}

                        <div className="overflow-hidden rounded-lg border bg-card">
                            <div className="overflow-x-auto">
                                <Table className="min-w-[1100px]">
                                    <TableHeader>
                                        {employeeTable.getHeaderGroups().map((headerGroup) => (
                                            <TableRow
                                                key={headerGroup.id}
                                                className="hover:bg-transparent"
                                            >
                                                {headerGroup.headers.map((header) => (
                                                    <TableHead
                                                        key={header.id}
                                                        className={TABLE_HEADER_CLASS}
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
                                        {employeeTable.getRowModel().rows.length ? (
                                            employeeTable.getRowModel().rows.map((row) => (
                                                <TableRow
                                                    key={row.original.userId}
                                                    className="bg-background transition-colors hover:bg-muted/50"
                                                >
                                                    {row.getVisibleCells().map((cell) => (
                                                        <TableCell
                                                            key={cell.id}
                                                            className={TABLE_CELL_CLASS}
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
                                                    colSpan={EMPLOYEE_COLUMNS.length}
                                                    className="py-8 text-center text-sm text-muted-foreground"
                                                >
                                                    {report.employees.length === 0
                                                        ? "No employees found"
                                                        : "No employees match your search"}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>

                        {/* PAGINATION */}

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-muted-foreground">
                                Page {employeeTable.getState().pagination.pageIndex + 1} of{" "}
                                {Math.max(employeeTable.getPageCount(), 1)}
                            </p>

                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => employeeTable.previousPage()}
                                    disabled={!employeeTable.getCanPreviousPage()}
                                >
                                    <ChevronLeft className="mr-1 h-4 w-4" />
                                    Previous
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => employeeTable.nextPage()}
                                    disabled={!employeeTable.getCanNextPage()}
                                >
                                    Next
                                    <ChevronRight className="ml-1 h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </section>
                </>
            )}
        </div>
    );
};

export default PayrollReport;
