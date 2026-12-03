import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, RefreshCw, Check, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { toast } from "sonner";

import type { PayrollSummary } from "@/types/payroll.types";
import { getPayrollSummary } from "@/services/payroll.service";
import { useAuthStore } from "@/store/auth.store";
import { useCompanyStore } from "@/store/company.store";

import PayrollTable from "./Payrolltable";
import {
    getUserName,
    isSuperAdminRole,
    canViewModule,
    canCreateInModule,
    canEditInModule,
} from "@/utilis/roleUtils";
import UserAvatar from "../common/UserAvatar";

// CONSTANTS

const MODULE_NAME = "payroll";

const formatCurrency = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

const STATUS_STYLES: Record<string, string> = {
    DRAFT: "bg-gray-200 text-gray-700",
    CONFIRMED: "bg-yellow-100 text-yellow-700",
    PAID: "bg-green-100 text-green-700",
};

// SORTABLE HEADER

const SortableHeader = ({
    column,
    title,
}: {
    column: {
        getIsSorted: () => false | "asc" | "desc";
        toggleSorting: (descending?: boolean) => void;
    };
    title: string;
}) => {
    const sorted = column.getIsSorted();

    return (
        <button
            type="button"
            onClick={() => column.toggleSorting(sorted === "asc")}
            className="inline-flex items-center gap-1 whitespace-nowrap font-medium hover:text-foreground"
        >
            {title}

            {sorted === "asc" ? (
                <ArrowUp className="h-3.5 w-3.5" />
            ) : sorted === "desc" ? (
                <ArrowDown className="h-3.5 w-3.5" />
            ) : (
                <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
            )}
        </button>
    );
};

// STATUS BADGE

