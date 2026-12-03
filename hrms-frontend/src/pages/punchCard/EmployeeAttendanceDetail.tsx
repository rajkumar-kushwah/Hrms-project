import React from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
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

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

import { ArrowLeft, ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { toast } from "sonner";

import { getEmployeeAttendance } from "@/services/attendance.service";
import type { Attendance, EmployeeBasicInfo } from "@/types/attendance.types";
import UserAvatar from "../common/UserAvatar";

const months = [
    { value: "1", label: "January" },
    { value: "2", label: "February" },
    { value: "3", label: "March" },
    { value: "4", label: "April" },
    { value: "5", label: "May" },
    { value: "6", label: "June" },
    { value: "7", label: "July" },
    { value: "8", label: "August" },
    { value: "9", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
];

const statusBadge: Record<string, string> = {
    Present: "bg-green-100 text-green-700",
    Late: "bg-yellow-100 text-yellow-700",
    "Half-day": "bg-orange-100 text-orange-700",
    Absent: "bg-red-100 text-red-700",
    "Week Off": "bg-blue-100 text-blue-700",
    Holiday: "bg-purple-100 text-purple-700",
};

interface AttendanceRouteState {
    companyId?: string;
}

interface ApiError {
    response?: {
        data?: {
            message?: string;
        };
    };
    message?: string;
}

const formatTime = (dateString?: string | null) => {
    if (!dateString) return "—";

    return new Date(dateString).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
};

const formatWorkingHours = (hours?: number | null) => {
    if (hours == null || !Number.isFinite(hours)) return "—";

    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);

    return `${h}h ${m}m`;
};

const EmployeeAttendanceDetail = () => {
    const { userId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();

    const routeState = location.state as AttendanceRouteState | null;
    const companyId = routeState?.companyId;

    const [attendances, setAttendances] = React.useState<Attendance[]>([]);
    const [employee, setEmployee] = React.useState<EmployeeBasicInfo | null>(null);

    const [selectedMonth, setSelectedMonth] = React.useState(String(new Date().getMonth() + 1));
    const [selectedYear, setSelectedYear] = React.useState(String(new Date().getFullYear()));

    const [statusFilter, setStatusFilter] = React.useState("all");
    const [loadedRequestKey, setLoadedRequestKey] = React.useState("");

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    const requestKey = `${userId ?? ""}-${selectedMonth}-${selectedYear}-${companyId ?? ""}`;
    const tableLoading = Boolean(userId) && loadedRequestKey !== requestKey;

    React.useEffect(() => {
        if (!userId) return;

        let cancelled = false;

        const loadData = async () => {
            try {
                const res = await getEmployeeAttendance(
                    userId,
                    Number(selectedMonth),
                    Number(selectedYear),
                    companyId,
                );

                if (cancelled) return;

                setAttendances(res.data.data.attendance ?? []);
                setEmployee(res.data.data.employee ?? null);
            } catch (error: unknown) {
                if (cancelled) return;

                const apiError = error as ApiError;

                toast.error(
                    apiError.response?.data?.message ??
                        apiError.message ??
                        "Failed to load attendance",
                );

                setAttendances([]);
                setEmployee(null);
            } finally {
                if (!cancelled) {
                    setLoadedRequestKey(requestKey);
                }
            }
        };

        void loadData();

        return () => {
            cancelled = true;
        };
    }, [userId, selectedMonth, selectedYear, companyId, requestKey]);

    const filteredAttendances = React.useMemo(
        () =>
            attendances.filter(
                (attendance) => statusFilter === "all" || attendance.status === statusFilter,
            ),
        [attendances, statusFilter],
    );

    const totalPresent = attendances.filter((attendance) => attendance.status === "Present").length;

    const totalLate = attendances.filter((attendance) => attendance.status === "Late").length;

    const totalAbsent = attendances.filter((attendance) => attendance.status === "Absent").length;

    const totalHours = attendances.reduce(
        (total, attendance) => total + (attendance.workingHours ?? 0),
        0,
    );

    const columns = React.useMemo<ColumnDef<Attendance>[]>(
        () => [
            {
                id: "serial",
                header: "#",
                cell: ({ row, table }) =>
                    table.getState().pagination.pageIndex * table.getState().pagination.pageSize +
                    row.index +
                    1,
                enableSorting: false,
            },
            {
                accessorFn: (row) => row.date,
                id: "date",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="px-0"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Date
                        {column.getIsSorted() === "asc" ? (
                            <ChevronUp className="ml-2 h-4 w-4" />
                        ) : column.getIsSorted() === "desc" ? (
                            <ChevronDown className="ml-2 h-4 w-4" />
                        ) : (
                            <ChevronsUpDown className="ml-2 h-4 w-4" />
                        )}
                    </Button>
                ),
                cell: ({ row }) =>
                    new Date(row.original.date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        weekday: "short",
                    }),
            },
            {
                accessorFn: (row) => row.punchInTime ?? "",
                id: "punchIn",
                header: "Punch In",
                cell: ({ row }) => formatTime(row.original.punchInTime),
            },
            {
                accessorFn: (row) => row.punchOutTime ?? "",
                id: "punchOut",
                header: "Punch Out",
                cell: ({ row }) => formatTime(row.original.punchOutTime),
            },
            {
                accessorFn: (row) => row.workingHours ?? 0,
                id: "workingHours",
                header: "Working Hours",
                cell: ({ row }) => formatWorkingHours(row.original.workingHours),
            },
            {
                accessorKey: "status",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="px-0"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Status
                        {column.getIsSorted() === "asc" ? (
                            <ChevronUp className="ml-2 h-4 w-4" />
                        ) : column.getIsSorted() === "desc" ? (
                            <ChevronDown className="ml-2 h-4 w-4" />
                        ) : (
                            <ChevronsUpDown className="ml-2 h-4 w-4" />
                        )}
                    </Button>
                ),
                cell: ({ row }) => {
                    const status = row.original.status;

                    return (
                        <Badge className={statusBadge[status] ?? "bg-gray-100 text-gray-700"}>
                            {status}
                        </Badge>
                    );
                },
            },
            {
                accessorFn: (row) =>
                    row.punchInTime ? (row.isWithinGeoFence ? "Inside" : "Outside") : "—",
                id: "geoFence",
                header: "Geo Fence",
                cell: ({ row }) =>
                    row.original.punchInTime ? (
                        <Badge
                            className={
                                row.original.isWithinGeoFence
                                    ? "bg-green-100 text-green-700"
                                    : "bg-red-100 text-red-700"
                            }
                        >
                            {row.original.isWithinGeoFence ? "Inside" : "Outside"}
                        </Badge>
                    ) : (
                        "—"
                    ),
            },
        ],
        [],
    );

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredAttendances,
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

    return (
        <div className="flex flex-col gap-4">
            <Button
                variant="add"
                size="sm"
                className="w-fit cursor-pointer"
                onClick={() => navigate(-1)}
            >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Attendance List
            </Button>

            {employee && (
                <Card className="flex gap-4 border-border bg-card p-4 text-card-foreground transition-none duration-0 ease-none hover:scale-100 hover:opacity-100 active:scale-100">
                    <div className="flex-1">
                        <div className="flex min-w-[160px] items-center gap-3">
                            <UserAvatar user={employee} size="lg" />
                            <div>
                                <p className="font-semibold">{employee.name}</p>
                                <p className="text-sm text-muted-foreground">
                                    {employee.employeeCode} • {employee.designation ?? "—"} •{" "}
                                    {employee.branch?.name ?? "—"}
                                </p>
                            </div>
                        </div>
                    </div>
                </Card>
            )}

            <div className="flex flex-wrap items-center gap-3">
                <Select
                    value={selectedMonth}
                    onValueChange={(value) => {
                        setSelectedMonth(value);
                        setPagination((prev) => ({
                            ...prev,
                            pageIndex: 0,
                        }));
                    }}
                >
                    <SelectTrigger className="w-36">
                        <SelectValue />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        {months.map((month) => (
                            <SelectItem key={month.value} value={month.value}>
                                {month.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Input
                    type="number"
                    value={selectedYear}
                    onChange={(event) => {
                        setSelectedYear(event.target.value);
                        setPagination((prev) => ({
                            ...prev,
                            pageIndex: 0,
                        }));
                    }}
                    className="w-24"
                />

                <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                        setStatusFilter(value);
                        setPagination((prev) => ({
                            ...prev,
                            pageIndex: 0,
                        }));
                    }}
                >
                    <SelectTrigger className="w-32">
                        <SelectValue placeholder="Status" />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="Present">Present</SelectItem>
                        <SelectItem value="Late">Late</SelectItem>
                        <SelectItem value="Half-day">Half-day</SelectItem>
                        <SelectItem value="Absent">Absent</SelectItem>
                        <SelectItem value="Week Off">Week Off</SelectItem>
                        <SelectItem value="Holiday">Holiday</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Card className="p-3">
                    <p className="text-xs text-muted-foreground">Present</p>
                    <p className="text-2xl font-bold text-green-600">{totalPresent}</p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground">Late</p>
                    <p className="text-2xl font-bold text-yellow-600">{totalLate}</p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground">Absent</p>
                    <p className="text-2xl font-bold text-red-600">{totalAbsent}</p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground">Total Hours</p>
                    <p className="text-2xl font-bold">{totalHours.toFixed(1)}h</p>
                </Card>
            </div>

            <div className="grid w-full grid-cols-1 overflow-x-auto rounded border bg-card">
                <div className="p-4">
                    <h3 className="text-lg font-semibold">
                        Monthly Attendance {selectedMonth}-{selectedYear}
                    </h3>
                </div>

                <Table className="table-auto">
                    <TableHeader className="bg-muted">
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
                        {tableLoading ? (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-32 text-center">
                                    <div className="flex items-center justify-center gap-2 text-muted-foreground">
                                        <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                        Loading attendance...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : table.getRowModel().rows.length === 0 ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    No records for this month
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

                <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span>Rows per page</span>
                        <Select
                            value={String(pagination.pageSize)}
                            onValueChange={(value) => table.setPageSize(Number(value))}
                        >
                            <SelectTrigger className="h-8 w-20">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[10, 20, 50].map((size) => (
                                    <SelectItem key={size} value={String(size)}>
                                        {size}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">
                            {filteredAttendances.length === 0
                                ? "0 records"
                                : `${pagination.pageIndex * pagination.pageSize + 1}-${Math.min(
                                      (pagination.pageIndex + 1) * pagination.pageSize,
                                      filteredAttendances.length,
                                  )} of ${filteredAttendances.length}`}
                        </span>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => table.previousPage()}
                            disabled={!table.getCanPreviousPage()}
                        >
                            Previous
                        </Button>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => table.nextPage()}
                            disabled={!table.getCanNextPage()}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EmployeeAttendanceDetail;
