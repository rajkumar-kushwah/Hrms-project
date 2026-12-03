import React from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowUpDown, Loader2 } from "lucide-react";

import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type PaginationState,
    type SortingState,
} from "@tanstack/react-table";

import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import { getMonthlyAttendanceSheet } from "@/services/attendance.service";
import { getCompanies } from "@/services/company.service";
import { useAuthStore } from "@/store/auth.store";
import { canViewModule, isSuperAdminRole } from "@/utilis/roleUtils";
import UserAvatar from "../common/UserAvatar";

// --------------------------------------------------
// Types
// --------------------------------------------------

type DayStatus =
    | "Present"
    | "Late"
    | "Half-day"
    | "Absent"
    | "Week Off"
    | "Holiday"
    | "Paid Leave"
    | "Unpaid Leave"
    | "Future";

interface SheetEmployee {
    id: string;
    userId: string;
    name: string;
    profilePhoto?: string | null;
    profilePhotoId?: string | null;
    employeeCode: string | null;
    branchName: string | null;
    days: DayStatus[];
}

interface MyAttendanceRecord {
    id: string;
    userId: string;
    date: string;
    status: string;
    holidayName?: string;
}

interface SheetResponse {
    month: number;
    year: number;
    employees: SheetEmployee[];
}

interface CompanyOption {
    id: string;
    name: string;
}

interface ApiError {
    response?: {
        data?: {
            message?: string;
        };
    };
    message?: string;
}

interface AttendanceTotals {
    present: number;
    halfDay: number;
    absent: number;
    weekOff: number;
    paidLeave: number;
    unpaidLeave: number;
    unpaidDays: number;
}

// --------------------------------------------------
// Constants
// --------------------------------------------------

const MODULE_NAME = "attendance";

const CELL: Record<DayStatus, { code: string; cls: string }> = {
    Present: {
        code: "P",
        cls: "bg-green-100 text-green-700",
    },
    Late: {
        code: "LT",
        cls: "bg-yellow-100 text-yellow-700",
    },
    "Half-day": {
        code: "HD",
        cls: "bg-orange-100 text-orange-700",
    },
    Absent: {
        code: "A",
        cls: "bg-red-100 text-red-700",
    },
    "Week Off": {
        code: "W",
        cls: "bg-gray-100 text-gray-600",
    },
    Holiday: {
        code: "H",
        cls: "bg-purple-100 text-purple-700",
    },
    "Paid Leave": {
        code: "PL",
        cls: "bg-blue-100 text-blue-700",
    },
    "Unpaid Leave": {
        code: "UL",
        cls: "bg-rose-100 text-rose-700",
    },
    Future: {
        code: "–",
        cls: "text-muted-foreground",
    },
};

const LEGEND = (Object.keys(CELL) as DayStatus[]).filter((status) => status !== "Future");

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

const WEEKDAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

const STATUS_MAP: Record<string, DayStatus> = {
    Present: "Present",
    Late: "Late",
    "Half-day": "Half-day",
    Absent: "Absent",
    "Week Off": "Week Off",
    Holiday: "Holiday",
    "Paid Leave": "Paid Leave",
    "Unpaid Leave": "Unpaid Leave",
};

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getErrorMessage = (error: unknown, fallback: string): string => {
    const apiError = error as ApiError;

    return apiError.response?.data?.message ?? apiError.message ?? fallback;
};

const summarize = (days: DayStatus[]): AttendanceTotals => {
    const count = (status: DayStatus) => days.filter((day) => day === status).length;

    const halfDay = count("Half-day");
    const absent = count("Absent");
    const unpaidLeave = count("Unpaid Leave");

    return {
        present: count("Present") + count("Late"),
        halfDay,
        absent,
        weekOff: count("Week Off"),
        paidLeave: count("Paid Leave"),
        unpaidLeave,
        unpaidDays: absent + unpaidLeave + halfDay * 0.5,
    };
};

const getInitialMyAttendanceDays = (month: number, year: number): DayStatus[] => {
    const daysInMonth = new Date(year, month, 0).getDate();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return Array.from({ length: daysInMonth }, (_, index) => {
        const currentDate = new Date(year, month - 1, index + 1);

        return currentDate > today ? "Future" : "Absent";
    });
};

// --------------------------------------------------
// Component
// --------------------------------------------------