const StatusBadge = ({ status }: { status: string }) => (
    <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            STATUS_STYLES[status] ?? "bg-gray-200 text-gray-700"
        }`}
    >
        {status}
    </span>
);

// COMPONENT

const Payroll = () => {
    const { user } = useAuthStore();

    const selectedCompanyId = useCompanyStore((state) => state.selectedCompanyId);

    // PBAC PERMISSIONS

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewPayroll = canViewModule(user, MODULE_NAME);
    const canCreatePayroll = canCreateInModule(user, MODULE_NAME);
    const canEditPayroll = canEditInModule(user, MODULE_NAME);

    const canSelectEmployees = canCreatePayroll || canEditPayroll;

    // FILTERS

    const currentDate = new Date();

    const [search, setSearch] = useState("");
    const [month, setMonth] = useState(currentDate.getMonth() + 1);
    const [year, setYear] = useState(currentDate.getFullYear());

    // DATA

    const [payrollData, setPayrollData] = useState<PayrollSummary[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [reloadKey, setReloadKey] = useState(0);

    // TABLE SORTING

    const [sorting, setSorting] = useState<SortingState>([]);

    const requestIdRef = useRef(0);

    // FETCH PAYROLL

    useEffect(() => {
        const requestId = ++requestIdRef.current;

        const loadPayroll = async () => {
            if (!canViewPayroll || !user || (isSuperAdmin && !selectedCompanyId)) {
                setPayrollData([]);
                setSelectedIds(new Set());
                setLoading(false);
                return;
            }

            setLoading(true);
            setPayrollData([]);
            setSelectedIds(new Set());

            try {
                const response = await getPayrollSummary(
                    month,
                    year,
                    isSuperAdmin ? selectedCompanyId : undefined,
                );

                if (requestId !== requestIdRef.current) return;

                if (
                    isSuperAdmin &&
                    useCompanyStore.getState().selectedCompanyId !== selectedCompanyId
                ) {
                    return;
                }

                setPayrollData(response.data.data ?? []);
            } catch (error: unknown) {
                if (requestId !== requestIdRef.current) return;

                if (
                    isSuperAdmin &&
                    useCompanyStore.getState().selectedCompanyId !== selectedCompanyId
                ) {
                    return;
                }

                const responseMessage =
                    typeof error === "object" && error !== null && "response" in error
                        ? (
                              error as {
                                  response?: {
                                      data?: {
                                          message?: string;
                                      };
                                  };
                              }
                          ).response?.data?.message
                        : undefined;

                toast.error(
                    responseMessage ??
                        (error instanceof Error ? error.message : "Failed to load payroll."),
                );

                setPayrollData([]);
                setSelectedIds(new Set());
            } finally {
                if (requestId === requestIdRef.current) {
                    setLoading(false);
                }
            }
        };

        void loadPayroll();

        return () => {
            requestIdRef.current += 1;
        };
    }, [user, canViewPayroll, month, year, isSuperAdmin, selectedCompanyId, reloadKey]);

    // SEARCH FILTER

    const filteredEmployees = useMemo(() => {
        const searchValue = search.toLowerCase().trim();

        if (!searchValue) return payrollData;

        return payrollData.filter(
            (employee) =>
                getUserName(employee.user).toLowerCase().includes(searchValue) ||
                (employee.user.employeeCode ?? "").toLowerCase().includes(searchValue) ||
                (employee.user.designation ?? "").toLowerCase().includes(searchValue),
        );
    }, [payrollData, search]);

    // SELECTION

    const filteredEmployeeIds = useMemo(
        () => filteredEmployees.map((employee) => employee.userId),
        [filteredEmployees],
    );

    const allFilteredSelected =
        filteredEmployeeIds.length > 0 && filteredEmployeeIds.every((id) => selectedIds.has(id));

    const toggleSelectAll = useCallback(() => {
        if (!canSelectEmployees) return;

        setSelectedIds((previous) => {
            const next = new Set(previous);

            if (allFilteredSelected) {
                filteredEmployeeIds.forEach((id) => next.delete(id));
            } else {
                filteredEmployeeIds.forEach((id) => next.add(id));
            }

            return next;
        });
    }, [canSelectEmployees, allFilteredSelected, filteredEmployeeIds]);

    const toggleEmployee = useCallback(
        (userId: string) => {
            if (!canSelectEmployees) return;

            setSelectedIds((previous) => {
                const next = new Set(previous);

                if (next.has(userId)) {
                    next.delete(userId);
                } else {
                    next.add(userId);
                }

                return next;
            });
        },
        [canSelectEmployees],
    );
    // SELECTED DRAFT EMPLOYEES

    const selectedDraftEmployees = useMemo(
        () =>
            payrollData.filter(
                (employee) => selectedIds.has(employee.userId) && employee.status === "DRAFT",
            ),
        [payrollData, selectedIds],
    );

    // SELECTED CONFIRMED EMPLOYEES

    const selectedConfirmedEmployees = useMemo(
        () =>
            payrollData.filter(
                (employee) => selectedIds.has(employee.userId) && employee.status === "CONFIRMED",
            ),
        [payrollData, selectedIds],
    );

    const selectedDraftIds = useMemo(
        () => selectedDraftEmployees.map((employee) => employee.userId),
        [selectedDraftEmployees],
    );

    const selectedConfirmedIds = useMemo(
        () => selectedConfirmedEmployees.map((employee) => employee.userId),
        [selectedConfirmedEmployees],
    );

    // TABLE COLUMNS

    const columns = useMemo<ColumnDef<PayrollSummary>[]>(
        () => [
            ...(canSelectEmployees
                ? [
                      {
                          id: "selection",
                          enableSorting: false,
                          header: () => (
                              <button
                                  type="button"
                                  onClick={toggleSelectAll}
                                  disabled={loading || filteredEmployeeIds.length === 0}
                                  className={`flex h-4 w-4 items-center justify-center rounded-sm border transition-colors ${
                                      allFilteredSelected
                                          ? "border-[var(--themePrimary)] bg-[var(--themePrimary)] text-white"
                                          : "border-input bg-background"
                                  }`}
                                  aria-label="Select all employees"
                              >
                                  {allFilteredSelected && <Check className="h-3 w-3" />}
                              </button>
                          ),
                          cell: ({ row }) => {
                              const employee = row.original;
                              const isSelected = selectedIds.has(employee.userId);

                              return (
                                  <button
                                      type="button"
                                      onClick={() => toggleEmployee(employee.userId)}
                                      className={`flex h-4 w-4 items-center justify-center rounded-sm border transition-colors ${
                                          isSelected
                                              ? "border-[var(--themePrimary)] bg-[var(--themePrimary)] text-white"
                                              : "border-input bg-background"
                                      }`}
                                      aria-label={`Select ${getUserName(employee.user)}`}
                                  >
                                      {isSelected && <Check className="h-3 w-3" />}
                                  </button>
                              );
                          },
                      } satisfies ColumnDef<PayrollSummary>,
                  ]
                : []),

            {
                id: "employee",
                accessorFn: (row) => getUserName(row.user),
                header: ({ column }) => <SortableHeader column={column} title="Employee" />,
                cell: ({ row }) => {
                    const employee = row.original;

                    return (
                        <div className="flex items-center gap-2">
                            <UserAvatar user={employee.user} size="sm" />

                            <div>
                                <p className="font-medium">{getUserName(employee.user)}</p>
                                <p className="text-xs text-muted-foreground">
                                    {employee.user.employeeCode}
                                </p>
                            </div>
                        </div>
                    );
                },
            },
            {
                id: "designation",
                accessorFn: (row) => row.user.designation ?? "",
                header: ({ column }) => <SortableHeader column={column} title="Designation" />,
                cell: ({ row }) => row.original.user.designation ?? "—",
            },
            {
                accessorKey: "grossSalary",
                header: ({ column }) => <SortableHeader column={column} title="Gross Salary" />,
                cell: ({ row }) => formatCurrency(row.original.grossSalary),
            },
            {
                accessorKey: "totalWorkingDays",
                header: ({ column }) => <SortableHeader column={column} title="Working Days" />,
            },
            {
                accessorKey: "holidayDays",
                header: ({ column }) => <SortableHeader column={column} title="Holiday Days" />,
                cell: ({ row }) => (
                    <Badge variant="secondary">{row.original.holidayDays || 0}</Badge>
                ),
            },
            {
                accessorKey: "presentDays",
                header: ({ column }) => <SortableHeader column={column} title="Present Days" />,
                cell: ({ row }) => `${row.original.presentDays} / ${row.original.totalWorkingDays}`,
            },
            {
                accessorKey: "paidLeaveDays",
                header: ({ column }) => <SortableHeader column={column} title="Paid Leave" />,
            },
            {
                accessorKey: "unpaidLeaveDays",
                header: ({ column }) => <SortableHeader column={column} title="Unpaid Leave" />,
                cell: ({ row }) => (
                    <Badge variant={row.original.unpaidLeaveDays > 0 ? "destructive" : "secondary"}>
                        {row.original.unpaidLeaveDays} days
                    </Badge>
                ),
            },
            {
                accessorKey: "absentDays",
                header: ({ column }) => <SortableHeader column={column} title="Absent Days" />,
            },
            {
                accessorKey: "deductionAmount",
                header: ({ column }) => <SortableHeader column={column} title="Deduction" />,
                cell: ({ row }) => formatCurrency(row.original.deductionAmount),
            },
            {
                accessorKey: "netSalary",
                header: ({ column }) => <SortableHeader column={column} title="Net Salary" />,
                cell: ({ row }) => (
                    <span className="font-semibold">{formatCurrency(row.original.netSalary)}</span>
                ),
            },
            {
                accessorKey: "status",
                header: ({ column }) => <SortableHeader column={column} title="Status" />,
                cell: ({ row }) => <StatusBadge status={row.original.status} />,
            },
        ],
        [
            canSelectEmployees,
            loading,
            filteredEmployeeIds,
            allFilteredSelected,
            selectedIds,
            toggleEmployee,
            toggleSelectAll,
        ],
    );

    // TANSTACK TABLE
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredEmployees,
        columns,
        state: {
            sorting,
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    // ACCESS CONTROL

    if (!canViewPayroll) return null;

    const columnCount = canSelectEmployees ? 13 : 12;

    return (
        <div className="space-y-4 p-1">
            {/* PAGE DESCRIPTION */}

            <div>
                <p className="text-sm text-muted-foreground">Manage employee salary and payroll</p>
            </div>

            {/* SEARCH */}

            <div className="flex items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                    <Search
                        size={18}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    />

                    <Input
                        type="search"
                        name="payroll-search"
                        autoComplete="off"
                        placeholder="Search employee..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="pl-9"
                    />
                </div>
            </div>

            {/* PAYROLL FILTERS AND ACTIONS */}

            <PayrollTable
                selectedIds={selectedIds}
                month={month}
                year={year}
                onMonthChange={setMonth}
                onYearChange={setYear}
                isSuperAdmin={isSuperAdmin}
                selectedDraftEmployees={selectedDraftEmployees}
                selectedConfirmedEmployees={selectedConfirmedEmployees}
                selectedDraftIds={selectedDraftIds}
                selectedConfirmedIds={selectedConfirmedIds}
                onActionComplete={() => setReloadKey((previous) => previous + 1)}
            />

            {/* COMPANY SELECTION MESSAGE */}

            {isSuperAdmin && !selectedCompanyId && (
                <p className="text-sm text-muted-foreground">
                    Please select a company to view payroll.
                </p>
            )}

            {/* EMPLOYEE PAYROLL TABLE */}

            <div className="grid w-full grid-cols-1 overflow-x-auto rounded border bg-card">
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
                        {loading ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columnCount}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <RefreshCw className="h-4 w-4 animate-spin" />
                                        Loading payroll...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : table.getRowModel().rows.length === 0 ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columnCount}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    {isSuperAdmin && !selectedCompanyId
                                        ? "Select a company to view payroll."
                                        : "No employees found."}
                                </TableCell>
                            </TableRow>
                        ) : (
                            table.getRowModel().rows.map((row) => (
                                <TableRow
                                    key={row.id}
                                    className={
                                        selectedIds.has(row.original.userId) ? "bg-muted/50" : ""
                                    }
                                >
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
    );
};

export default Payroll;
