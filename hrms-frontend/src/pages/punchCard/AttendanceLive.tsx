import React from "react";
import {
    type ColumnDef,
    type PaginationState,
    type SortingState,
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Clock,
    LogIn,
    LogOut,
    Loader2,
    MapPin,
    Radio,
    RefreshCw,
    Search,
    Users,
} from "lucide-react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

import type { Attendance } from "@/types/attendance.types";
import { getLiveAttendance } from "@/services/attendance.service";
import { useAuthStore } from "@/store/auth.store";
import { getUserName, isSuperAdminRole, canViewModule } from "@/utilis/roleUtils";
import { CompanySelector } from "@/pages/common/CompanySelector";
import { socket } from "@/lib/socket";
import UserAvatar from "../common/UserAvatar";

const MODULE_NAME = "attendance_live";

const formatTime = (dateString?: string) => {
    if (!dateString) return "—";

    return new Date(dateString).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
};

const formatWorkingHours = (hours?: number | null) => {
    if (hours == null) return "—";

    return `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m`;
};

const getStatusColor = (status: string) => {
    if (status.startsWith("On Leave")) {
        return "bg-blue-100 text-blue-700 border-blue-200";
    }

    switch (status) {
        case "Present":
            return "bg-green-100 text-green-700 border-green-200";
        case "Late":
            return "bg-yellow-100 text-yellow-700 border-yellow-200";
        case "Half-day":
            return "bg-orange-100 text-orange-700 border-orange-200";
        case "Absent":
            return "bg-red-100 text-red-700 border-red-200";
        case "Week off":
            return "bg-gray-100 text-gray-700 border-gray-200";
        default:
            return "bg-gray-100 text-gray-700 border-gray-200";
    }
};

const SortableHeader = ({
    column,
    children,
}: {
    column: {
        getIsSorted: () => false | "asc" | "desc";
        toggleSorting: (desc?: boolean, multi?: boolean) => void;
    };
    children: React.ReactNode;
}) => {
    const sorted = column.getIsSorted();

    return (
        <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8 px-2 text-xs font-semibold"
            onClick={() => column.toggleSorting()}
        >
            {children}
            {sorted === "asc" ? (
                <ArrowUp className="ml-2 h-3.5 w-3.5" />
            ) : sorted === "desc" ? (
                <ArrowDown className="ml-2 h-3.5 w-3.5" />
            ) : (
                <ArrowUpDown className="ml-2 h-3.5 w-3.5 opacity-50" />
            )}
        </Button>
    );
};