const MonthlySheet = () => {
    const navigate = useNavigate();
    const today = new Date();

    const user = useAuthStore((state) => state.user);

    // PBAC
    const canViewAttendance = canViewModule(user, MODULE_NAME);
    const isSuperAdmin = isSuperAdminRole(user);

    // Filters
    const [month, setMonth] = React.useState(today.getMonth() + 1);
    const [year, setYear] = React.useState(today.getFullYear());
    const [search, setSearch] = React.useState("");

    // Company
    const [companies, setCompanies] = React.useState<CompanyOption[]>([]);
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [companiesLoading, setCompaniesLoading] = React.useState(false);

    // Attendance
    const [data, setData] = React.useState<SheetResponse | MyAttendanceRecord[] | null>(null);

    const [loading, setLoading] = React.useState(true);

    // Sorting
    const [sorting, setSorting] = React.useState<SortingState>([]);

    // Pagination
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    // --------------------------------------------------
    // Fetch companies for Super Admin
    // --------------------------------------------------

    React.useEffect(() => {
        if (!canViewAttendance || !isSuperAdmin) {
            setCompanies([]);
            setSelectedCompanyId("");
            setCompaniesLoading(false);
            return;
        }

        let cancelled = false;

        const loadCompanies = async () => {
            setCompaniesLoading(true);

            try {
                const response = await getCompanies();

                const companyList: CompanyOption[] = response.data.data ?? [];

                if (cancelled) return;

                setCompanies(companyList);
                setSelectedCompanyId("");
            } catch (error: unknown) {
                if (!cancelled) {
                    setCompanies([]);
                    setSelectedCompanyId("");

                    toast.error(getErrorMessage(error, "Failed to load companies"));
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
    }, [canViewAttendance, isSuperAdmin]);

    // --------------------------------------------------
    // Fetch monthly attendance
    // --------------------------------------------------

    React.useEffect(() => {
        let cancelled = false;

        const loadAttendance = async () => {
            if (!canViewAttendance) {
                setData(null);
                setLoading(false);
                return;
            }

            if (isSuperAdmin && !selectedCompanyId) {
                setData(null);
                setLoading(false);
                return;
            }

            setLoading(true);

            try {
                const response = await getMonthlyAttendanceSheet(
                    month,
                    year,
                    isSuperAdmin ? selectedCompanyId : undefined,
                );

                if (!cancelled) {
                    setData(response.data.data);
                }
            } catch (error: unknown) {
                if (!cancelled) {
                    setData(null);

                    toast.error(getErrorMessage(error, "Failed to load monthly sheet"));
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        if (isSuperAdmin && companiesLoading) {
            setLoading(true);

            return () => {
                cancelled = true;
            };
        }

        void loadAttendance();

        return () => {
            cancelled = true;
        };
    }, [canViewAttendance, month, year, isSuperAdmin, selectedCompanyId, companiesLoading]);

    // --------------------------------------------------
    // Reset pagination on filter changes
    // --------------------------------------------------

    React.useEffect(() => {
        setPagination((previous) => ({
            ...previous,
            pageIndex: 0,
        }));
    }, [search, month, year, selectedCompanyId]);

    // --------------------------------------------------
    // Prepare employees
    // --------------------------------------------------

    const employees = React.useMemo<SheetEmployee[]>(() => {
        let list: SheetEmployee[] = [];

        if (Array.isArray(data)) {
            const records = data as MyAttendanceRecord[];

            const days = getInitialMyAttendanceDays(month, year);

            for (const record of records) {
                const recordDate = new Date(record.date);

                if (recordDate.getMonth() !== month - 1 || recordDate.getFullYear() !== year) {
                    continue;
                }

                const dayIndex = recordDate.getDate() - 1;

                if (dayIndex >= 0 && dayIndex < days.length) {
                    days[dayIndex] = STATUS_MAP[record.status] ?? "Absent";
                }
            }

            const firstRecord = records[0];

            if (firstRecord) {
                list = [
                    {
                        id: firstRecord.userId,
                        userId: firstRecord.userId,
                        name: "My Attendance",
                        profilePhoto: null,
                        profilePhotoId: null,
                        employeeCode: null,
                        branchName: null,
                        days,
                    },
                ];
            }
        } else {
            list = data?.employees ?? [];
        }

        const query = search.trim().toLowerCase();

        if (!query) return list;

        return list.filter(
            (employee) =>
                employee.name.toLowerCase().includes(query) ||
                (employee.employeeCode ?? "").toLowerCase().includes(query) ||
                (employee.branchName ?? "").toLowerCase().includes(query),
        );
    }, [data, search, month, year]);

    // --------------------------------------------------
    // Dynamic day numbers
    // --------------------------------------------------

    const daysInMonth = new Date(year, month, 0).getDate();

    const dayNumbers = React.useMemo(
        () => Array.from({ length: daysInMonth }, (_, index) => index + 1),
        [daysInMonth],
    );

    // --------------------------------------------------
    // Dynamic columns
    // --------------------------------------------------

    const columns = React.useMemo<ColumnDef<SheetEmployee>[]>(() => {
        const employeeColumn: ColumnDef<SheetEmployee> = {
            id: "employee",
            accessorFn: (row) => row.name,
            header: ({ column }) => (
                <button
                    type="button"
                    className="flex items-center gap-1 font-medium"
                    onClick={column.getToggleSortingHandler()}
                >
                    Employee
                    <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
            ),
            cell: ({ row }) => {
                const employee = row.original;

                return (
                    <div className="flex min-w-48 items-center gap-2">
                        <UserAvatar user={employee} size="sm" />

                        <div className="min-w-0">
                            <p className="truncate font-medium">{employee.name}</p>

                            <p className="truncate text-xs text-muted-foreground">
                                {employee.employeeCode ?? "—"}
                                {employee.branchName ? ` · ${employee.branchName}` : ""}
                            </p>
                        </div>
                    </div>
                );
            },
            enableSorting: true,
        };

        const employeeCodeColumn: ColumnDef<SheetEmployee> = {
            id: "employeeCode",
            accessorFn: (row) => row.employeeCode ?? "",
            header: ({ column }) => (
                <button
                    type="button"
                    className="flex items-center justify-center gap-1"
                    onClick={column.getToggleSortingHandler()}
                >
                    Code
                    <ArrowUpDown className="h-3 w-3" />
                </button>
            ),
            enableSorting: true,
        };

        const branchColumn: ColumnDef<SheetEmployee> = {
            id: "branchName",
            accessorFn: (row) => row.branchName ?? "",
            header: ({ column }) => (
                <button
                    type="button"
                    className="flex items-center justify-center gap-1"
                    onClick={column.getToggleSortingHandler()}
                >
                    Branch
                    <ArrowUpDown className="h-3 w-3" />
                </button>
            ),
            enableSorting: true,
        };

        const dailyColumns: ColumnDef<SheetEmployee>[] = dayNumbers.map((day) => ({
            id: `day-${day}`,
            accessorFn: (row) => row.days[day - 1] ?? "Future",
            header: () => (
                <div className="text-center">
                    <div>{day}</div>
                    <div className="text-[10px] font-normal">
                        {WEEKDAY_LETTER[new Date(year, month - 1, day).getDay()]}
                    </div>
                </div>
            ),
            cell: ({ row }) => {
                const status = row.original.days[day - 1] ?? "Future";

                const cell = CELL[status];

                return (
                    <div
                        title={`${day} ${MONTHS[month - 1]} · ${status}`}
                        className={`mx-auto flex h-7 w-7 items-center justify-center rounded text-[11px] font-medium ${cell.cls}`}
                    >
                        {cell.code}
                    </div>
                );
            },
            enableSorting: false,
        }));

        const totalColumns: {
            id: string;
            title: string;
            accessor: (totals: AttendanceTotals) => number;
            className?: string;
        }[] = [
            {
                id: "present",
                title: "P",
                accessor: (totals) => totals.present,
            },
            {
                id: "halfDay",
                title: "HD",
                accessor: (totals) => totals.halfDay,
            },
            {
                id: "absent",
                title: "A",
                accessor: (totals) => totals.absent,
            },
            {
                id: "paidLeave",
                title: "PL",
                accessor: (totals) => totals.paidLeave,
            },
            {
                id: "unpaidLeave",
                title: "UL",
                accessor: (totals) => totals.unpaidLeave,
            },
            {
                id: "weekOff",
                title: "WO",
                accessor: (totals) => totals.weekOff,
            },
            {
                id: "unpaidDays",
                title: "Unpaid",
                accessor: (totals) => totals.unpaidDays,
                className: "font-semibold text-red-600",
            },
        ];

        const summaryColumns: ColumnDef<SheetEmployee>[] = totalColumns.map((item) => ({
            id: item.id,
            accessorFn: (row) => item.accessor(summarize(row.days)),
            header: ({ column }) => (
                <button
                    type="button"
                    title={item.title}
                    className="flex items-center justify-center gap-1 whitespace-nowrap font-medium"
                    onClick={column.getToggleSortingHandler()}
                >
                    {item.title}
                    <ArrowUpDown className="h-3 w-3" />
                </button>
            ),
            cell: ({ getValue }) => (
                <span className={item.className ?? ""}>{getValue<number>()}</span>
            ),
            enableSorting: true,
        }));

        return [
            employeeColumn,
            employeeCodeColumn,
            branchColumn,
            ...dailyColumns,
            ...summaryColumns,
        ];
    }, [dayNumbers, month, year]);

    // --------------------------------------------------
    // TanStack Table
    // --------------------------------------------------
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: employees,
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

    // --------------------------------------------------
    // Permission check
    // --------------------------------------------------

    if (!canViewAttendance) {
        return null;
    }

    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div className="flex flex-col gap-4">
            {/* TOOLBAR */}
            <div className="flex flex-wrap items-center gap-3">
                {isSuperAdmin && (
                    <Select
                        value={selectedCompanyId}
                        onValueChange={setSelectedCompanyId}
                        disabled={companiesLoading || companies.length === 0}
                    >
                        <SelectTrigger className="w-56">
                            <SelectValue
                                placeholder={
                                    companiesLoading ? "Loading companies..." : "Select company"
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

                <Select value={String(month)} onValueChange={(value) => setMonth(Number(value))}>
                    <SelectTrigger className="w-36">
                        <SelectValue />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        {MONTHS.map((label, index) => (
                            <SelectItem key={label} value={String(index + 1)}>
                                {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Input
                    type="number"
                    value={year}
                    onChange={(event) => setYear(Number(event.target.value) || today.getFullYear())}
                    className="w-24"
                />

                <Input
                    type="search"
                    name="employee-search"
                    autoComplete="off"
                    placeholder="Search employee name or code..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="w-64"
                />

                <span className="text-sm text-muted-foreground">{employees.length} employees</span>
            </div>

            {/* LEGEND */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {LEGEND.map((status) => (
                    <span key={status} className="flex items-center gap-1.5">
                        <span
                            className={`inline-flex h-5 min-w-6 items-center justify-center rounded px-1 text-[10px] font-medium ${CELL[status].cls}`}
                        >
                            {CELL[status].code}
                        </span>

                        {status}
                    </span>
                ))}
            </div>

            {/* MONTHLY SHEET */}
            <div className="w-full overflow-x-auto rounded border bg-card">
                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading monthly sheet...
                    </div>
                ) : isSuperAdmin && !selectedCompanyId ? (
                    <div className="py-12 text-center text-muted-foreground">
                        {companies.length === 0
                            ? "No companies available"
                            : "Please select a company"}
                    </div>
                ) : employees.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground">
                        No employees found
                    </div>
                ) : (
                    <table className="w-full border-separate border-spacing-1 text-sm">
                        <thead>
                            {table.getHeaderGroups().map((headerGroup) => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <th
                                            key={header.id}
                                            className={
                                                header.id === "employee"
                                                    ? "sticky left-0 z-20 min-w-52 bg-card px-3 py-2 text-left text-xs text-muted-foreground"
                                                    : header.id.startsWith("day-")
                                                      ? "min-w-8 text-center text-xs text-muted-foreground"
                                                      : "whitespace-nowrap px-2 text-center text-xs text-muted-foreground"
                                            }
                                        >
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                      header.column.columnDef.header,
                                                      header.getContext(),
                                                  )}
                                        </th>
                                    ))}
                                </tr>
                            ))}
                        </thead>

                        <tbody>
                            {table.getRowModel().rows.map((row) => (
                                <tr
                                    key={row.id}
                                    className="cursor-pointer hover:bg-muted/50"
                                    onClick={() =>
                                        navigate(`/attendance/employee/${row.original.userId}`, {
                                            state: {
                                                companyId: isSuperAdmin
                                                    ? selectedCompanyId
                                                    : undefined,
                                            },
                                        })
                                    }
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <td
                                            key={cell.id}
                                            className={
                                                cell.column.id === "employee"
                                                    ? "sticky left-0 z-10 bg-card px-3 py-2"
                                                    : cell.column.id.startsWith("day-")
                                                      ? "text-center"
                                                      : "px-2 text-center"
                                            }
                                        >
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext(),
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* PAGINATION */}
            {!loading && employees.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <span>Rows per page</span>

                        <Select
                            value={String(pagination.pageSize)}
                            onValueChange={(value) => table.setPageSize(Number(value))}
                        >
                            <SelectTrigger className="h-8 w-20">
                                <SelectValue />
                            </SelectTrigger>

                            <SelectContent position="popper">
                                {[10, 20, 50].map((size) => (
                                    <SelectItem key={size} value={String(size)}>
                                        {size}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <span>
                            {table.getState().pagination.pageIndex + 1} of{" "}
                            {Math.max(table.getPageCount(), 1)} pages
                        </span>

                        <span>({employees.length} employees)</span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => table.previousPage()}
                            disabled={!table.getCanPreviousPage()}
                            className="rounded-md border px-3 py-1.5 text-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Previous
                        </button>

                        <button
                            type="button"
                            onClick={() => table.nextPage()}
                            disabled={!table.getCanNextPage()}
                            className="rounded-md border px-3 py-1.5 text-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}

            {/* SORTING INFO */}
            {sorting.length > 0 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                        Sorted by: {sorting[0].id} ({sorting[0].desc ? "Descending" : "Ascending"})
                    </span>

                    <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setSorting([])}
                    >
                        Clear sorting
                    </button>
                </div>
            )}
        </div>
    );
};

export default MonthlySheet;