const AttendanceLive = () => {
    const user = useAuthStore((state) => state.user);

    // PBAC
    const canViewAttendance = canViewModule(user, MODULE_NAME);
    const isSuperAdmin = isSuperAdminRole(user);

    const [attendances, setAttendances] = React.useState<Attendance[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [search, setSearch] = React.useState("");

    // Table state
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    // Load Live Attendance
    const loadLiveAttendance = React.useCallback(async () => {
        if (!canViewAttendance) {
            setAttendances([]);
            setLastUpdated(null);
            setLoading(false);
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            setAttendances([]);
            setLastUpdated(null);
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const res = await getLiveAttendance(isSuperAdmin ? selectedCompanyId : undefined);

            setAttendances(res.data.data);
            setLastUpdated(new Date());
        } catch (error: unknown) {
            const message =
                error instanceof Error ? error.message : "Failed to load live attendance";

            toast.error(message);
            setAttendances([]);
        } finally {
            setLoading(false);
        }
    }, [canViewAttendance, isSuperAdmin, selectedCompanyId]);

    // Initial Load + Auto Refresh
    React.useEffect(() => {
        if (!canViewAttendance) return;
        if (isSuperAdmin && !selectedCompanyId) return;

        void loadLiveAttendance();

        const interval = window.setInterval(() => {
            void loadLiveAttendance();
        }, 60000);

        return () => window.clearInterval(interval);
    }, [canViewAttendance, loadLiveAttendance, isSuperAdmin, selectedCompanyId]);

    // Real-time Attendance Updates
    React.useEffect(() => {
        if (!canViewAttendance) return;
        if (isSuperAdmin && !selectedCompanyId) return;

        const subscribeToAttendance = () => {
            if (isSuperAdmin && selectedCompanyId) {
                socket.emit("attendance:subscribe", selectedCompanyId);
            }
        };

        const handleAttendanceUpdated = (payload: {
            action: "PUNCH_IN" | "PUNCH_OUT";
            companyId: string;
            userId: string;
        }) => {
            if (isSuperAdmin && payload.companyId !== selectedCompanyId) {
                return;
            }

            void loadLiveAttendance();
        };

        socket.on("connect", subscribeToAttendance);
        socket.on("attendance:updated", handleAttendanceUpdated);

        if (socket.connected) {
            subscribeToAttendance();
        }

        return () => {
            socket.off("connect", subscribeToAttendance);
            socket.off("attendance:updated", handleAttendanceUpdated);
        };
    }, [canViewAttendance, isSuperAdmin, selectedCompanyId, loadLiveAttendance]);

    // Attendance Statistics
    const totalPunchedIn = attendances.length;

    const presentCount = attendances.filter((attendance) => attendance.status === "Present").length;

    const lateCount = attendances.filter((attendance) => attendance.status === "Late").length;

    const stillInCount = attendances.filter(
        (attendance) => attendance.punchInTime && !attendance.punchOutTime,
    ).length;

    const punchedOutCount = attendances.filter((attendance) => attendance.punchOutTime).length;

    const noCompanySelected = isSuperAdmin && !selectedCompanyId;

    // Employee Search
    const filteredAttendances = React.useMemo(() => {
        const searchValue = search.trim().toLowerCase();

        if (!searchValue) return attendances;

        return attendances.filter((attendance) => {
            return (
                getUserName(attendance.user, "").toLowerCase().includes(searchValue) ||
                attendance.user?.employeeCode?.toLowerCase().includes(searchValue) ||
                attendance.user?.designation?.toLowerCase().includes(searchValue) ||
                attendance.branch?.name?.toLowerCase().includes(searchValue) ||
                attendance.status?.toLowerCase().includes(searchValue)
            );
        });
    }, [attendances, search]);

    // Table Columns
    const columns = React.useMemo<ColumnDef<Attendance>[]>(
        () => [
            {
                id: "employee",
                accessorFn: (row) => getUserName(row.user, "—"),
                header: ({ column }) => <SortableHeader column={column}>Employee</SortableHeader>,
                cell: ({ row }) => {
                    const attendance = row.original;

                    return (
                        <div className="flex items-center gap-2">
                            <UserAvatar user={attendance.user} size="sm" />

                            <div>
                                <span className="text-sm font-medium">
                                    {getUserName(attendance.user, "—")}
                                </span>

                                <div>
                                    <span className="text-xs text-muted-foreground">
                                        {attendance.user?.employeeCode ?? "—"}
                                        {attendance.user?.designation
                                            ? ` · ${attendance.user.designation}`
                                            : ""}
                                    </span>
                                </div>
                            </div>
                        </div>
                    );
                },
            },
            {
                id: "branch",
                accessorFn: (row) => row.branch?.name ?? "—",
                header: ({ column }) => <SortableHeader column={column}>Branch</SortableHeader>,
                cell: ({ row }) => (
                    <span className="text-sm">{row.original.branch?.name ?? "—"}</span>
                ),
            },
            {
                id: "punchIn",
                accessorFn: (row) => row.punchInTime ?? "",
                header: ({ column }) => <SortableHeader column={column}>Punch In</SortableHeader>,
                cell: ({ row }) => (
                    <span className="text-sm font-medium tabular-nums">
                        {formatTime(row.original.punchInTime)}
                    </span>
                ),
            },
            {
                id: "punchOut",
                accessorFn: (row) => row.punchOutTime ?? "",
                header: ({ column }) => <SortableHeader column={column}>Punch Out</SortableHeader>,
                cell: ({ row }) => (
                    <span className="text-sm font-medium tabular-nums">
                        {formatTime(row.original.punchOutTime)}
                    </span>
                ),
            },
            {
                id: "workingHours",
                accessorFn: (row) => row.workingHours ?? -1,
                header: ({ column }) => (
                    <SortableHeader column={column}>Working Hours</SortableHeader>
                ),
                cell: ({ row }) => (
                    <span className="text-sm tabular-nums">
                        {formatWorkingHours(row.original.workingHours)}
                    </span>
                ),
            },
            {
                id: "status",
                accessorFn: (row) => row.status,
                header: ({ column }) => <SortableHeader column={column}>Status</SortableHeader>,
                cell: ({ row }) => (
                    <Badge variant="outline" className={getStatusColor(row.original.status)}>
                        {row.original.status}
                    </Badge>
                ),
            },
            {
                id: "geoFence",
                accessorFn: (row) => (row.isWithinGeoFence ? "Inside" : "Outside"),
                header: ({ column }) => <SortableHeader column={column}>Geo Fence</SortableHeader>,
                cell: ({ row }) => (
                    <Badge
                        variant="outline"
                        className={
                            row.original.isWithinGeoFence
                                ? "bg-green-100 text-green-700 border-green-200"
                                : "bg-red-100 text-red-700 border-red-200"
                        }
                    >
                        <MapPin className="h-3 w-3 mr-1" />
                        {row.original.isWithinGeoFence ? "Inside" : "Outside"}
                    </Badge>
                ),
            },
        ],
        [],
    );

    // TanStack Table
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

    // Permission Check
    if (!canViewAttendance) {
        return null;
    }
    const pageRows = table.getRowModel().rows;
    const totalFiltered = filteredAttendances.length;
    const pageIndex = table.getState().pagination.pageIndex;
    const pageSize = table.getState().pagination.pageSize;
    const pageCount = table.getPageCount();

    const startRecord = totalFiltered === 0 ? 0 : pageIndex * pageSize + 1;

    const endRecord = Math.min((pageIndex + 1) * pageSize, totalFiltered);

    return (
        <div className="flex flex-col gap-4">
            {/* Company Selector */}
            {isSuperAdmin && (
                <CompanySelector
                    selectedCompanyId={selectedCompanyId || null}
                    onCompanyChange={(companyId) => {
                        setSelectedCompanyId(companyId);
                        setAttendances([]);
                        setLastUpdated(null);
                        setSearch("");
                        setPagination((previous) => ({
                            ...previous,
                            pageIndex: 0,
                        }));
                    }}
                />
            )}

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold flex items-center gap-2">
                        <Radio className="h-4 w-4 text-green-600" />
                        Live Attendance Tracking
                        <Badge className="bg-green-100 text-green-700 border-green-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-green-600 animate-pulse mr-1.5" />
                            LIVE
                        </Badge>
                    </h2>

                    <p className="text-xs text-muted-foreground mt-1">
                        {lastUpdated
                            ? `Last updated: ${lastUpdated.toLocaleTimeString("en-IN", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                  hour12: true,
                              })} · Auto refreshes every 60 seconds`
                            : "Attendance updates automatically every 60 seconds"}
                    </p>
                </div>

                <Button
                    size="sm"
                    variant="add"
                    onClick={() => void loadLiveAttendance()}
                    disabled={loading || noCompanySelected}
                >
                    <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </Button>
            </div>

            {/* Statistics */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                <Card className="p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        Total Punched In
                    </p>
                    <p className="text-2xl font-semibold mt-1 tabular-nums">{totalPunchedIn}</p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground">Present</p>
                    <p className="text-2xl font-semibold text-green-600 mt-1 tabular-nums">
                        {presentCount}
                    </p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground">Late</p>
                    <p className="text-2xl font-semibold text-yellow-600 mt-1 tabular-nums">
                        {lateCount}
                    </p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <LogIn className="h-3.5 w-3.5" />
                        Still In Office
                    </p>
                    <p className="text-2xl font-semibold text-blue-600 mt-1 tabular-nums">
                        {stillInCount}
                    </p>
                </Card>

                <Card className="p-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <LogOut className="h-3.5 w-3.5" />
                        Punched Out
                    </p>
                    <p className="text-2xl font-semibold mt-1 tabular-nums">{punchedOutCount}</p>
                </Card>
            </div>

            {/* Attendance Table */}
            <Card className="overflow-hidden">
                {/* Table Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b">
                    <div>
                        <h3 className="text-sm font-semibold">Employee Attendance</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Real-time employee punch activity
                        </p>
                    </div>

                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            type="search"
                            placeholder="Search employee..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPagination((previous) => ({
                                    ...previous,
                                    pageIndex: 0,
                                }));
                            }}
                            className="pl-9 h-9"
                            disabled={noCompanySelected}
                        />
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead
                                            key={header.id}
                                            className={
                                                header.id === "employee"
                                                    ? "min-w-[190px]"
                                                    : header.id === "branch"
                                                      ? "min-w-[130px]"
                                                      : header.id === "workingHours"
                                                        ? "min-w-[120px]"
                                                        : header.id === "geoFence"
                                                          ? "min-w-[140px]"
                                                          : "min-w-[110px]"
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
                            {noCompanySelected ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={7}
                                        className="text-center text-muted-foreground py-10"
                                    >
                                        <p className="text-sm">
                                            Select a company to view live attendance.
                                        </p>
                                    </TableCell>
                                </TableRow>
                            ) : loading && attendances.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-10">
                                        <div className="flex items-center justify-center gap-2 text-muted-foreground">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            <span className="text-sm">
                                                Loading live attendance...
                                            </span>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : pageRows.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={7}
                                        className="text-center text-muted-foreground py-10"
                                    >
                                        <p className="text-sm">
                                            {attendances.length === 0
                                                ? "No attendance records for today yet."
                                                : "No matching employees found."}
                                        </p>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                pageRows.map((row) => (
                                    <TableRow key={row.original.id}>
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

                {/* Pagination Footer */}
                {!noCompanySelected && !loading && totalFiltered > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t">
                        <div className="flex flex-wrap items-center gap-3">
                            <p className="text-xs text-muted-foreground">
                                Showing {startRecord}–{endRecord} of {totalFiltered} records
                            </p>

                            <select
                                value={pageSize}
                                onChange={(event) => {
                                    table.setPageSize(Number(event.target.value));
                                }}
                                className="h-8 rounded-md border bg-background px-2 text-xs"
                                aria-label="Rows per page"
                            >
                                {[10, 20, 50].map((size) => (
                                    <option key={size} value={size}>
                                        {size} / page
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <p className="text-xs text-muted-foreground">
                                Page {pageIndex + 1} of {pageCount}
                            </p>

                            <Button
                                size="sm"
                                variant="outline"
                                className="h-8"
                                onClick={() => table.previousPage()}
                                disabled={!table.getCanPreviousPage()}
                            >
                                Previous
                            </Button>

                            <Button
                                size="sm"
                                variant="outline"
                                className="h-8"
                                onClick={() => table.nextPage()}
                                disabled={!table.getCanNextPage()}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                )}

                {loading && attendances.length > 0 && (
                    <div className="flex items-center justify-center gap-2 border-t py-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Updating attendance...
                    </div>
                )}

                {!noCompanySelected && (
                    <div className="flex items-center justify-center gap-1 border-t py-2 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        Next automatic refresh in 60 seconds
                    </div>
                )}
            </Card>
        </div>
    );
};

export default AttendanceLive;
